from datetime import datetime, timezone
from typing import Any, Dict, List
from common.configuration import AnalysisConfig, DEFAULT_CONFIG
from common.validation import clean_text
from feedback.aspect_analyzer import analyze_feedback_aspects
from feedback.feedback_scoring import compute_feedback_performance_score


def analyze_trainer_feedback(
    payload: Dict[str, Any],
    config: AnalysisConfig = DEFAULT_CONFIG,
) -> Dict[str, Any]:
    trainer_id = clean_text(payload.get("trainerId"))
    feedback_items: List[Dict[str, Any]] = payload.get("feedbackItems") or []
    now_iso = datetime.now(timezone.utc).isoformat()

    def run_bucket(subject: str, items: List[Dict[str, Any]]) -> Dict[str, Any]:
        aspects = analyze_feedback_aspects(items)
        scored = compute_feedback_performance_score(items, aspects, config)
        return {
            "trainerId": trainer_id,
            "subject": subject,
            "feedbackScore": scored["feedbackScore"],
            "averageOverallRating": scored["averageOverallRating"],
            "feedbackCount": len(items),
            "dataSufficiency": scored["dataSufficiency"],
            "sentimentBreakdown": scored["sentimentBreakdown"],
            "aspectScores": aspects,
            "teachingClarityLevel": aspects["teachingClarity"]["classification"],
            "subjectExplanationLevel": aspects["subjectExplanation"]["classification"],
            "practicalExplanationLevel": aspects["practicalExplanation"]["classification"],
            "doubtClarificationLevel": aspects["doubtClarification"]["classification"],
            "calculatedAt": now_iso,
        }

    overall = run_bucket("ALL", feedback_items)

    by_subject: Dict[str, List[Dict[str, Any]]] = {}
    for item in feedback_items:
        subj = clean_text(item.get("subject") or item.get("category"))
        if subj:
            by_subject.setdefault(subj, []).append(item)

    subject_analyses = [run_bucket(subj, items) for subj, items in by_subject.items()]

    return {
        "trainerId": trainer_id,
        "overall": overall,
        "bySubject": subject_analyses,
        "calculatedAt": now_iso,
    }
