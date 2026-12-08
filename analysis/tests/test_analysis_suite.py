import json
import os
import subprocess
import sys
import unittest

ANALYSIS_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ANALYSIS_DIR not in sys.path:
    sys.path.insert(0, ANALYSIS_DIR)

from trainer.information_analyzer import analyze_trainer_information
from feedback.feedback_analyzer import analyze_trainer_feedback
from trainee.competency_analyzer import analyze_trainee_competency
from matching.trainer_suitability import calculate_trainer_suitability
from matching.capacity_manager import evaluate_trainer_capacity
from matching.compatibility_analyzer import validate_compatibility_score
from matching.trainee_trainer_matching import (
    recommend_trainers_for_trainee,
    score_compatibility_pair,
)


class TestDualCompetencyEngine(unittest.TestCase):
    def test_trainer_information_score_and_course_name_rule(self):
        # Course name alone must NEVER mark a trainer as suitable without expertise/qualification evidence
        weak_trainer = analyze_trainer_information({
            "trainerId": "tr-weak",
            "courseNames": ["Radar Meteorology Masterclass"],
            "courseCategories": ["Radar Meteorology"],
            "targetSubjects": [{"subject": "Radar Meteorology", "category": "Radar Meteorology"}],
        })
        self.assertEqual(len(weak_trainer["subjects"]), 1)
        self.assertFalse(weak_trainer["subjects"][0]["suitableToTeach"])
        self.assertLess(weak_trainer["subjects"][0]["informationScore"], 55.0)
        self.assertGreater(len(weak_trainer["subjects"][0]["missingInformation"]), 0)

        strong_trainer = analyze_trainer_information({
            "trainerId": "tr-strong",
            "qualifications": ["Ph.D. in Atmospheric Sciences"],
            "degreeSpecialization": "Radar & Tropical Meteorology",
            "yearsExperience": 14,
            "organization": "India Meteorological Department",
            "designation": "Senior Scientist",
            "subjectExpertise": ["Radar Meteorology", "Tropical Cyclones"],
            "technicalSkills": ["Doppler Radar", "Radar Calibration", "Python"],
            "courseNames": ["Radar Meteorology"],
            "courseCategories": ["Radar Meteorology"],
            "targetSubjects": [{"subject": "Radar Meteorology", "category": "Radar Meteorology"}],
        })
        res = strong_trainer["subjects"][0]
        self.assertTrue(res["suitableToTeach"])
        self.assertGreaterEqual(res["informationScore"], 80.0)

    def test_feedback_insufficient_data_and_absa_scoring(self):
        insufficient = analyze_trainer_feedback({
            "trainerId": "tr-1",
            "feedbackItems": [{"rating": 5, "metrics": {"teachingClarity": 5}, "comment": "Great"}],
        })
        self.assertEqual(insufficient["overall"]["dataSufficiency"], "INSUFFICIENT_DATA")
        self.assertIsNone(insufficient["overall"]["feedbackScore"])

        sufficient = analyze_trainer_feedback({
            "trainerId": "tr-1",
            "feedbackItems": [
                {
                    "rating": 5,
                    "subject": "Radar Meteorology",
                    "metrics": {
                        "teachingClarity": 5,
                        "subjectExplanation": 5,
                        "practicalExplanation": 4,
                        "doubtClarification": 5,
                    },
                    "comment": "Very clear explanation with practical radar examples and helpful doubt clarification.",
                },
                {
                    "rating": 4,
                    "subject": "Radar Meteorology",
                    "metrics": {
                        "teachingClarity": 4,
                        "subjectExplanation": 5,
                        "practicalExplanation": 4,
                        "doubtClarification": 4,
                    },
                    "comment": "Informative course and clear concepts.",
                },
            ],
        })
        overall = sufficient["overall"]
        self.assertEqual(overall["dataSufficiency"], "SUFFICIENT")
        self.assertIsNotNone(overall["feedbackScore"])
        self.assertGreaterEqual(overall["feedbackScore"], 80.0)
        self.assertEqual(overall["teachingClarityLevel"], "Strong")

    def test_trainee_competency_does_not_treat_missing_as_zero_and_caps_onboarding(self):
        unassessed = analyze_trainee_competency({
            "traineeId": "te-1",
            "onboarding": {
                "qualifications": ["M.Sc Physics"],
                "preferredSubjects": ["Radar Meteorology"],
                "interests": ["Radar"],
            },
            "entranceAssessment": {"submitted": False},
            "enrollments": [],
            "courseAssessments": [],
            "subjects": [{"subject": "Radar Meteorology", "category": "Radar", "targetScore": 80}],
        })
        subj = unassessed["subjects"][0]
        self.assertEqual(subj["dataSufficiency"], "INSUFFICIENT_DATA")
        self.assertIsNone(subj["competencyScore"])

        assessed = analyze_trainee_competency({
            "traineeId": "te-1",
            "onboarding": {"qualifications": ["M.Sc Meteorology"], "preferredSubjects": ["Radar Meteorology"]},
            "entranceAssessment": {
                "submitted": True,
                "answers": [
                    {"topic": "Radar Meteorology", "isCorrect": False, "pointsEarned": 0, "pointsPossible": 10},
                    {"topic": "Radar Meteorology", "isCorrect": True, "pointsEarned": 10, "pointsPossible": 10},
                ],
            },
            "enrollments": [{"courseTitle": "Doppler Radar Basics", "category": "Radar Meteorology", "completionPercentage": 60}],
            "courseAssessments": [{"courseTitle": "Doppler Radar Basics", "category": "Radar Meteorology", "percentage": 55}],
            "subjects": [{"subject": "Radar Meteorology", "category": "Radar Meteorology", "targetScore": 80}],
        })
        assessed_subj = assessed["subjects"][0]
        self.assertEqual(assessed_subj["dataSufficiency"], "SUFFICIENT")
        self.assertLess(assessed_subj["competencyScore"], 80.0)
        self.assertIn(assessed_subj["proficiencyStatus"], ("MINOR_GAP", "MAJOR_GAP"))

    def test_70_30_suitability_and_capacity_limit_20(self):
        suit = calculate_trainer_suitability(90.0, 80.0)
        self.assertEqual(suit["suitabilityScore"], 87.0)  # 90*0.7 + 80*0.3 = 63 + 24 = 87

        cap_full = evaluate_trainer_capacity(20)
        self.assertFalse(cap_full["canAcceptTrainee"])
        self.assertTrue(cap_full["atMaxCapacity"])
        self.assertEqual(cap_full["availableSeats"], 0)

        match_res = recommend_trainers_for_trainee({
            "traineeId": "te-1",
            "traineeCompetencies": [{
                "subject": "Radar Meteorology",
                "category": "Radar",
                "competencyScore": 52.0,
                "proficiencyStatus": "MAJOR_GAP",
            }],
            "trainers": [
                {
                    "trainerId": "tr-full",
                    "name": "Full Trainer",
                    "designation": "Lead",
                    "organization": "IMD",
                    "subjectExpertise": ["Radar Meteorology"],
                    "subjectAnalyses": [{"subject": "Radar Meteorology", "category": "Radar", "informationScore": 95, "suitableToTeach": True}],
                    "subjectFeedbackAnalyses": [{"subject": "Radar Meteorology", "feedbackScore": 95, "dataSufficiency": "SUFFICIENT"}],
                    "activeTraineeCount": 20,
                },
                {
                    "trainerId": "tr-open",
                    "name": "Open Trainer",
                    "designation": "Senior Scientist",
                    "organization": "IMD",
                    "subjectExpertise": ["Radar Meteorology"],
                    "subjectAnalyses": [{"subject": "Radar Meteorology", "category": "Radar", "informationScore": 85, "suitableToTeach": True}],
                    "subjectFeedbackAnalyses": [{"subject": "Radar Meteorology", "feedbackScore": 90, "dataSufficiency": "SUFFICIENT"}],
                    "activeTraineeCount": 5,
                },
            ],
        })
        self.assertEqual(len(match_res["recommendations"]), 1)
        self.assertEqual(match_res["recommendations"][0]["trainerId"], "tr-open")
        self.assertIn("Radar Meteorology", match_res["recommendations"][0]["matchingExplanation"])

    def test_subject_mismatch_and_subject_specific_feedback_only(self):
        # Trainer suitable ONLY for Climatology must NOT be recommended for Radar Meteorology,
        # and overall ALL feedback must NOT substitute for insufficient subject-specific feedback.
        match_res = recommend_trainers_for_trainee({
            "traineeId": "te-2",
            "traineeCompetencies": [
                {
                    "subject": "Radar Meteorology",
                    "category": "Radar",
                    "competencyScore": 50.0,
                    "proficiencyStatus": "MAJOR_GAP",
                },
                {
                    "subject": "Climatology",
                    "category": "Climate",
                    "competencyScore": 60.0,
                    "proficiencyStatus": "MAJOR_GAP",
                },
            ],
            "trainers": [
                {
                    "trainerId": "tr-climate",
                    "name": "Climate Trainer",
                    "designation": "Scientist",
                    "organization": "IMD",
                    "subjectExpertise": ["Climatology"],
                    "subjectAnalyses": [
                        {"subject": "Climatology", "category": "Climate", "informationScore": 90, "suitableToTeach": True},
                        {"subject": "Radar Meteorology", "category": "Radar", "informationScore": 30, "suitableToTeach": False},
                    ],
                    "subjectFeedbackAnalyses": [
                        {"subject": "ALL", "feedbackScore": 95, "dataSufficiency": "SUFFICIENT"},
                        {"subject": "Climatology", "feedbackScore": None, "dataSufficiency": "INSUFFICIENT_DATA"},
                    ],
                    "activeTraineeCount": 2,
                },
            ],
        })
        # Should match ONLY Climatology (not Radar Meteorology) and NOT use the ALL=95 feedback score
        self.assertEqual(len(match_res["recommendations"]), 1)
        rec = match_res["recommendations"][0]
        self.assertEqual(rec["subject"], "Climatology")
        self.assertIsNone(rec["trainerFeedbackScore"])
        self.assertEqual(rec["feedbackStatus"], "subject_insufficient")
        self.assertEqual(rec["trainerSuitabilityScore"], 63.0)  # 90 * 0.70 only

    def test_empty_feedback_and_multi_competency_and_unclassified_attribution(self):
        empty = analyze_trainer_feedback({"trainerId": "tr-empty", "feedbackItems": []})
        self.assertEqual(empty["overall"]["feedbackCount"], 0)
        self.assertEqual(empty["overall"]["dataSufficiency"], "INSUFFICIENT_DATA")
        self.assertIsNone(empty["overall"]["feedbackScore"])

        multi = analyze_trainer_feedback({
            "trainerId": "tr-multi",
            "feedbackItems": [
                {
                    "id": "fb-1",
                    "rating": 5,
                    "metrics": {"teachingClarity": 5, "subjectExplanation": 5, "practicalExplanation": 5, "doubtClarification": 5},
                    "comment": "Excellent and clear.",
                    "subjects": ["Radar Meteorology", "Tropical Cyclones"],
                    "category": "Severe Weather",
                },
                {
                    "id": "fb-2",
                    "rating": 4,
                    "metrics": {"teachingClarity": 4, "subjectExplanation": 4, "practicalExplanation": 4, "doubtClarification": 4},
                    "comment": "",
                    "subjects": [],
                    "category": "",
                },
            ],
        })
        # Overall must count 2 unique submissions (not 3)
        self.assertEqual(multi["overall"]["feedbackCount"], 2)
        self.assertEqual(multi["overall"]["dataSufficiency"], "SUFFICIENT")
        subj_map = {s["subject"]: s for s in multi["bySubject"]}
        self.assertIn("Radar Meteorology", subj_map)
        self.assertIn("Tropical Cyclones", subj_map)
        self.assertIn("General / Unclassified", subj_map)
        self.assertEqual(subj_map["Radar Meteorology"]["feedbackCount"], 1)
        self.assertEqual(subj_map["Radar Meteorology"]["dataSufficiency"], "INSUFFICIENT_DATA")
        self.assertEqual(subj_map["Tropical Cyclones"]["feedbackCount"], 1)
        self.assertEqual(subj_map["General / Unclassified"]["feedbackCount"], 1)

    def test_cli_bridge_entrypoint(self):
        payload = {
            "task": "trainer_information",
            "payload": {
                "trainerId": "tr-cli",
                "qualifications": ["M.Sc Meteorology"],
                "yearsExperience": 8,
                "organization": "IMD",
                "designation": "Trainer",
                "subjectExpertise": ["Climatology"],
                "technicalSkills": ["Climate Modeling"],
                "targetSubjects": [{"subject": "Climatology", "category": "Climatology"}],
            },
        }
        proc = subprocess.run(
            [sys.executable, os.path.join(ANALYSIS_DIR, "run_analysis.py")],
            input=json.dumps(payload),
            text=True,
            capture_output=True,
            check=True,
        )
        out = json.loads(proc.stdout)
        self.assertEqual(out["trainerId"], "tr-cli")
        self.assertTrue(out["subjects"][0]["suitableToTeach"])

    def test_canonical_compatibility_parity_with_pair_scorer(self):
        rec_payload = {
            "traineeId": "te-canonical",
            "traineeCompetencies": [
                {
                    "subject": "Radar Meteorology",
                    "category": "Radar",
                    "competencyScore": 55.0,
                    "proficiencyStatus": "MINOR_GAP",
                }
            ],
            "trainers": [
                {
                    "trainerId": "tr-1",
                    "name": "Dr. Rao",
                    "designation": "Scientist",
                    "organization": "IMD",
                    "subjectExpertise": ["Radar Meteorology"],
                    "subjectAnalyses": [
                        {"subject": "Radar Meteorology", "category": "Radar", "informationScore": 90, "suitableToTeach": True},
                    ],
                    "subjectFeedbackAnalyses": [
                        {"subject": "Radar Meteorology", "feedbackScore": 80, "dataSufficiency": "SUFFICIENT"},
                    ],
                    "activeTraineeCount": 19,
                }
            ],
        }
        rec_res = recommend_trainers_for_trainee(rec_payload)
        self.assertEqual(len(rec_res["recommendations"]), 1)
        expected_compat = rec_res["recommendations"][0]["compatibilityScore"]

        pair_res = score_compatibility_pair({
            "subject": "Radar Meteorology",
            "category": "Radar",
            "subjectExpertise": ["Radar Meteorology"],
            "trainerInformationScore": 90,
            "trainerFeedbackScore": 80,
            "activeTraineeCount": 19,
            "traineeCompetency": {
                "competencyScore": 55.0,
                "proficiencyStatus": "MINOR_GAP",
            },
        })
        self.assertEqual(pair_res["compatibilityScore"], expected_compat)
        self.assertGreaterEqual(pair_res["compatibilityScore"], 0)
        self.assertLessEqual(pair_res["compatibilityScore"], 100)
        self.assertIn("0 of 20 seats remaining", pair_res["matchingExplanation"])

    def test_excludes_active_assigned_trainer_subject_from_recommendations(self):
        res = recommend_trainers_for_trainee({
            "traineeId": "te-excl",
            "traineeCompetencies": [
                {"subject": "Radar Meteorology", "category": "Radar", "competencyScore": 55.0, "proficiencyStatus": "MINOR_GAP"},
                {"subject": "Climatology", "category": "Climate", "competencyScore": 50.0, "proficiencyStatus": "MAJOR_GAP"},
            ],
            "existingAssignments": [
                {"trainerId": "tr-1", "subject": "Radar Meteorology", "status": "ACTIVE"},
                {"trainerId": "tr-1", "subject": "Climatology", "status": "AWAITING_ALLOCATION"},
            ],
            "trainers": [
                {
                    "trainerId": "tr-1",
                    "name": "Dr. Rao",
                    "designation": "Scientist",
                    "organization": "IMD",
                    "subjectExpertise": ["Radar Meteorology", "Climatology"],
                    "subjectAnalyses": [
                        {"subject": "Radar Meteorology", "category": "Radar", "informationScore": 90, "suitableToTeach": True},
                        {"subject": "Climatology", "category": "Climate", "informationScore": 85, "suitableToTeach": True},
                    ],
                    "subjectFeedbackAnalyses": [],
                    "activeTraineeCount": 5,
                }
            ],
        })
        # Active Radar Meteorology assignment must be excluded; AWAITING_ALLOCATION Climatology must still appear
        subjects = [r["subject"] for r in res["recommendations"]]
        self.assertEqual(subjects, ["Climatology"])

    def test_override_does_not_manufacture_scores_and_score_bounds_enforced(self):
        # Trainer has low info score (40) and empty expertise — admin override must NOT bump to 55 or add subject
        pair_res = score_compatibility_pair({
            "subject": "Radar Meteorology",
            "category": "Radar",
            "subjectExpertise": [],
            "trainerInformationScore": 40,
            "trainerFeedbackScore": None,
            "activeTraineeCount": 2,
            "overrideReason": "Special field duty assignment",
            "traineeCompetency": {"competencyScore": 60.0, "proficiencyStatus": "MINOR_GAP"},
        })
        self.assertEqual(pair_res["trainerInformationScore"], 40.0)
        self.assertEqual(pair_res["dimensions"]["subjectAlignment"], 0.0)
        self.assertIsNotNone(pair_res["compatibilityScore"])
        self.assertLess(pair_res["compatibilityScore"], 55.0)
        self.assertIn("[Admin Override: Special field duty assignment]", pair_res["matchingExplanation"])

        with self.assertRaises(ValueError):
            validate_compatibility_score(105.0)
        with self.assertRaises(ValueError):
            validate_compatibility_score(-1.0)


if __name__ == "__main__":
    unittest.main()
