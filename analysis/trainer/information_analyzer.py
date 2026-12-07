from datetime import datetime, timezone
from typing import Any, Dict, List
from common.configuration import AnalysisConfig, DEFAULT_CONFIG
from common.scoring_utils import normalize_subject_name
from common.validation import clamp_score, clean_string_list, clean_text
from trainer.information_scoring import (
    score_experience_and_role,
    score_qualification_and_specialization,
    score_subject_expertise_and_skills,
)


def analyze_trainer_information(
    payload: Dict[str, Any],
    config: AnalysisConfig = DEFAULT_CONFIG,
) -> Dict[str, Any]:
    trainer_id = clean_text(payload.get("trainerId"))
    qualifications = clean_string_list(payload.get("qualifications", []))
    degree_specialization = clean_text(payload.get("degreeSpecialization")) or clean_text(payload.get("specialization"))
    years_experience = payload.get("yearsExperience")
    organization = clean_text(payload.get("organization"))
    designation = clean_text(payload.get("designation")) or clean_text(payload.get("roleTitle"))
    subject_expertise = clean_string_list(payload.get("subjectExpertise", []))
    if not subject_expertise and payload.get("specialization"):
        subject_expertise = [clean_text(payload.get("specialization"))]
    technical_skills = clean_string_list(payload.get("technicalSkills", []))
    course_names = clean_string_list(payload.get("courseNames", []))
    course_categories = clean_string_list(payload.get("courseCategories", []))
    target_subjects = payload.get("targetSubjects", [])

    # Build candidate subjects from target catalog/competencies + trainer's declared expertise
    subject_map: Dict[str, str] = {}
    for item in target_subjects:
        if isinstance(item, dict):
            subj = normalize_subject_name(clean_text(item.get("subject") or item.get("name")))
            cat = clean_text(item.get("category")) or "Core Meteorology"
        else:
            subj = normalize_subject_name(clean_text(item))
            cat = "Core Meteorology"
        if subj and subj.lower() not in subject_map:
            subject_map[subj.lower()] = (subj, cat)

    for exp in subject_expertise:
        subj = normalize_subject_name(exp)
        if subj and subj.lower() not in subject_map:
            subject_map[subj.lower()] = (subj, course_categories[0] if course_categories else "Core Meteorology")

    now_iso = datetime.now(timezone.utc).isoformat()
    subject_results: List[Dict[str, Any]] = []

    for _, (subject, category) in subject_map.items():
        q_pts, q_ev, q_miss = score_qualification_and_specialization(
            qualifications, degree_specialization, subject, config
        )
        e_pts, e_ev, e_miss = score_experience_and_role(
            years_experience, designation, organization, config
        )
        s_pts, sk_pts, c_pts, s_ev, s_miss = score_subject_expertise_and_skills(
            subject,
            category,
            subject_expertise,
            technical_skills,
            course_names,
            course_categories,
            config,
        )

        # Important rule: course name alone never proves expertise.
        # If neither subject expertise nor qualification/technical alignment supports this subject, cap suitability.
        total_score = clamp_score(q_pts + e_pts + s_pts + sk_pts + c_pts)
        has_real_subject_evidence = s_pts >= 10.0 or (sk_pts >= 8.0 and q_pts >= 12.0)
        suitable = total_score >= 55.0 and has_real_subject_evidence

        evidence = q_ev + e_ev + s_ev
        missing = list(dict.fromkeys(q_miss + e_miss + s_miss))

        subject_results.append({
            "trainerId": trainer_id,
            "subject": subject,
            "category": category,
            "informationScore": total_score,
            "suitableToTeach": suitable,
            "supportingEvidence": {
                "qualificationPoints": q_pts,
                "experiencePoints": e_pts,
                "expertisePoints": s_pts,
                "skillsPoints": sk_pts,
                "courseAlignmentPoints": c_pts,
                "details": evidence,
            },
            "missingInformation": missing,
            "calculatedAt": now_iso,
        })

    suitable_subjects = [r["subject"] for r in subject_results if r["suitableToTeach"]]
    return {
        "trainerId": trainer_id,
        "subjects": subject_results,
        "suitableSubjects": suitable_subjects,
        "averageInformationScore": round(
            sum(r["informationScore"] for r in subject_results) / len(subject_results), 2
        ) if subject_results else 0.0,
        "calculatedAt": now_iso,
    }
