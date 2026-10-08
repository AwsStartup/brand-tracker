"""Bounded in-memory retrieval cache. No source text or vectors are written to disk."""
import hashlib
import time
from collections import OrderedDict
import numpy as np

MODEL = "intfloat/multilingual-e5-small"
REVISION = "614241f622f53c4eeff9890bdc4f31cfecc418b3"
SPACE = MODEL + "/" + REVISION + "/mean-256-vi-social-v1"


class E5Encoder:
    def __init__(self, directory):
        import torch
        from transformers import AutoModel, AutoTokenizer
        torch.set_num_threads(2)
        self.torch = torch
        self.tokenizer = AutoTokenizer.from_pretrained(directory, local_files_only=True, trust_remote_code=False)
        self.model = AutoModel.from_pretrained(directory, local_files_only=True, trust_remote_code=False, use_safetensors=True).eval()

    def __call__(self, texts):
        vectors = []
        with self.torch.inference_mode():
            for start in range(0, len(texts), 16):
                batch = self.tokenizer(texts[start:start+16], max_length=256, padding=True, truncation=True, return_tensors="pt")
                hidden = self.model(**batch).last_hidden_state
                mask = batch["attention_mask"].unsqueeze(-1).bool()
                pooled = hidden.masked_fill(~mask, 0).sum(dim=1) / mask.sum(dim=1).clamp(min=1)
                vectors.append(self.torch.nn.functional.normalize(pooled, p=2, dim=1).cpu().numpy())
        return np.concatenate(vectors)


class RankEngine:
    def __init__(self, encoder, max_cache=10000, clock=time.time):
        self.encoder, self.max_cache, self.clock = encoder, max_cache, clock
        self.cache = OrderedDict()

    def purge(self):
        now = self.clock()
        for key in list(self.cache):
            if self.cache[key][1] <= now:
                del self.cache[key]

    def rank(self, query, documents, limit=120):
        self.purge()
        now = self.clock()
        documents = [d for d in documents if d["expires"] > now]
        if not documents:
            return {"model": SPACE, "hits": [], "encoded": 0, "cacheHits": 0}
        keys = [hashlib.sha256((SPACE + "\n" + d["text"]).encode()).hexdigest() for d in documents]
        missing = list(dict.fromkeys(key for key in keys if key not in self.cache))
        by_key = {key: d for key, d in zip(keys, documents)}
        fresh = self.encoder(["query: " + query] + ["passage: " + by_key[key]["text"] for key in missing])
        if fresh.ndim != 2 or len(fresh) != len(missing)+1 or not np.isfinite(fresh).all():
            raise ValueError("Invalid encoder vectors")
        for key, vector in zip(missing, fresh[1:]):
            self.cache[key] = (vector, min(by_key[key]["expires"], now+600))
        scores = np.stack([self.cache[key][0] for key in keys]) @ fresh[0]
        hits = sorted(({"id": d["id"], "score": float(score)} for d, score in zip(documents, scores)), key=lambda h: (-h["score"], h["id"]))[:limit]
        for key in keys:
            self.cache.move_to_end(key)
        while len(self.cache) > self.max_cache:
            self.cache.popitem(last=False)
        return {"model": SPACE, "hits": hits, "encoded": len(missing), "cacheHits": len(documents)-len(missing)}
