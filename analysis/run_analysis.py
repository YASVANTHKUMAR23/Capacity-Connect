import json
import os
import sys

# Ensure analysis directory is importable regardless of working directory
ANALYSIS_DIR = os.path.dirname(os.path.abspath(__file__))
if ANALYSIS_DIR not in sys.path:
    sys.path.insert(0, ANALYSIS_DIR)

from trainer.information_analyzer import analyze_trainer_information
from feedback.feedback_analyzer import analyze_trainer_feedback
from trainee.competency_analyzer import analyze_trainee_competency
from matching.trainee_trainer_matching import (
    recommend_trainers_for_trainee,
    score_compatibility_pair,
)


TASKS = {
    "trainer_information": analyze_trainer_information,
    "trainer_feedback": analyze_trainer_feedback,
    "trainee_competency": analyze_trainee_competency,
    "match_trainee": recommend_trainers_for_trainee,
    "score_compatibility": score_compatibility_pair,
}


def main() -> int:
    raw = sys.stdin.read()
    if not raw.strip():
        sys.stderr.write("Empty JSON input\n")
        return 1

    try:
        request = json.loads(raw)
    except json.JSONDecodeError as exc:
        sys.stderr.write(f"Invalid JSON input: {exc}\n")
        return 1

    task = request.get("task")
    payload = request.get("payload") or {}
    handler = TASKS.get(task)
    if handler is None:
        sys.stderr.write(f"Unknown analysis task: {task}\n")
        return 1

    result = handler(payload)
    sys.stdout.write(json.dumps(result))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
