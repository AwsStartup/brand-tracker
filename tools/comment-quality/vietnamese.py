"""CPU-only, conservative input view. Original evidence must always be retained separately."""
import json
import re
import unicodedata
from pathlib import Path

LEXICON_PATH = Path(__file__).resolve().parents[2] / "backend/src/TopProblem.Core/Language/vi-social-v1.json"
RULES = json.loads(LEXICON_PATH.read_text(encoding="utf-8-sig"))
VERSION = RULES["version"]
TOKENS = re.compile(r"(?P<protected>https?://[^\s]+|www\.[^\s]+|[\w.+-]+@[\w.-]+\.[\w]+|[@#][\w\u0300-\u036f]+|`[^`]*`)|[\w\u0300-\u036f]+", re.IGNORECASE)


def normalize_social(original):
    def replace(match):
        if match.group("protected"):
            return match.group()
        value = unicodedata.normalize("NFC", match.group())
        key = value.lower()
        if len(value) > 1 and all(not c.isalpha() or c.isupper() for c in value):
            return value
        if any(c.isdigit() for c in value) and key != "k0":
            return value
        replacement = RULES["tokens"].get(key)
        rule = RULES["contextual"].get(key)
        if replacement is None and rule:
            left = unicodedata.normalize("NFC", original[max(0, match.start()-128):match.start()]).lower()
            right = unicodedata.normalize("NFC", original[match.end():match.end()+128]).lower()
            if (not (key == "k" and re.search(r"\d\s*$", left))
                    and (not rule.get("left") or re.search(rule["left"], left))
                    and (not rule.get("right") or re.search(rule["right"], right))):
                replacement = rule["replacement"]
        return replacement or value
    return TOKENS.sub(replace, original or "")
