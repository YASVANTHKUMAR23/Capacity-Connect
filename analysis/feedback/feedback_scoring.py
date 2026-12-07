from typing import Any, Dict, List
from common.configuration import AnalysisConfig, DEFAULT_CONFIG
from common.validation import clamp_score, validate_rating
from feedback.sentiment_analyzer import analyze_comment_sentiment


def compute_feedback_performance_score(
    feedback_items: List[Dict[str, Any]],
    aspects_analysis: Dict[str, Any],
    config: AnalysisConfig = DEFAULT_CONFIG,
) -> Dict[str, Any]:
    valid_overall = [validate_rating(item.get("rating")) for item in feedback_items]
    valid_overall = [r for r in valid_overall if r is not None]

    count = len(feedback_items)
    if count < config.min_feedback_count or not valid_overall:
        return {
            "feedbackScore": None,
            "dataSufficiency": "INSUFFICIENT_DATA",
            "averageOverallRating": round(sum(valid_overall) / len(valid_overall), 2) if valid_overall else None,
            "sentimentBreakdown": {"positive": 0, "neutral": 0, "negative": 0},
        }

    # Prevent double-counting:
    # Base quantitative score (85%) comes from structured ratings (overall 50% + aspect ratings 50%),
    # while qualitative text polarity adjustment (15% max +/-7.5 pts) ONLY uses written comments
    # and never re-scores numeric star ratings.
    avg_overall = sum(valid_overall) / len(valid_overall)
    overall_pct = (avg_overall / 5.0) * 100.0

    aspect_pcts = [
        v["scoreOutOf100"]
        for v in aspects_analysis.values()
        if isinstance(v, dict) and v.get("scoreOutOf100") is not None
    ]
    aspect_pct = sum(aspect_pcts) / len(aspect_pcts) if aspect_pcts else overall_pct

    rating_component = (overall_pct * 0.50) + (aspect_pct * 0.50)

    sent_counts = {"positive": 0, "neutral": 0, "negative": 0}
    comment_polarities: List[float] = []
    for item in feedback_items:
        comment = (item.get("comment") or "").strip()
        if comment:
            res = analyze_comment_sentiment(comment)
            sent_counts[str(res["label"])] += 1
            comment_polarities.append(float(res["polarity"]))
        else:
            # Classify breakdown purely for reporting when no text comment was supplied
            r = validate_rating(item.get("rating")) or 3.0
            if r >= 4.0:
                sent_counts["positive"] += 1
            elif r <= 2.0:
                sent_counts["negative"] += 1
            else:
                sent_counts["neutral"] += 1

    # Text polarity adjustment bounded to [-7.5, +7.5] ONLY from written comments
    comment_adjustment = 0.0
    if comment_polarities:
        avg_polarity = sum(comment_polarities) / len(comment_polarities)
        comment_adjustment = avg_polarity * 7.5

    final_score = clamp_score(rating_component + comment_adjustment)
    return {
        "feedbackScore": final_score,
        "dataSufficiency": "SUFFICIENT",
        "averageOverallRating": round(avg_overall, 2),
        "sentimentBreakdown": sent_counts,
    }
