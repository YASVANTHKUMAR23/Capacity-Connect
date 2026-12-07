from dataclasses import dataclass


@dataclass(frozen=True)
class AnalysisConfig:
    # Trainer Information Competency weights (total = 100)
    info_weight_qualification: float = 25.0
    info_weight_experience: float = 25.0
    info_weight_subject_expertise: float = 30.0
    info_weight_technical_skills: float = 15.0
    info_weight_course_alignment: float = 5.0  # Course name alone never proves expertise

    # Trainer Suitability 70:30 formula
    suitability_info_weight: float = 0.70
    suitability_feedback_weight: float = 0.30

    # Feedback & ABSA settings
    min_feedback_count: int = 2
    library_download_feedback_threshold: float = 0.70

    # Trainee Competency weights
    trainee_onboarding_cap: float = 25.0  # Onboarding provides background, never proof of mastery
    trainee_weight_entrance: float = 0.40
    trainee_weight_ongoing: float = 0.60
    competency_target_score: float = 80.0
    minor_gap_threshold: float = 10.0

    # Trainer capacity settings
    max_active_trainees: int = 20
    default_operational_target_trainees: int = 18
    min_operational_target_trainees: int = 15


DEFAULT_CONFIG = AnalysisConfig()
