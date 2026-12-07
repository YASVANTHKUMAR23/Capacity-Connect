from typing import Dict, List
from common.configuration import AnalysisConfig, DEFAULT_CONFIG


def analyze_competency_gaps(
    competency_score: float | None,
    subject: str,
    target_score: float = DEFAULT_CONFIG.competency_target_score,
    has_evidence: bool = False,
    wants_to_learn: bool = False,
    config: AnalysisConfig = DEFAULT_CONFIG,
) -> Dict[str, object]:
    if not has_evidence or competency_score is None:
        return {
            "proficiencyStatus": "INSUFFICIENT_DATA",
            "knowledgeLevel": "Unassessed",
            "strengths": [],
            "competencyGaps": [f"Baseline assessment needed for {subject}"] if wants_to_learn else [],
            "gapSeverity": "Insufficient Data",
        }

    diff = target_score - competency_score
    if competency_score >= 85.0:
        knowledge_level = "Proficient"
    elif competency_score >= 65.0:
        knowledge_level = "Intermediate"
    elif competency_score >= 45.0:
        knowledge_level = "Developing"
    else:
        knowledge_level = "Foundational"

    if diff <= 0:
        return {
            "proficiencyStatus": "MEETS_TARGET",
            "knowledgeLevel": knowledge_level,
            "strengths": [f"{subject} ({round(competency_score)}%)"],
            "competencyGaps": [],
            "gapSeverity": "None",
        }

    if diff <= config.minor_gap_threshold:
        return {
            "proficiencyStatus": "MINOR_GAP",
            "knowledgeLevel": knowledge_level,
            "strengths": [],
            "competencyGaps": [f"{subject} (Minor gap: {round(diff)}% below target)"],
            "gapSeverity": "Minor",
        }

    return {
        "proficiencyStatus": "MAJOR_GAP",
        "knowledgeLevel": knowledge_level,
        "strengths": [],
        "competencyGaps": [f"{subject} (Major gap: {round(diff)}% below target)"],
        "gapSeverity": "Major",
    }
