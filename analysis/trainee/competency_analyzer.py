from datetime import datetime, timezone
from typing import Any, Dict, List
from common.configuration import AnalysisConfig, DEFAULT_CONFIG
from common.scoring_utils import keyword_overlap_ratio, normalize_subject_name
from common.validation import clamp_score, clean_text
from trainee.onboarding_analyzer import analyze_trainee_onboarding
from trainee.entrance_assessment_analyzer import analyze_entrance_assessment
from trainee.competency_gap_analyzer import analyze_competency_gaps


def analyze_trainee_competency(
    payload: Dict[str, Any],
    config: AnalysisConfig = DEFAULT_CONFIG,
) -> Dict[str, Any]:
    trainee_id = clean_text(payload.get("traineeId"))
    onboarding = payload.get("onboarding") or {}
    entrance = payload.get("entranceAssessment") or {}
    enrollments: List[Dict[str, Any]] = payload.get("enrollments") or []
    assessments: List[Dict[str, Any]] = payload.get("courseAssessments") or []
    study_activities: List[Dict[str, Any]] = payload.get("studyActivities") or []
    subjects_catalog: List[Dict[str, Any]] = payload.get("subjects") or []

    now_iso = datetime.now(timezone.utc).isoformat()
    subject_entries: List[Dict[str, Any]] = []

    for item in subjects_catalog:
        subj = normalize_subject_name(clean_text(item.get("subject") or item.get("name")))
        if not subj:
            continue
        cat = clean_text(item.get("category")) or "Core Meteorology"
        target_score = float(item.get("targetScore") or config.competency_target_score)

        # Source 1: Onboarding background (never proof of mastery)
        onb = analyze_trainee_onboarding(onboarding, subj, cat, config)

        # Source 2: Entrance assessment
        ent = analyze_entrance_assessment(entrance, subj, cat)

        # Source 3: Ongoing learning activities (enrollments, lesson progress, assessments, study activity)
        matched_enrollments = [
            e for e in enrollments
            if subj.lower() in clean_text(e.get("courseTitle")).lower()
            or cat.lower() == clean_text(e.get("category")).lower()
            or subj.lower() in [s.lower() for s in (e.get("competencies") or [])]
            or keyword_overlap_ratio(subj, [clean_text(e.get("courseTitle")), clean_text(e.get("category"))]) >= 0.45
        ]
        matched_assessments = [
            a for a in assessments
            if subj.lower() in clean_text(a.get("courseTitle")).lower()
            or cat.lower() == clean_text(a.get("category")).lower()
            or subj.lower() in [s.lower() for s in (a.get("competencies") or [])]
            or subj.lower() in clean_text(a.get("topic")).lower()
            or keyword_overlap_ratio(subj, [clean_text(a.get("assessmentTitle")), clean_text(a.get("topic"))]) >= 0.45
        ]
        matched_study = [
            s for s in study_activities
            if keyword_overlap_ratio(subj, [clean_text(s.get("topic"))]) >= 0.4
        ]

        learning_progress = 0.0
        if matched_enrollments:
            learning_progress = round(
                sum(float(e.get("completionPercentage") or 0.0) for e in matched_enrollments) / len(matched_enrollments),
                2,
            )

        assessment_score = None
        if matched_assessments:
            scores = [float(a["percentage"]) for a in matched_assessments if a.get("percentage") is not None]
            if scores:
                assessment_score = round(sum(scores) / len(scores), 2)

        ongoing_score = None
        if assessment_score is not None and matched_enrollments:
            ongoing_score = (assessment_score * 0.75) + (learning_progress * 0.25)
        elif assessment_score is not None:
            ongoing_score = assessment_score
        elif matched_enrollments and learning_progress > 0:
            # Progress alone is capped modestly until validated by an assessment
            ongoing_score = min(75.0, 35.0 + (learning_progress * 0.40))

        study_hours = sum(float(s.get("hours") or 0.0) for s in matched_study)
        if ongoing_score is not None and study_hours > 0:
            ongoing_score = min(100.0, ongoing_score + min(5.0, study_hours * 0.5))

        # Combine Entrance + Ongoing (preserving initial baseline vs ongoing improvement)
        final_score = None
        has_evidence = False
        if ent["hasEvidence"] and ongoing_score is not None:
            final_score = clamp_score(
                (ent["score"] * config.trainee_weight_entrance)
                + (ongoing_score * config.trainee_weight_ongoing)
            )
            has_evidence = True
        elif ongoing_score is not None:
            final_score = clamp_score(ongoing_score)
            has_evidence = True
        elif ent["hasEvidence"]:
            final_score = clamp_score(ent["score"])
            has_evidence = True

        # Optional minor background nudge (never exceeding +/- 4 pts) if objective evidence exists
        if final_score is not None and onb["backgroundSignalScore"] is not None and onb["backgroundSignalScore"] > 0:
            bonus = (onb["backgroundSignalScore"] / config.trainee_onboarding_cap) * 4.0
            final_score = clamp_score(final_score + bonus)

        gaps = analyze_competency_gaps(
            final_score,
            subj,
            target_score,
            has_evidence=has_evidence,
            wants_to_learn=bool(onb["wantsToLearn"]),
            config=config,
        )

        subject_entries.append({
            "traineeId": trainee_id,
            "subject": subj,
            "category": cat,
            "competencyScore": final_score,
            "targetScore": target_score,
            "proficiencyStatus": gaps["proficiencyStatus"],
            "knowledgeLevel": gaps["knowledgeLevel"],
            "strengths": gaps["strengths"],
            "competencyGaps": gaps["competencyGaps"],
            "learningProgress": learning_progress,
            "dataSufficiency": "SUFFICIENT" if has_evidence else "INSUFFICIENT_DATA",
            "evidenceUsed": {
                "onboarding": onb,
                "entranceAssessment": ent,
                "enrollmentsCount": len(matched_enrollments),
                "courseAssessmentsCount": len(matched_assessments),
                "ongoingScore": round(ongoing_score, 2) if ongoing_score is not None else None,
                "studyHours": round(study_hours, 2),
            },
            "calculatedAt": now_iso,
        })

    measured = [s["competencyScore"] for s in subject_entries if s["competencyScore"] is not None]
    all_gaps = [g for s in subject_entries for g in s["competencyGaps"]]

    return {
        "traineeId": trainee_id,
        "subjects": subject_entries,
        "overallCompetencyScore": round(sum(measured) / len(measured), 2) if measured else None,
        "strengths": [st for s in subject_entries for st in s["strengths"]],
        "competencyGaps": all_gaps,
        "calculatedAt": now_iso,
    }
