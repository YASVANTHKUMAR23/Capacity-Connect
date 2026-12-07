from typing import Any, Dict, List, Tuple
from common.configuration import AnalysisConfig, DEFAULT_CONFIG
from common.scoring_utils import keyword_overlap_ratio
from common.validation import clamp_score, clean_text, clean_string_list


QUALIFICATION_KEYWORDS = {
    "ph.d": 25.0,
    "phd": 25.0,
    "doctorate": 25.0,
    "m.tech": 22.0,
    "mtech": 22.0,
    "m.sc": 20.0,
    "msc": 20.0,
    "master": 20.0,
    "b.tech": 16.0,
    "btech": 16.0,
    "b.sc": 14.0,
    "bsc": 14.0,
    "bachelor": 14.0,
    "diploma": 10.0,
}

SENIOR_DESIGNATION_KEYWORDS = ("chief", "director", "lead", "principal", "senior", "professor", "head", "scientist")


def score_qualification_and_specialization(
    qualifications: List[str],
    degree_specialization: str,
    subject: str,
    config: AnalysisConfig = DEFAULT_CONFIG,
) -> Tuple[float, List[str], List[str]]:
    evidence: List[str] = []
    missing: List[str] = []

    if not qualifications and not degree_specialization:
        missing.append("Educational qualification and degree specialization")
        return 0.0, evidence, missing

    base_pts = 12.0 if qualifications else 0.0
    combined_qual = " ".join(qualifications).lower()
    for kw, pts in QUALIFICATION_KEYWORDS.items():
        if kw in combined_qual:
            base_pts = max(base_pts, pts)
            break

    if qualifications:
        evidence.append(f"Qualification: {', '.join(qualifications[:2])}")
    else:
        missing.append("Educational qualification")

    alignment = keyword_overlap_ratio(subject, qualifications + ([degree_specialization] if degree_specialization else []))
    spec_bonus = alignment * 5.0
    if degree_specialization:
        evidence.append(f"Specialization: {degree_specialization}")
    else:
        missing.append("Degree / specialization")

    score = min(config.info_weight_qualification, (base_pts * 0.8) + spec_bonus)
    return round(score, 2), evidence, missing


def score_experience_and_role(
    years_experience: Any,
    designation: str,
    organization: str,
    config: AnalysisConfig = DEFAULT_CONFIG,
) -> Tuple[float, List[str], List[str]]:
    evidence: List[str] = []
    missing: List[str] = []

    try:
        years = float(years_experience) if years_experience is not None else None
    except (TypeError, ValueError):
        years = None

    if years is None or years <= 0:
        missing.append("Professional experience (years)")
        exp_pts = 0.0
    else:
        exp_pts = min(18.0, (years / 15.0) * 18.0)
        evidence.append(f"{int(years)} years professional experience")

    desig_clean = clean_text(designation)
    org_clean = clean_text(organization)
    role_pts = 0.0
    if desig_clean:
        role_pts += 4.0 if any(k in desig_clean.lower() for k in SENIOR_DESIGNATION_KEYWORDS) else 2.5
        evidence.append(f"Designation: {desig_clean}")
    else:
        missing.append("Designation")

    if org_clean:
        role_pts += 3.0
        evidence.append(f"Organization: {org_clean}")
    else:
        missing.append("Organization")

    return round(min(config.info_weight_experience, exp_pts + role_pts), 2), evidence, missing


def score_subject_expertise_and_skills(
    subject: str,
    category: str,
    subject_expertise: List[str],
    technical_skills: List[str],
    course_names: List[str],
    course_categories: List[str],
    config: AnalysisConfig = DEFAULT_CONFIG,
) -> Tuple[float, float, float, List[str], List[str]]:
    evidence: List[str] = []
    missing: List[str] = []

    # 1. Subject expertise (up to 30 pts)
    if not subject_expertise:
        expertise_pts = 0.0
        missing.append("Subject expertise")
    else:
        direct_match = any(subject.lower() == s.lower() or subject.lower() in s.lower() or s.lower() in subject.lower() for s in subject_expertise)
        overlap = keyword_overlap_ratio(subject, subject_expertise)
        cat_overlap = keyword_overlap_ratio(category, subject_expertise) if category else 0.0
        ratio = 1.0 if direct_match else max(overlap, cat_overlap * 0.65)
        expertise_pts = config.info_weight_subject_expertise * ratio
        if ratio > 0:
            evidence.append(f"Matched subject expertise ({round(ratio * 100)}%)")

    # 2. Technical skills (up to 15 pts)
    if not technical_skills:
        skills_pts = 0.0
        missing.append("Technical skills")
    else:
        skill_overlap = keyword_overlap_ratio(f"{subject} {category}", technical_skills)
        # Base credit for verified technical skill profile + alignment boost
        skills_pts = config.info_weight_technical_skills * min(1.0, 0.35 + (0.65 * skill_overlap))
        evidence.append(f"Technical skills: {', '.join(technical_skills[:4])}")

    # 3. Course name/category alignment (up to 5 pts — never conclusive proof of expertise)
    course_pts = 0.0
    if course_names or course_categories:
        cat_match = any(
            category and (category.lower() == cc.lower() or subject.lower() in cc.lower())
            for cc in course_categories
        )
        name_overlap = keyword_overlap_ratio(subject, course_names)
        if cat_match or name_overlap >= 0.4:
            course_pts = config.info_weight_course_alignment
            evidence.append("Course name/category alignment (supporting signal only)")
    else:
        missing.append("Course name / category")

    return round(expertise_pts, 2), round(skills_pts, 2), round(course_pts, 2), evidence, missing
