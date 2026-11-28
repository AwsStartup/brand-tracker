"""Self-contained ONNX INT8 sentiment engine synced from Sentiment_Analysis for BrandTracker sidecar."""
from __future__ import annotations

from functools import lru_cache
import html
import json
import math
from pathlib import Path
import re
import unicodedata
from typing import Any

import numpy as np

SPACE = "5CD-AI/Vietnamese-Sentiment-visobert+cardiffnlp/twitter-roberta-base-sentiment-latest/int8-polarity-v1"

_SPACES = re.compile(r"\s+")
_INVISIBLE = "\ufeff\u200b\u2060"
_WORDS = re.compile(r"[^\W\d_]+(?:['’][^\W\d_]+)*", re.UNICODE)
_URLS = re.compile(r"(?:https?://|www\.)\S+", re.IGNORECASE)
_USER = re.compile(r"(?<!\w)@\w+")

_VI_CUES = {
    "mình", "bạn", "không", "nhưng", "thì", "với", "được", "đc", "dc", "bị",
    "là", "của", "đã", "cho", "có", "và", "cái", "nó", "nhà", "mạng",
    "chậm", "tải", "đâu", "để", "khi", "tôi", "nên", "cũng", "mà", "quá",
    "rồi", "đang", "chứ", "sao", "ko", "khum", "chả", "hông", "mấy",
    "ông", "như", "rất", "thấy", "mở", "thử", "dùng", "vào", "lỗi",
    "nhiều", "này", "chơi", "trò", "vẫn", "còn", "cần", "phải", "đúng",
    "trên", "dưới", "bên", "sang", "nhất", "hơn", "cảm", "ơn", "vậy",
}
_EN_CUES = {
    "the", "is", "are", "was", "were", "have", "has", "had", "this",
    "that", "it", "its", "it's", "my", "your", "you", "we", "they", "our",
    "their", "but", "and", "with", "because", "not", "can't", "cannot",
    "don't", "doesn't", "i'm", "i", "very", "would", "could", "should",
    "from", "for", "about", "really", "love", "great", "amazing",
    "terrible", "bad", "good", "slow", "broken", "blocked", "working",
    "thanks", "thank", "please", "what", "why", "how", "there",
}

_VI_ADVERSATIVE = re.compile(
    r"(?:[,;.\n]+\s*|\s+)\b(?:nhưng mà|nhưng|tuy nhiên|mà lại|chỉ tiếc là|chỉ tiếc|có điều là|có điều|bù lại|ngược lại|tiếc là|tiếc cái)\b\s*",
    re.IGNORECASE,
)
_EN_ADVERSATIVE = re.compile(
    r"(?:[,;.\n]+\s*|\s+)\b(?:but|however|although|though|yet|unfortunately|except that)\b\s*",
    re.IGNORECASE,
)
_SENTENCE_SPLIT = re.compile(r"[.!?;:\r\n]+")


def clean_text(text: str) -> str:
    result = unicodedata.normalize("NFC", html.unescape(text))
    for ch in _INVISIBLE:
        result = result.replace(ch, "")
    return _SPACES.sub(" ", result).strip()


def prepare_for_route(route: str, cleaned: str) -> str:
    if route == "en":
        return _USER.sub("@user", _URLS.sub("http", cleaned))
    return cleaned


@lru_cache(maxsize=1)
def get_detector():
    from lingua import Language, LanguageDetectorBuilder

    return LanguageDetectorBuilder.from_languages(Language.VIETNAMESE, Language.ENGLISH).build()


def detect_language(text: str, detector: Any = None) -> dict[str, Any]:
    stripped = _URLS.sub(" ", text).strip()
    words = [w.casefold().replace("’", "'") for w in _WORDS.findall(stripped)]
    vi_count = sum(w in _VI_CUES for w in words)
    en_count = sum(w in _EN_CUES for w in words)
    if not words or len(words) < 2:
        return {"language": "unknown", "modelRoute": None}

    detector = detector if detector is not None else get_detector()
    scores = {"vi": 0.0, "en": 0.0}
    for obj in detector.compute_language_confidence_values(stripped):
        if obj.language.name == "VIETNAMESE":
            scores["vi"] = float(obj.value)
        elif obj.language.name == "ENGLISH":
            scores["en"] = float(obj.value)

    if vi_count >= 2 and en_count >= 2:
        return {"language": "mixed", "modelRoute": "vi" if vi_count >= en_count else "en"}
    if vi_count >= 2 and en_count == 0:
        chosen = "vi"
    elif en_count >= 2 and vi_count == 0:
        chosen = "en"
    else:
        chosen = "vi" if scores["vi"] >= scores["en"] else "en"

    strong_cues = vi_count >= 2 or en_count >= 2
    if not strong_cues and (sum(len(w) for w in words) < 9 or abs(scores["vi"] - scores["en"]) < 0.25):
        return {"language": "unknown", "modelRoute": None}
    return {"language": chosen, "modelRoute": chosen}


def split_clauses(language: str, text: str) -> list[str]:
    if not text or len(text) < 18:
        return []
    splitter = _VI_ADVERSATIVE if language == "vi" else _EN_ADVERSATIVE
    parts = [p.strip(" ,;.-") for p in splitter.split(text) if p and p.strip(" ,;.-")]
    if len(parts) < 2:
        parts = [p.strip() for p in _SENTENCE_SPLIT.split(text) if p and p.strip()]
    substantive = [p for p in parts if len(_WORDS.findall(p)) >= 2]
    return substantive[:6] if len(substantive) >= 2 else []


def calibrate_polarity(
    scores: dict[str, float],
    clause_scores: list[dict[str, float]] | None = None,
) -> dict[str, Any]:
    p_neg = max(0.0, float(scores.get("negative", 0.0)))
    p_pos = max(0.0, float(scores.get("positive", 0.0)))
    p_neu = max(0.0, float(scores.get("neutral", 0.0)))
    norm = p_neg + p_pos + p_neu
    if norm > 0:
        p_neg, p_pos, p_neu = p_neg / norm, p_pos / norm, p_neu / norm

    polar_mass = p_neg + p_pos
    neg_polar = p_neg / polar_mass if polar_mass > 1e-6 else 0.5
    pos_polar = p_pos / polar_mass if polar_mass > 1e-6 else 0.5
    binary_polarity = "Negative" if p_neg >= p_pos else "Positive"
    polarity_confidence = max(neg_polar, pos_polar)

    max_clause_neg = p_neg
    max_clause_pos = p_pos
    clause_mixed = False
    if clause_scores and len(clause_scores) >= 2:
        max_clause_neg = max(p_neg, *(float(c.get("negative", 0.0)) for c in clause_scores))
        max_clause_pos = max(p_pos, *(float(c.get("positive", 0.0)) for c in clause_scores))
        has_neg = any(
            float(c.get("negative", 0.0)) >= 0.56
            and (float(c.get("negative", 0.0)) - float(c.get("positive", 0.0))) >= 0.15
            for c in clause_scores
        )
        has_pos = any(
            float(c.get("positive", 0.0)) >= 0.56
            and (float(c.get("positive", 0.0)) - float(c.get("negative", 0.0))) >= 0.15
            for c in clause_scores
        )
        clause_mixed = has_neg and has_pos

    top_prob = max(p_neg, p_pos, p_neu)
    if clause_mixed:
        effective = "Mixed"
        binary_polarity = "Negative"
        is_polarized = True
        confidence = min(max_clause_neg, max_clause_pos)
        needs_review = True
    elif (p_neu >= 0.55 and max(p_neg, p_pos) < 0.42) or (p_neu >= 0.38 and max(p_neg, p_pos) < 0.58):
        effective = "Neutral"
        is_polarized = False
        confidence = p_neu
        needs_review = p_neu < 0.60
    elif top_prob < 0.52 or (abs(p_neg - p_pos) < 0.12 and max(p_neg, p_pos) >= 0.34):
        effective = "Mixed" if (p_neg >= 0.34 and p_pos >= 0.34) else "Neutral"
        if effective == "Mixed":
            binary_polarity = "Negative"
        is_polarized = False
        confidence = top_prob
        needs_review = True
    elif p_neg >= p_pos and p_neg >= 0.45:
        effective = "Negative"
        binary_polarity = "Negative"
        is_polarized = True
        confidence = p_neg
        needs_review = p_neg < 0.62
    elif p_pos > p_neg and p_pos >= 0.45:
        effective = "Positive"
        binary_polarity = "Positive"
        is_polarized = True
        confidence = p_pos
        needs_review = p_pos < 0.62
    else:
        effective = "Neutral"
        is_polarized = False
        confidence = top_prob
        needs_review = True

    return {
        "sentiment": effective,
        "binaryPolarity": binary_polarity,
        "isPolarized": is_polarized,
        "negativeScore": round(float(p_neg), 4),
        "positiveScore": round(float(p_pos), 4),
        "neutralScore": round(float(p_neu), 4),
        "maxNegativeScore": round(float(max_clause_neg), 4),
        "maxPositiveScore": round(float(max_clause_pos), 4),
        "confidence": round(float(confidence), 4),
        "polarityConfidence": round(float(polarity_confidence), 4),
        "clauseMixed": clause_mixed,
        "needsReview": bool(needs_review),
    }


def _softmax(logits: np.ndarray) -> np.ndarray:
    shifted = logits - np.max(logits, axis=-1, keepdims=True)
    exp = np.exp(shifted)
    return exp / np.sum(exp, axis=-1, keepdims=True)


def _canonical_role(raw_label: str, language: str, index: int) -> str:
    candidate = raw_label.strip().upper()
    if candidate in ("NEG", "NEGATIVE"):
        return "negative"
    if candidate in ("POS", "POSITIVE"):
        return "positive"
    if candidate in ("NEU", "NEUTRAL"):
        return "neutral"
    idx = int(candidate[6:]) if candidate.startswith("LABEL_") else index
    order = ("negative", "positive", "neutral") if language == "vi" else ("negative", "neutral", "positive")
    return order[idx]


class OnnxClassifier:
    def __init__(self, language: str, model_dir: Path, max_length: int = 256):
        import onnxruntime as ort
        from tokenizers import Tokenizer

        config = json.loads((model_dir / "config.json").read_text(encoding="utf-8"))
        pad_id = int(config.get("pad_token_id", 1))
        tok_cfg_path = model_dir / "tokenizer_config.json"
        tok_cfg = json.loads(tok_cfg_path.read_text(encoding="utf-8")) if tok_cfg_path.is_file() else {}
        pad_token = tok_cfg.get("pad_token", "<pad>")
        if isinstance(pad_token, dict):
            pad_token = pad_token.get("content", "<pad>")

        id2label = config.get("id2label") or {}
        self.index_to_role = {int(k): _canonical_role(str(v), language, int(k)) for k, v in id2label.items()}

        self.tokenizer = Tokenizer.from_file(str(model_dir / "tokenizer.json"))
        self.tokenizer.enable_truncation(max_length=max_length)
        self.tokenizer.enable_padding(pad_id=pad_id, pad_token=str(pad_token))

        opts = ort.SessionOptions()
        opts.intra_op_num_threads = 2
        opts.inter_op_num_threads = 1
        opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
        self.session = ort.InferenceSession(
            str(model_dir / "model.int8.onnx"),
            sess_options=opts,
            providers=["CPUExecutionProvider"],
        )
        self.input_names = {inp.name for inp in self.session.get_inputs()}

    def predict_proba(self, texts: list[str], batch_size: int = 32) -> list[dict[str, float]]:
        if not texts:
            return []
        order = sorted(range(len(texts)), key=lambda i: len(texts[i]))
        outputs: list[dict[str, float] | None] = [None] * len(texts)
        for start in range(0, len(order), batch_size):
            idx_chunk = order[start : start + batch_size]
            encodings = self.tokenizer.encode_batch([texts[i] for i in idx_chunk])
            feeds = {
                "input_ids": np.asarray([e.ids for e in encodings], dtype=np.int64),
                "attention_mask": np.asarray([e.attention_mask for e in encodings], dtype=np.int64),
            }
            if "token_type_ids" in self.input_names:
                feeds["token_type_ids"] = np.zeros_like(feeds["input_ids"], dtype=np.int64)
            logits = self.session.run(["logits"], feeds)[0]
            probs = _softmax(np.asarray(logits, dtype=np.float64))
            for pos, orig in enumerate(idx_chunk):
                scores = {"negative": 0.0, "positive": 0.0, "neutral": 0.0}
                for cls_idx, val in enumerate(probs[pos]):
                    role = self.index_to_role.get(cls_idx)
                    if role in scores and math.isfinite(float(val)):
                        scores[role] += float(val)
                outputs[orig] = scores
        return [x if x is not None else {"negative": 0.0, "positive": 0.0, "neutral": 1.0} for x in outputs]


class SentimentEngine:
    def __init__(self, models_root: str | Path, classifiers: dict[str, Any] | None = None, detector: Any = None):
        root = Path(models_root)
        self.detector = detector
        if classifiers is not None:
            self.classifiers = classifiers
        else:
            self.classifiers = {
                "vi": OnnxClassifier("vi", root / "vi"),
                "en": OnnxClassifier("en", root / "en"),
            }

    def warmup(self) -> None:
        self.classify([{"id": "warmup-vi", "text": "Dịch vụ rất tốt"}, {"id": "warmup-en", "text": "Great service"}])

    def classify(self, items: list[dict[str, str]]) -> dict[str, Any]:
        prepared = []
        for item in items:
            cleaned = clean_text(item["text"])
            if not cleaned:
                prepared.append({"id": item["id"], "language": "unknown", "route": None, "input": "", "mixedLang": True})
                continue
            info = detect_language(cleaned, detector=self.detector)
            route = info["modelRoute"]
            prepared.append(
                {
                    "id": item["id"],
                    "language": info["language"],
                    "route": route,
                    "input": prepare_for_route(route, cleaned) if route else cleaned,
                    "mixedLang": info["language"] in ("mixed", "unknown"),
                }
            )

        by_id: dict[str, dict[str, Any]] = {}
        for route in ("vi", "en"):
            group = [r for r in prepared if r["route"] == route]
            if not group:
                continue
            unique_texts: list[str] = []
            seen: dict[str, int] = {}

            def reg(s: str) -> int:
                idx = seen.get(s)
                if idx is None:
                    idx = len(unique_texts)
                    seen[s] = idx
                    unique_texts.append(s)
                return idx

            main_idx = [reg(r["input"]) for r in group]
            clause_idx = [[reg(c) for c in split_clauses(route, r["input"])] for r in group]
            probs = self.classifiers[route].predict_proba(unique_texts)
            for pos, row in enumerate(group):
                c_scores = [probs[i] for i in clause_idx[pos]] if clause_idx[pos] else None
                cal = calibrate_polarity(probs[main_idx[pos]], c_scores)
                cal["needsReview"] = bool(cal["needsReview"] or row["mixedLang"])
                by_id[row["id"]] = cal

        results = []
        for row in prepared:
            cal = by_id.get(row["id"])
            if cal is None:
                results.append(
                    {
                        "id": row["id"],
                        "language": row["language"],
                        "sentiment": "Unknown",
                        "binaryPolarity": None,
                        "isPolarized": False,
                        "negativeScore": 0.0,
                        "positiveScore": 0.0,
                        "neutralScore": 0.0,
                        "maxNegativeScore": 0.0,
                        "maxPositiveScore": 0.0,
                        "confidence": 0.0,
                        "polarityConfidence": 0.0,
                        "clauseMixed": False,
                        "needsReview": True,
                    }
                )
            else:
                results.append({"id": row["id"], "language": row["language"], **cal})

        return {"model": SPACE, "results": results}
