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

            if (trainer_id, subject.lower()) in assigned_pairs:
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


def score_compatibility_pair(
    payload: Dict[str, Any],
    config: AnalysisConfig = DEFAULT_CONFIG,
) -> Dict[str, Any]:
    """Canonical single-pair compatibility scoring identical to recommend_trainers_for_trainee."""
    subject = clean_text(payload.get("subject"))
    category = clean_text(payload.get("category"))
    info_raw = payload.get("trainerInformationScore")
    fb_raw = payload.get("trainerFeedbackScore")
    trainer_expertise: List[str] = payload.get("subjectExpertise") or []
    trainee_comp: Dict[str, Any] = payload.get("traineeCompetency") or {}
    active_count = int(payload.get("activeTraineeCount") or 0)
    operational_target = payload.get("operationalTarget")
    override_reason = clean_text(payload.get("overrideReason"))
    match_mode = clean_text(payload.get("subjectMatchMode")) or "exact"

    cap = evaluate_trainer_capacity(active_count, operational_target, config)
    trainee_score = trainee_comp.get("competencyScore")
    already_assigned_trainee = bool(payload.get("alreadyAssignedTrainee", False))
    max_cap = int(cap.get("maxActiveTrainees") or config.max_active_trainees)
    seats_after = (
        int(cap.get("availableSeats") or 0)
        if already_assigned_trainee
        else max(0, int(cap.get("availableSeats") or 0) - 1)
    )

    if info_raw is None:
        base_msg = (
            f"Allocated for {subject} with insufficient competency evidence; "
            f"{seats_after} of {max_cap} seats remaining."
        )
        return {
            "eligible": False,
            "trainerInformationScore": None,
            "trainerFeedbackScore": float(fb_raw) if fb_raw is not None else None,
            "trainerSuitabilityScore": None,
            "traineeCompetencyScore": float(trainee_score) if trainee_score is not None else None,
            "compatibilityScore": None,
            "matchingExplanation": (
                f"{base_msg} [Admin Override: {override_reason}]" if override_reason else base_msg
            ),
            "capacity": cap,
            "reason": f"Trainer competency analysis is unavailable for {subject}.",
        }

    info_score = float(info_raw)
    fb_score = float(fb_raw) if fb_raw is not None else None
    suitability = calculate_trainer_suitability(info_score, fb_score, config)
    comp = compute_compatibility_score(
        subject=subject,
        trainer_subject_score=info_score,
        trainer_suitability=suitability["suitabilityScore"],
        trainer_expertise=trainer_expertise,
        trainer_feedback_score=suitability["feedbackScore"],
        trainee_competency=trainee_comp,
        capacity_info=cap,
        subject_match_mode=match_mode,
    )

    fb_note = (
        f", Feedback {round(suitability['feedbackScore'])}%"
        if suitability["feedbackScore"] is not None
        else ", Subject feedback insufficient"
    )
    action_prefix = "Reassigned" if bool(payload.get("isReassignment")) else "Allocated"
    base_explanation = (
        f"{action_prefix} for {subject}: trainer suitability {round(suitability['suitabilityScore'])}% "
        f"(Info {round(suitability['informationScore'])}%{fb_note}); {seats_after} of {max_cap} seats remaining."
    )
    compatibility_score: float | None = comp["compatibilityScore"] if comp["eligible"] else None

    if not comp["eligible"] and override_reason and cap.get("canAcceptTrainee", False):
        forced_comp = compute_compatibility_score(
            subject=subject,
            trainer_subject_score=max(info_score, 55.0),
            trainer_suitability=suitability["suitabilityScore"],
            trainer_expertise=trainer_expertise or [subject],
            trainer_feedback_score=suitability["feedbackScore"],
            trainee_competency=trainee_comp,
            capacity_info=cap,
            subject_match_mode=match_mode,
        )
        compatibility_score = forced_comp["compatibilityScore"]
        explanation = f"{base_explanation} [Admin Override: {override_reason}]"
    elif override_reason:
        explanation = f"{base_explanation} [Admin Override: {override_reason}]"
    else:
        explanation = base_explanation

    return {
        "eligible": bool(comp["eligible"]),
        "trainerInformationScore": suitability["informationScore"],
        "trainerFeedbackScore": suitability["feedbackScore"],
        "trainerSuitabilityScore": suitability["suitabilityScore"],
        "traineeCompetencyScore": float(trainee_score) if trainee_score is not None else None,
        "compatibilityScore": compatibility_score,
        "matchingExplanation": explanation,
        "capacity": cap,
        "reason": comp["reason"],
    }
