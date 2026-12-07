from typing import Any, Dict
from common.configuration import AnalysisConfig, DEFAULT_CONFIG


def evaluate_trainer_capacity(
    active_trainee_count: int,
    operational_target: int | None = None,
    config: AnalysisConfig = DEFAULT_CONFIG,
) -> Dict[str, Any]:
    active = max(0, int(active_trainee_count or 0))
    hard_limit = config.max_active_trainees  # Absolute limit: 20

    target = operational_target if operational_target is not None else config.default_operational_target_trainees
    target = max(config.min_operational_target_trainees, min(hard_limit, int(target)))

    available_seats = max(0, hard_limit - active)
    target_seats_remaining = max(0, target - active)
    utilization_pct = round(min(100.0, (active / hard_limit) * 100.0), 1)
    can_accept = active < hard_limit
    above_operational_target = active >= target and active < hard_limit

    return {
        "activeTraineeCount": active,
        "maxActiveTrainees": hard_limit,
        "operationalTarget": target,
        "availableSeats": available_seats,
        "targetSeatsRemaining": target_seats_remaining,
        "capacityUtilizationPct": utilization_pct,
        "canAcceptTrainee": can_accept,
        "aboveOperationalTarget": above_operational_target,
        "atMaxCapacity": active >= hard_limit,
    }
