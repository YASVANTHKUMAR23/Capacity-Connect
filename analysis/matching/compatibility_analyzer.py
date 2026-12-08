from typing import Any, Dict, List
from common.scoring_utils import keyword_overlap_ratio


def validate_compatibility_score(score: float | None) -> float | None:
    if score is None:
        return None
    numeric = float(score)
    if not 0.0 <= numeric <= 100.0:
        raise ValueError(f"Invalid compatibility score: {numeric}")
    return round(numeric, 2)


def compute_compatibility_score(
    subject: str,
    trainer_subject_score: float,
    trainer_suitability: float,
    trainer_expertise: List[str],
    trainer_feedback_score: float | None,
    trainee_competency: Dict[str, Any],
    capacity_info: Dict[str, Any],
    subject_match_mode: str = "exact",
    allow_override: bool = False,
) -> Dict[str, Any]:
    if not capacity_info.get("canAcceptTrainee", False):
        return {
            "eligible": False,
            "compatibilityScore": 0.0,
            "dimensions": None,
            "evidenceStatus": "CAPACITY_FULL",
            "reason": "Trainer has reached maximum capacity of 20 active trainees.",
        }

    # 1. Subject alignment (0-35 pts) computed strictly from actual expertise evidence
    direct = any(
        subject.lower() == exp.lower() or subject.lower() in exp.lower() or exp.lower() in subject.lower()
        for exp in trainer_expertise
    )
    overlap = keyword_overlap_ratio(subject, trainer_expertise)
    subject_align_pts = 35.0 if direct else round(overlap * 35.0, 2)
    meets_suitability = trainer_subject_score >= 55.0 and (
        direct or overlap >= 0.3 or subject_match_mode != "none"
    )
    if not meets_suitability and not allow_override:
        return {
            "eligible": False,
            "compatibilityScore": 0.0,
            "dimensions": {
                "subjectAlignment": subject_align_pts,
                "trainerSuitability": round((trainer_suitability / 100.0) * 35.0, 2),
                "gapSupport": 0.0,
                "capacityAvailability": 0.0,
            },
            "evidenceStatus": "INSUFFICIENT_SUITABILITY",
            "reason": f"Trainer does not meet minimum subject suitability threshold for {subject}.",
        }

    # 2. Trainer suitability contribution (0-35 pts)
    suitability_pts = round((trainer_suitability / 100.0) * 35.0, 2)

    # 3. Gap support alignment (0-20 pts)
    status = str(trainee_competency.get("proficiencyStatus") or "INSUFFICIENT_DATA")
    score = trainee_competency.get("competencyScore")
    if status in ("MAJOR_GAP", "MINOR_GAP"):
        gap_need = 1.0 if status == "MAJOR_GAP" else 0.75
        gap_pts = round(20.0 * gap_need * (trainer_suitability / 100.0), 2)
    elif status == "INSUFFICIENT_DATA":
        gap_pts = round(14.0 * (trainer_suitability / 100.0), 2)
    else:
        gap_pts = 10.0

    # 4. Capacity headroom bonus (0-10 pts)
    available = int(capacity_info.get("availableSeats") or 0)
    max_cap = int(capacity_info.get("maxActiveTrainees") or 20)
    capacity_pts = round((available / max_cap) * 10.0, 2)

    raw_total = subject_align_pts + suitability_pts + gap_pts + capacity_pts
    total = validate_compatibility_score(raw_total)
    evidence_status = (
        "SUFFICIENT"
        if trainer_feedback_score is not None and score is not None
        else "PARTIAL_EVIDENCE"
    )

    gap_desc = (
        f"{subject} competency gap ({round(float(score))}%)"
        if score is not None and status in ("MAJOR_GAP", "MINOR_GAP")
        else f"{subject} learning requirement"
    )
    fb_note = (
        f" and {round(trainer_feedback_score)}% subject feedback rating"
        if trainer_feedback_score is not None
        else " (subject feedback insufficient; using verified credentials baseline)"
    )
    match_note = " (matched via controlled category/keyword overlap)" if subject_match_mode == "controlled_fallback" else ""
    explanation = (
        f"Recommended because your {gap_desc} matches this trainer's subject expertise{match_note} "
        f"({round(trainer_suitability)}% suitability{fb_note}), and the trainer has {available} "
        f"of {max_cap} mentoring seats available."
    )

    return {
        "eligible": meets_suitability,
        "compatibilityScore": total,
        "dimensions": {
            "subjectAlignment": subject_align_pts,
            "trainerSuitability": suitability_pts,
            "gapSupport": gap_pts,
            "capacityAvailability": capacity_pts,
        },
        "evidenceStatus": evidence_status,
        "reason": explanation,
        "breakdown": {
            "subjectAlignment": subject_align_pts,
            "trainerSuitability": suitability_pts,
            "gapSupport": gap_pts,
            "capacityHeadroom": capacity_pts,
        },
    }
