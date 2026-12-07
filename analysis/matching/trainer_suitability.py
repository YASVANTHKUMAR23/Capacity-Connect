from typing import Any, Dict
from common.configuration import AnalysisConfig, DEFAULT_CONFIG
from common.validation import clamp_score


def calculate_trainer_suitability(
    information_score: float,
    feedback_score: float | None,
    config: AnalysisConfig = DEFAULT_CONFIG,
) -> Dict[str, Any]:
    info = clamp_score(information_score)
    if feedback_score is None:
        # When feedback is insufficient, suitability relies solely on weighted information score
        # scaled proportionally or clearly marked so feedback is never fabricated.
        # Formula preserved: (info * 0.70) + (feedback * 0.30) when feedback exists;
        # otherwise use info * 0.70 as conservative baseline and flag feedbackInsufficient=True.
        suitability = round(info * config.suitability_info_weight, 2)
        return {
            "informationScore": info,
            "feedbackScore": None,
            "suitabilityScore": suitability,
            "feedbackSufficient": False,
        }

    fb = clamp_score(feedback_score)
    suitability = clamp_score(
        (info * config.suitability_info_weight)
        + (fb * config.suitability_feedback_weight)
    )
    return {
        "informationScore": info,
        "feedbackScore": fb,
        "suitabilityScore": suitability,
        "feedbackSufficient": True,
    }
