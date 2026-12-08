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

    # Attribute each unique feedback submission to all valid course competencies,
    # or category when no competency is mapped, or General / Unclassified when ambiguous.
    # Overall ('ALL') still counts each feedback submission strictly once.
    by_subject: Dict[str, List[Dict[str, Any]]] = {}
    for item in feedback_items:
        raw_subjects = item.get("subjects")
        subjects_list: List[str] = []
        if isinstance(raw_subjects, list) and raw_subjects:
            seen = set()
            for s in raw_subjects:
                s_clean = clean_text(s)
                if s_clean and s_clean.lower() not in seen:
                    seen.add(s_clean.lower())
                    subjects_list.append(s_clean)
        elif clean_text(item.get("subject")):
            subjects_list.append(clean_text(item.get("subject")))
        elif clean_text(item.get("category")):
            subjects_list.append(clean_text(item.get("category")))
        else:
            subjects_list.append("General / Unclassified")

        for subj in subjects_list:
            by_subject.setdefault(subj, []).append(item)

    subject_analyses = [run_bucket(subj, items) for subj, items in by_subject.items()]

    return {
        "trainerId": trainer_id,
        "overall": overall,
        "bySubject": subject_analyses,
        "calculatedAt": now_iso,
    }
