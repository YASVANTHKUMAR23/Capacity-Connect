from typing import Any, Dict, List
from common.configuration import AnalysisConfig, DEFAULT_CONFIG
from common.scoring_utils import keyword_overlap_ratio
from common.validation import clean_text
from matching.trainer_suitability import calculate_trainer_suitability
from matching.capacity_manager import evaluate_trainer_capacity
from matching.compatibility_analyzer import compute_compatibility_score


def _resolve_subject_analysis(
    subj_analyses: List[Dict[str, Any]],
    subject: str,
    category: str,
) -> tuple[Dict[str, Any] | None, str]:
    subj_lower = subject.lower()
    cat_lower = category.lower()

    # 1. Exact subject match
    exact = next(
        (sa for sa in subj_analyses if clean_text(sa.get("subject")).lower() == subj_lower),
        None,
    )
    if exact is not None:
        return exact, "exact"

    # 2. Controlled keyword/category fallback (never pick an unrelated subject)
    best_sa = None
    best_overlap = 0.0
    for sa in subj_analyses:
        if not sa.get("suitableToTeach"):
            continue
        sa_subj = clean_text(sa.get("subject"))
        sa_cat = clean_text(sa.get("category")).lower()
        overlap = keyword_overlap_ratio(subject, [sa_subj])
        if overlap >= 0.5 or (cat_lower and sa_cat == cat_lower and overlap >= 0.3):
            if overlap > best_overlap:
                best_overlap = overlap
                best_sa = sa

    if best_sa is not None:
        return best_sa, "controlled_fallback"
    return None, "none"


def _resolve_subject_feedback(
    trainer: Dict[str, Any],
    subject: str,
    category: str,
) -> tuple[float | None, str]:
    subj_fb_list: List[Dict[str, Any]] = trainer.get("subjectFeedbackAnalyses") or []
    subj_lower = subject.lower()
    cat_lower = category.lower()

    exact = next(
        (fa for fa in subj_fb_list if clean_text(fa.get("subject")).lower() == subj_lower),
        None,
    )
    if exact is not None:
        if exact.get("dataSufficiency") == "SUFFICIENT" and exact.get("feedbackScore") is not None:
            return float(exact["feedbackScore"]), "subject_sufficient"
        return None, "subject_insufficient"

    if cat_lower:
        cat_match = next(
            (fa for fa in subj_fb_list if clean_text(fa.get("subject")).lower() == cat_lower),
            None,
        )
        if cat_match is not None and cat_match.get("dataSufficiency") == "SUFFICIENT" and cat_match.get("feedbackScore") is not None:
            return float(cat_match["feedbackScore"]), "category_sufficient"

    # Do NOT substitute overall ALL feedback score for an individual subject
    return None, "subject_insufficient"


def recommend_trainers_for_trainee(
    payload: Dict[str, Any],
    config: AnalysisConfig = DEFAULT_CONFIG,
) -> Dict[str, Any]:
    trainee_id = clean_text(payload.get("traineeId"))
    trainee_subjects: List[Dict[str, Any]] = payload.get("traineeCompetencies") or []
    trainers: List[Dict[str, Any]] = payload.get("trainers") or []
    existing_assignments: List[Dict[str, Any]] = payload.get("existingAssignments") or []

    # Prioritize subjects where the trainee has gaps or wants to learn
    def priority_key(item: Dict[str, Any]) -> tuple:
        status = str(item.get("proficiencyStatus") or "INSUFFICIENT_DATA")
        order = {"MAJOR_GAP": 0, "MINOR_GAP": 1, "INSUFFICIENT_DATA": 2, "MEETS_TARGET": 3}
        score = item.get("competencyScore")
        return (order.get(status, 4), float(score) if score is not None else 50.0)

    ordered_subjects = sorted(trainee_subjects, key=priority_key)
    recommendations: List[Dict[str, Any]] = []
    assigned_pairs = {
        (clean_text(a.get("trainerId")), clean_text(a.get("subject")).lower())
        for a in existing_assignments
        if a.get("status") == "ACTIVE"
    }

    for t_comp in ordered_subjects:
        subject = clean_text(t_comp.get("subject"))
        category = clean_text(t_comp.get("category"))
        if not subject:
            continue

        for trainer in trainers:
            trainer_id = clean_text(trainer.get("trainerId"))
            if not trainer_id:
                continue

            subj_analyses = trainer.get("subjectAnalyses") or []
            matched_subj, match_mode = _resolve_subject_analysis(subj_analyses, subject, category)
            if not matched_subj or not matched_subj.get("suitableToTeach", False):
                continue

            info_score = float(matched_subj.get("informationScore") or 0.0)
            fb_score, fb_status = _resolve_subject_feedback(trainer, subject, category)
            suitability = calculate_trainer_suitability(info_score, fb_score, config)

            cap = evaluate_trainer_capacity(
                int(trainer.get("activeTraineeCount") or 0),
                trainer.get("operationalTarget"),
                config,
            )

            comp = compute_compatibility_score(
                subject=subject,
                trainer_subject_score=info_score,
                trainer_suitability=suitability["suitabilityScore"],
                trainer_expertise=trainer.get("subjectExpertise") or [],
                trainer_feedback_score=suitability["feedbackScore"],
                trainee_competency=t_comp,
                capacity_info=cap,
                subject_match_mode=match_mode,
            )

            if not comp["eligible"]:
                continue

            recommendations.append({
                "traineeId": trainee_id,
                "trainerId": trainer_id,
                "trainerName": clean_text(trainer.get("name")),
                "designation": clean_text(trainer.get("designation")),
                "organization": clean_text(trainer.get("organization")),
                "subject": subject,
                "category": category or clean_text(matched_subj.get("category")),
                "trainerInformationScore": suitability["informationScore"],
                "trainerFeedbackScore": suitability["feedbackScore"],
                "feedbackStatus": fb_status,
                "trainerSuitabilityScore": suitability["suitabilityScore"],
                "traineeCompetencyScore": t_comp.get("competencyScore"),
                "traineeGapStatus": t_comp.get("proficiencyStatus"),
                "compatibilityScore": comp["compatibilityScore"],
                "matchingExplanation": comp["reason"],
                "capacity": cap,
                "alreadyAssigned": (trainer_id, subject.lower()) in assigned_pairs,
            })

    recommendations.sort(key=lambda r: (-float(r["compatibilityScore"]), -float(r["trainerSuitabilityScore"])))

    return {
        "traineeId": trainee_id,
        "recommendations": recommendations,
        "awaitingAllocation": len(recommendations) == 0 and len(ordered_subjects) > 0,
    }
