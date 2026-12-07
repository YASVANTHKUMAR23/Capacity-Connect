# Capacity Connect — Dual Competency & Matching Analysis Package

Pure Python analytical & lightweight local NLP engine invoked by the NestJS backend on persisted PostgreSQL records.

## Structure
- `common/`: Configurable scoring weights, validation helpers, normalization utilities.
- `trainer/`: Information-based trainer competency analysis (`0–100`) per subject.
- `feedback/`: Rating aggregation + lexicon-based sentiment & aspect-based sentiment analysis (ABSA) for teaching clarity, subject explanation, practical explanation, and doubt clarification (`0–100`), with double-counting prevention and insufficient-data detection.
- `trainee/`: Onboarding, entrance assessment, and ongoing learning competency & gap analysis.
- `matching/`: 70:30 trainer suitability (`Information * 0.70 + Feedback * 0.30`), trainee-gap-driven compatibility matching with explainable recommendations, and trainer capacity enforcement (max 20 active trainees, operational target 15–20).
- `run_analysis.py`: JSON stdin/stdout bridge for NestJS integration.

## Running Tests
```bash
python -m unittest discover -s analysis/tests -v
```
