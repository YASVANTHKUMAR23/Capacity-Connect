import re
from typing import Dict

POSITIVE_WORDS = {
    "clear", "excellent", "great", "helpful", "practical", "insightful", "thorough",
    "engaging", "knowledgeable", "patient", "effective", "informative", "good",
    "supportive", "structured", "responsive", "interactive", "awesome", "best",
    "well", "understood", "useful", "detailed", "hands-on", "easy",
}

NEGATIVE_WORDS = {
    "unclear", "confusing", "confused", "poor", "rushed", "fast", "slow", "boring",
    "unhelpful", "weak", "incomplete", "missing", "vague", "difficult", "hard",
    "ignored", "unanswered", "bad", "worst", "disorganized", "theoretical", "lacking",
}

NEGATION_WORDS = {"not", "no", "never", "neither", "hardly", "barely", "rarely"}


def analyze_comment_sentiment(comment: str) -> Dict[str, object]:
    text = (comment or "").strip().lower()
    if not text:
        return {"label": "neutral", "polarity": 0.0, "hasComment": False}

    tokens = re.findall(r"[a-z]+(?:-[a-z]+)?", text)
    pos_score = 0.0
    neg_score = 0.0

    for idx, tok in enumerate(tokens):
        negated = idx > 0 and tokens[idx - 1] in NEGATION_WORDS
        if tok in POSITIVE_WORDS:
            if negated:
                neg_score += 1.0
            else:
                pos_score += 1.0
        elif tok in NEGATIVE_WORDS:
            if negated:
                pos_score += 0.5
            else:
                neg_score += 1.0

    total_hits = pos_score + neg_score
    if total_hits == 0:
        return {"label": "neutral", "polarity": 0.0, "hasComment": True}

    polarity = (pos_score - neg_score) / total_hits
    if polarity >= 0.2:
        label = "positive"
    elif polarity <= -0.2:
        label = "negative"
    else:
        label = "neutral"

    return {
        "label": label,
        "polarity": round(polarity, 3),
        "hasComment": True,
    }
