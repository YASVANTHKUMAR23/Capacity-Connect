import { authFetch } from './authApi';
import { TraineeAssessmentItem, TraineeCourseItem } from '../types';

export interface TraineeAttemptPaper {
  id: string;
  title: string;
  instructions: string;
  type: string;
  courseId: string;
  courseTitle: string;
  moduleTitle: string;
  timeLimitMinutes: number;
  totalMarks: number;
  passMarks: number;
  maxAttempts: number;
  attemptsUsed: number;
  deadline: string | null;
  detectTabSwitching: boolean;
  questions: {
    id: string;
    sequenceNumber: number;
    prompt: string;
    type: 'MCQ' | 'TRUE_FALSE' | 'SHORT_ANSWER' | 'DESCRIPTIVE' | 'MULTI_SELECT';
    points: number;
    topic: string;
    options: { id: string; text: string; indexNum: number }[];
  }[];
}

export interface TraineeAssessmentSubmissionResult {
  attemptId: string;
  assessmentId: string;
  attemptNumber: number;
  score: number;
  maxScore: number;
  percentage: number;
  passed: boolean;
  gradingStatus: string;
  timeTakenSec: number;
  submittedAt: string;
}

export interface TraineeAssessmentResultDetail {
  assessmentId: string;
  title: string;
  courseTitle: string;
  attemptNumber: number;
  score: number;
  maxScore: number;
  percentage: number;
  passed: boolean;
  passMarks: number;
  passPercentage: number;
  correctCount: number;
  totalQuestions: number;
  timeTakenMinutes: number;
  timeLimitMinutes: number;
  classAvgScore: number;
  gradingStatus: string;
  canRevealAnswers: boolean;
  submittedAt: string;
  answerReview: {
    questionId: string;
    questionNumber: number;
    prompt: string;
    type: string;
    points: number;
    yourAnswer: string;
    correctAnswer: string | null;
    explanation: string;
    isCorrect: boolean;
    marksAwarded: number;
    feedback: string;
  }[];
  weakTopics: { topic: string; wrongCount: number }[];
}

export const traineeApi = {
  async getCourses(): Promise<TraineeCourseItem[]> {
    const res = await authFetch<TraineeCourseItem[]>('/trainee/courses');
    return res.data || [];
  },

  async enrollCourse(courseId: string): Promise<any> {
    const res = await authFetch(`/trainee/courses/${courseId}/enroll`, {
      method: 'POST',
    });
    return res.data;
  },

  async getAssessments(courseId?: string): Promise<TraineeAssessmentItem[]> {
    const qs = courseId ? `?courseId=${encodeURIComponent(courseId)}` : '';
    const res = await authFetch<TraineeAssessmentItem[]>(`/trainee/assessments${qs}`);
    return res.data || [];
  },

  async getAssessmentForAttempt(assessmentId: string): Promise<TraineeAttemptPaper> {
    const res = await authFetch<TraineeAttemptPaper>(`/trainee/assessments/${assessmentId}`);
    return res.data!;
  },

  async submitAssessment(
    assessmentId: string,
    payload: {
      answers: { questionId: string; selectedOptionId?: string | null; textAnswer?: string | null }[];
      timeTakenSec: number;
      tabSwitchCount?: number;
    },
  ): Promise<TraineeAssessmentSubmissionResult> {
    const res = await authFetch<TraineeAssessmentSubmissionResult>(
      `/trainee/assessments/${assessmentId}/submit`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
    return res.data!;
  },

  async getAssessmentResult(assessmentId: string): Promise<TraineeAssessmentResultDetail> {
    const res = await authFetch<TraineeAssessmentResultDetail>(
      `/trainee/assessments/${assessmentId}/results`,
    );
    return res.data!;
  },

  async getLibrary(): Promise<any[]> {
    const res = await authFetch<any[]>('/trainee/library');
    return res.data || [];
  },

  async recordLibraryView(id: string): Promise<any> {
    const res = await authFetch(`/trainee/library/${id}/view`, { method: 'POST' });
    return res.data;
  },
};
