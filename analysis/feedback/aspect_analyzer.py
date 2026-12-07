from typing import Any, Dict, List
from common.validation import validate_rating
from feedback.sentiment_analyzer import analyze_comment_sentiment


ASPECT_KEYWORDS = {
    "teachingClarity": ("clarity", "clear", "explain", "explained", "pace", "delivery", "communication", "understand"),
    "subjectExplanation": ("subject", "concept", "theory", "depth", "topic", "meteorology", "radar", "nwp", "knowledge"),
    "practicalExplanation": ("practical", "example", "hands-on", "lab", "demo", "application", "case", "exercise"),
    "doubtClarification": ("doubt", "question", "clarify", "clarification", "qa", "answered", "support", "help"),
}


def classify_rating_band(score_out_of_5: float | None) -> str:
    if score_out_of_5 is None:
        return "Insufficient Data"
    if score_out_of_5 >= 4.2:
        return "Strong"
    if score_out_of_5 >= 3.4:
        return "Satisfactory"
    if score_out_of_5 >= 2.5:
        return "Needs Improvement"
    return "Weak"


def analyze_feedback_aspects(feedback_items: List[Dict[str, Any]]) -> Dict[str, Any]:
    aspect_sums = {k: 0.0 for k in ASPECT_KEYWORDS}
    aspect_counts = {k: 0 for k in ASPECT_KEYWORDS}
    aspect_comment_sentiments: Dict[str, List[float]] = {k: [] for k in ASPECT_KEYWORDS}

    for item in feedback_items:
        metrics = item.get("metrics") or {}
        if not isinstance(metrics, dict):
            metrics = {}

        # Map both new explicit aspect keys and legacy keys gracefully
        mapped = {
            "teachingClarity": validate_rating(metrics.get("teachingClarity") or metrics.get("contentClarity") or metrics.get("clarity")),
            "subjectExplanation": validate_rating(metrics.get("subjectExplanation") or metrics.get("trainerDelivery") or metrics.get("depth")),
            "practicalExplanation": validate_rating(metrics.get("practicalExplanation") or metrics.get("resourceQuality")),
            "doubtClarification": validate_rating(metrics.get("doubtClarification") or metrics.get("paceOfCourse") or metrics.get("pacing")),
        }

        for aspect, val in mapped.items():
            if val is not None:
                aspect_sums[aspect] += val
                aspect_counts[aspect] += 1

        comment = (item.get("comment") or "").strip()
        if comment:
            lowered = comment.lower()
            sent = analyze_comment_sentiment(comment)
            for aspect, keywords in ASPECT_KEYWORDS.items():
                if any(kw in lowered for kw in keywords):
                    aspect_comment_sentiments[aspect].append(float(sent["polarity"]))

    aspects_out: Dict[str, Any] = {}
    for aspect in ASPECT_KEYWORDS:
        avg_5 = round(aspect_sums[aspect] / aspect_counts[aspect], 2) if aspect_counts[aspect] > 0 else None
        comment_pols = aspect_comment_sentiments[aspect]
        avg_pol = round(sum(comment_pols) / len(comment_pols), 3) if comment_pols else None
        aspects_out[aspect] = {
            "averageRating": avg_5,
            "scoreOutOf100": round((avg_5 / 5.0) * 100.0, 2) if avg_5 is not None else None,
            "classification": classify_rating_band(avg_5),
            "commentPolarity": avg_pol,
            "count": aspect_counts[aspect],
        }

    return aspects_out
