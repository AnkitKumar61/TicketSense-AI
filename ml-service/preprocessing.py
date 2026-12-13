"""One normalizer for deduplication, training and live requests."""
import re
import unicodedata


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFKC", text).casefold()
    text = re.sub(r"\{\{.*?\}\}|\b\w*\d\w*\b", " ", text)
    return " ".join(re.findall(r"[a-z]+", text))
