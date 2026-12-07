import re
from typing import Iterable, Set

STOPWORDS: Set[str] = {
    "and", "or", "the", "of", "in", "for", "to", "with", "on", "a", "an", "by", "at", "from",
}


def tokenize(text: str) -> Set[str]:
    tokens = re.findall(r"[a-z0-9]+", (text or "").lower())
    return {t for t in tokens if len(t) > 1 and t not in STOPWORDS}


def keyword_overlap_ratio(query: str, corpus_items: Iterable[str]) -> float:
    query_tokens = tokenize(query)
    if not query_tokens:
        return 0.0
    corpus_tokens: Set[str] = set()
    for item in corpus_items:
        corpus_tokens.update(tokenize(item))
    if not corpus_tokens:
        return 0.0
    matched = query_tokens.intersection(corpus_tokens)
    return len(matched) / len(query_tokens)


def normalize_subject_name(subject: str) -> str:
    return re.sub(r"\s+", " ", (subject or "").strip())
