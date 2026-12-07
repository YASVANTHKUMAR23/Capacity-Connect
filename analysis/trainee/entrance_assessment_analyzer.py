from typing import Any, Dict, List
from common.scoring_utils import keyword_overlap_ratio, normalize_subject_name
from common.validation import clamp_score, clean_text


def analyze_entrance_assessment(
    entrance: Dict[str, Any],
    subject: str,
    category: str = "",
) -> Dict[str, Any]:
    submitted = bool(entrance.get("submitted"))
    if not submitted:
        return {
            "hasEvidence": False,
            "score": None,
            "correctCount": 0,
            "totalCount": 0,
            "matchedTopics": [],
        }

    # Check subject/topic-wise results
    answers: List[Dict[str, Any]] = entrance.get("answers") or []
    matched_answers = []
    for ans in answers:
        topic = normalize_subject_name(clean_text(ans.get("topic") or ans.get("competencyName")))
        if not topic:
            continue
        if (
            topic.lower() == subject.lower()
            or topic.lower() in subject.lower()
            or subject.lower() in topic.lower()
            or keyword_overlap_ratio(f"{subject} {category}", [topic]) >= 0.4
        ):
            matched_answers.append(ans)

    if matched_answers:
        earned = sum(float(a.get("pointsEarned") or 0) for a in matched_answers)
        possible = sum(float(a.get("pointsPossible") or 10) for a in matched_answers)
        correct = sum(1 for a in matched_answers if a.get("isCorrect"))
        score = clamp_score((earned / possible) * 100.0) if possible > 0 else 0.0
        topics = sorted({clean_text(a.get("topic")) for a in matched_answers if clean_text(a.get("topic"))})
        return {
            "hasEvidence": True,
            "score": score,
            "correctCount": correct,
            "totalCount": len(matched_answers),
            "matchedTopics": topics,
        }

    # Fallback to overall diagnostic score only as weak baseline if no topic mapping exists for this subject
    overall = entrance.get("overallPercentage")
    if overall is not None and not answers:
        return {
            "hasEvidence": True,
            "score": clamp_score(float(overall)),
            "correctCount": int(entrance.get("correctCount") or 0),
            "totalCount": int(entrance.get("totalQuestions") or 0),
            "matchedTopics": [],
        }

    return {
        "hasEvidence": False,
        "score": None,
        "correctCount": 0,
        "totalCount": 0,
        "matchedTopics": [],
    }
