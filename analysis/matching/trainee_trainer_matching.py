from typing import Any, Dict, List
from common.configuration import AnalysisConfig, DEFAULT_CONFIG
from common.validation import clean_text
from matching.trainer_suitability import calculate_trainer_suitability
from matching.capacity_manager import evaluate_trainer_capacity
from matching.compatibility_analyzer import compute_compatibility_score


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
        if not subject:
            continue

        for trainer in trainers:
            trainer_id = clean_text(trainer.get("trainerId"))
            if not trainer_id:
                continue

            # Look up subject-specific trainer info score
            subj_analyses = trainer.get("subjectAnalyses") or []
            matched_subj = next(
                (sa for sa in subj_analyses if clean_text(sa.get("subject")).lower() == subject.lower()),
                None,
            )
            if not matched_subj:
                # Fallback to best overlapping subject analysis if trainer declared general expertise
                matched_subj = next(
                    (sa for sa in subj_analyses if sa.get("suitableToTeach")),
                    None,
                )
            if not matched_subj or not matched_subj.get("suitableToTeach", False):
                continue

            info_score = float(matched_subj.get("informationScore") or 0.0)
            fb_score = trainer.get("feedbackScore")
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
                "category": clean_text(t_comp.get("category")) or "Core Meteorology",
                "trainerInformationScore": suitability["informationScore"],
                "trainerFeedbackScore": suitability["feedbackScore"],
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
