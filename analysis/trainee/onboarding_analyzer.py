from typing import Any, Dict, List
from common.configuration import AnalysisConfig, DEFAULT_CONFIG
from common.scoring_utils import keyword_overlap_ratio
from common.validation import clean_string_list, clean_text


def analyze_trainee_onboarding(
    onboarding: Dict[str, Any],
    subject: str,
    category: str = "",
    config: AnalysisConfig = DEFAULT_CONFIG,
) -> Dict[str, Any]:
    qualifications = clean_string_list(onboarding.get("qualifications", []))
    degree_spec = clean_text(onboarding.get("degreeSpecialization"))
    academic_bg = clean_text(onboarding.get("academicBackground"))
    skills = clean_string_list(onboarding.get("technicalSkills", []))
    interests = clean_string_list(onboarding.get("interests", []))
    preferred_subjects = clean_string_list(onboarding.get("preferredSubjects", []))
    learning_goals = clean_text(onboarding.get("learningGoals"))
    previous_exp = clean_text(onboarding.get("previousLearningExp"))

    has_any = bool(
        qualifications
        or degree_spec
        or academic_bg
        or skills
        or interests
        or preferred_subjects
        or learning_goals
        or previous_exp
    )

    query = f"{subject} {category}".strip()
    background_corpus = qualifications + [degree_spec, academic_bg, previous_exp]
    preference_corpus = skills + interests + preferred_subjects + [learning_goals]

    bg_ratio = keyword_overlap_ratio(query, background_corpus)
    pref_ratio = keyword_overlap_ratio(query, preference_corpus)

    # Onboarding can only indicate learning background/familiarity, capped strictly below mastery.
    raw_familiarity = (bg_ratio * 15.0) + (pref_ratio * 10.0)
    familiarity_score = round(min(config.trainee_onboarding_cap, raw_familiarity), 2) if has_any else None

    signals: List[str] = []
    if bg_ratio > 0:
        signals.append("Academic/qualification alignment")
    if pref_ratio > 0:
        signals.append("Preferred subject / skill / interest alignment")

    return {
        "hasOnboarding": has_any,
        "backgroundSignalScore": familiarity_score,
        "wantsToLearn": pref_ratio > 0 or any(subject.lower() in p.lower() for p in preferred_subjects),
        "signals": signals,
    }
