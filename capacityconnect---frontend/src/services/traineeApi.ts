import { API_BASE_URL, authFetch, getAccessToken } from './authApi';
import {
  TraineeAssessmentItem,
  TraineeCourseItem,
  TraineeEarnedCertificate,
  TraineeNotificationItem,
  TraineeUploadedEvidence,
} from '../types';

export interface TraineeAttemptPaper {
  id: string;
  attemptId?: string;
  startedAt?: string;
  expiresAt?: string;
  remainingSeconds?: number;
  savedAnswers?: {
    questionId: string;
    selectedOptionId?: string | null;
    selectedOptionIds?: string[] | null;
    textAnswer?: string | null;
  }[];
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
  attemptId?: string;
  assessmentId: string;
  title: string;
  courseTitle: string;
  attemptNumber: number;
  score: number;
  maxScore: number;
  percentage: number;
  passed: boolean | null;
  passMarks: number;
  passPercentage: number;
  correctCount: number;
  totalQuestions: number;
  timeTakenMinutes: number | null;
  timeTakenLabel?: string;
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
    pendingReview?: boolean;
    marksAwarded: number;
    feedback: string;
  }[];
  weakTopics: { topic: string; wrongCount: number }[];
}

export interface TraineeCourseDetails extends TraineeCourseItem {
  duration?: string;
  modules: {
    id: string;
    title: string;
    description?: string | null;
    sequenceNumber: number;
    lessons: {
      id: string;
      title: string;
      description?: string | null;
      type: string;
      contentUrl?: string | null;
      durationMinutes: number;
      sequenceNumber: number;
      completed: boolean;
      positionSec: number;
    }[];
  }[];
  materials: {
    id: string;
    moduleId?: string | null;
    lessonId?: string | null;
    title: string;
    description?: string | null;
    collection: 'COURSE_BOOK' | 'TRAINER_LIBRARY';
    fileName?: string | null;
    fileFormat: string;
    fileSize: string;
  }[];
  reviews: { id: string; name: string; rating: number; comment?: string | null; createdAt: string }[];
}

export interface OnboardingDiagnostic {
  assessmentId: string;
  title: string;
  timeLimitMinutes: number;
  questions: { id: string; prompt: string; topic: string; options: { id: string; text: string }[] }[];
  answers: { questionId: string; optionId: string | null }[];
  startedAt: string | null;
  expiresAt?: string | null;
  remainingSeconds?: number;
  submitted: boolean;
  results: {
    attemptId: string;
    score: number;
    percentage: number;
    maxScore: number;
    submittedAt?: string;
    competencies: { name: string; score: number; total: number; correct: number }[];
    recommendations: { id: string; title: string; subject: string; trainer: string; description: string | null; imageUrl: string | null }[];
  } | null;
}

export const traineeApi = {
  async getOnboardingState(): Promise<any> {
    const res = await authFetch('/trainee/onboarding');
    return res.data;
  },

  async saveOnboardingStep(step: number): Promise<{ step: number; completed: boolean }> {
    const res = await authFetch('/trainee/onboarding/step', { method: 'PATCH', body: JSON.stringify({ step }) });
    return res.data;
  },

  async saveOnboardingProfile(input: { qualification: string; location: string; phone: string; workExperience: string; interests: string[]; skills: string[] }): Promise<any> {
    const res = await authFetch('/trainee/onboarding/profile', { method: 'PUT', body: JSON.stringify(input) });
    return res.data;
  },

  async getOnboardingPreassessment(): Promise<OnboardingDiagnostic> {
    const res = await authFetch<OnboardingDiagnostic>('/trainee/onboarding/preassessment');
    return res.data as OnboardingDiagnostic;
  },

  async startOnboardingPreassessment(): Promise<{
    startedAt: string | null;
    expiresAt?: string | null;
    remainingSeconds?: number;
    submitted: boolean;
  }> {
    const res = await authFetch('/trainee/onboarding/preassessment/start', { method: 'POST', body: JSON.stringify({}) });
    return res.data;
  },

  async saveOnboardingAnswer(
    questionId: string,
    optionId: string,
  ): Promise<{ saved: boolean; startedAt: string; expiresAt?: string | null }> {
    const res = await authFetch('/trainee/onboarding/preassessment/answers', { method: 'PUT', body: JSON.stringify({ questionId, optionId }) });
    return res.data;
  },

  async submitOnboardingPreassessment(timeTakenSec?: number): Promise<NonNullable<OnboardingDiagnostic['results']>> {
    const res = await authFetch('/trainee/onboarding/preassessment/submit', {
      method: 'POST',
      body: JSON.stringify(timeTakenSec !== undefined ? { timeTakenSec } : {}),
    });
    return res.data;
  },

  async completeOnboarding(): Promise<{ completed: boolean; completedAt: string | null }> {
    const res = await authFetch('/trainee/onboarding/complete', { method: 'POST', body: JSON.stringify({}) });
    return res.data;
  },
  async getCourses(): Promise<TraineeCourseItem[]> {
    const res = await authFetch<TraineeCourseItem[]>('/trainee/courses');
    return res.data || [];
  },

  async getSavedCourses(): Promise<string[]> {
    const res = await authFetch<string[]>('/trainee/saved-courses');
    return res.data || [];
  },

  async saveCourse(courseId: string): Promise<{ courseId: string; saved: boolean }> {
    const res = await authFetch<{ courseId: string; saved: boolean }>(`/trainee/courses/${courseId}/save`, {
      method: 'POST',
    });
    return res.data!;
  },

  async unsaveCourse(courseId: string): Promise<{ courseId: string; saved: boolean }> {
    const res = await authFetch<{ courseId: string; saved: boolean }>(`/trainee/courses/${courseId}/save`, {
      method: 'DELETE',
    });
    return res.data!;
  },

  async getProfile(): Promise<any> {
    const res = await authFetch('/trainee/profile');
    return res.data;
  },

  async updateProfile(input: Record<string, unknown>): Promise<any> {
    const res = await authFetch('/trainee/profile', { method: 'PUT', body: JSON.stringify(input) });
    return res.data;
  },

  async getCertificates(): Promise<TraineeEarnedCertificate[]> {
    const res = await authFetch<TraineeEarnedCertificate[]>('/trainee/certificates');
    return res.data || [];
  },

  async getCertificateDownloadUrl(id: string): Promise<string> {
    const res = await authFetch<string>(`/trainee/certificates/${encodeURIComponent(id)}/download`);
    if (!res.data) throw new Error('Certificate file is unavailable.');
    return res.data;
  },

  async addEvidence(input: { file: File; provider: string; year: string }): Promise<TraineeUploadedEvidence> {
    const body = new FormData();
    body.append('file', input.file);
    body.append('provider', input.provider);
    body.append('year', input.year);
    const res = await authFetch<TraineeUploadedEvidence>('/trainee/evidence/upload', { method: 'POST', body });
    return res.data!;
  },

  async getNotifications(): Promise<TraineeNotificationItem[]> {
    const res = await authFetch<TraineeNotificationItem[]>('/trainee/notifications');
    return res.data || [];
  },

  async getCompetencies() {
    const res = await authFetch('/trainee/competencies');
    return res.data || [];
  },

  async getStudyActivity() {
    const res = await authFetch('/trainee/study-activity');
    return res.data || { monthlyProgress: [], weeklyEngagement: [] };
  },

  async recordStudyActivity(day: string, hours: number, topic: string) {
    const res = await authFetch('/trainee/study-activity', {
      method: 'POST',
      body: JSON.stringify({ day, hours, topic }),
    });
    return res.data;
  },

  async getMentors() {
    const res = await authFetch('/trainee/mentors');
    return res.data || [];
  },

  async getMentorRequests() {
    const res = await authFetch('/trainee/mentor-requests');
    return res.data || [];
  },

  async requestMentorSession(mentorId: string, topic: string, notes?: string) {
    const res = await authFetch('/trainee/mentor-requests', {
      method: 'POST',
      body: JSON.stringify({ mentorId, topic, notes }),
    });
    return res.data;
  },

  async markNotificationRead(id: string) {
    return authFetch(`/trainee/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' });
  },

  async markAllNotificationsRead() {
    return authFetch('/trainee/notifications/read-all', { method: 'PATCH' });
  },

  async getCourseDetails(courseId: string): Promise<TraineeCourseDetails> {
    const res = await authFetch<TraineeCourseDetails>(`/trainee/courses/${encodeURIComponent(courseId)}`);
    if (!res.data) throw new Error('Course details were not returned by the server.');
    return res.data;
  },

  async updateLessonProgress(
    lessonId: string,
    progress: { isCompleted?: boolean; positionSec?: number },
  ) {
    const res = await authFetch(`/trainee/lessons/${encodeURIComponent(lessonId)}/progress`, {
      method: 'PUT',
      body: JSON.stringify(progress),
    });
    return res.data;
  },

  async getLessonNote(lessonId: string): Promise<{ id: string | null; content: string; updatedAt: string | null }> {
    const res = await authFetch<{ id: string | null; content: string; updatedAt: string | null }>(
      `/trainee/lessons/${encodeURIComponent(lessonId)}/note`,
    );
    return res.data || { id: null, content: '', updatedAt: null };
  },

  async saveLessonNote(lessonId: string, content: string): Promise<{ id: string; content: string; updatedAt: string }> {
    const res = await authFetch<{ id: string; content: string; updatedAt: string }>(
      `/trainee/lessons/${encodeURIComponent(lessonId)}/note`,
      {
        method: 'PUT',
        body: JSON.stringify({ content }),
      },
    );
    return res.data!;
  },

  async deleteLessonNote(lessonId: string): Promise<{ deleted: boolean }> {
    const res = await authFetch<{ deleted: boolean }>(
      `/trainee/lessons/${encodeURIComponent(lessonId)}/note`,
      { method: 'DELETE' },
    );
    return res.data!;
  },

  async getLessonDiscussions(lessonId: string): Promise<
    {
      id: string;
      userId: string;
      author: string;
      role: string;
      text: string;
      time: string;
      updatedAt?: string;
      edited?: boolean;
      isOwner: boolean;
    }[]
  > {
    const res = await authFetch<
      {
        id: string;
        userId: string;
        author: string;
        role: string;
        text: string;
        time: string;
        updatedAt?: string;
        edited?: boolean;
        isOwner: boolean;
      }[]
    >(`/trainee/lessons/${encodeURIComponent(lessonId)}/discussions`);
    return res.data || [];
  },

  async postLessonDiscussion(
    lessonId: string,
    content: string,
  ): Promise<{
    id: string;
    userId: string;
    author: string;
    role: string;
    text: string;
    time: string;
    updatedAt?: string;
    edited?: boolean;
    isOwner: boolean;
  }> {
    const res = await authFetch<{
      id: string;
      userId: string;
      author: string;
      role: string;
      text: string;
      time: string;
      updatedAt?: string;
      edited?: boolean;
      isOwner: boolean;
    }>(`/trainee/lessons/${encodeURIComponent(lessonId)}/discussions`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    });
    return res.data!;
  },

  async updateLessonDiscussion(
    commentId: string,
    content: string,
  ): Promise<{
    id: string;
    userId: string;
    author: string;
    role: string;
    text: string;
    time: string;
    updatedAt?: string;
    edited?: boolean;
    isOwner: boolean;
  }> {
    const res = await authFetch<{
      id: string;
      userId: string;
      author: string;
      role: string;
      text: string;
      time: string;
      updatedAt?: string;
      edited?: boolean;
      isOwner: boolean;
    }>(`/trainee/lessons/discussions/${encodeURIComponent(commentId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ content }),
    });
    return res.data!;
  },

  async deleteLessonDiscussion(commentId: string): Promise<{ deleted: boolean; id: string }> {
    const res = await authFetch<{ deleted: boolean; id: string }>(
      `/trainee/lessons/discussions/${encodeURIComponent(commentId)}`,
      { method: 'DELETE' },
    );
    return res.data!;
  },

  async enrollCourse(courseId: string): Promise<any> {
    const res = await authFetch(`/trainee/courses/${courseId}/enroll`, {
      method: 'POST',
    });
    return res.data;
  },

  async submitCourseFeedback(
    courseId: string,
    rating: number,
    metrics: Record<string, number>,
    comment: string,
    feedbackSource: 'COURSE_ENROLLMENT' | 'TRAINER_LIBRARY' = 'COURSE_ENROLLMENT',
  ) {
    const res = await authFetch(`/trainee/courses/${encodeURIComponent(courseId)}/feedback`, {
      method: 'POST',
      body: JSON.stringify({ rating, metrics, comment, feedbackSource }),
    });
    return res.data;
  },

  async getAssessments(courseId?: string): Promise<TraineeAssessmentItem[]> {
    const qs = courseId ? `?courseId=${encodeURIComponent(courseId)}` : '';
    const res = await authFetch<TraineeAssessmentItem[]>(`/trainee/assessments${qs}`);
    return res.data || [];
  },

  async getAssessmentForAttempt(assessmentId: string): Promise<
    TraineeAttemptPaper & {
      attemptId?: string;
      startedAt?: string;
      expiresAt?: string | null;
      remainingSeconds?: number;
      savedAnswers?: {
        questionId: string;
        selectedOptionId?: string | null;
        selectedOptionIds?: string[];
        textAnswer?: string | null;
      }[];
    }
  > {
    const res = await authFetch<any>(`/trainee/assessments/${assessmentId}`);
    return res.data!;
  },

  async saveAssessmentAnswers(
    assessmentId: string,
    payload: {
      attemptId?: string;
      answers: {
        questionId: string;
        selectedOptionId?: string | null;
        selectedOptionIds?: string[] | null;
        textAnswer?: string | null;
      }[];
      tabSwitchCount?: number;
      sequence?: number;
      clientTimestamp?: number;
    },
  ): Promise<{ saved: boolean; stale?: boolean; attemptId: string; savedAt: string }> {
    const res = await authFetch<{ saved: boolean; stale?: boolean; attemptId: string; savedAt: string }>(
      `/trainee/assessments/${assessmentId}/answers`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
    );
    return res.data!;
  },

  async submitAssessment(
    assessmentId: string,
    payload: {
      attemptId?: string;
      answers?: {
        questionId: string;
        selectedOptionId?: string | null;
        selectedOptionIds?: string[] | null;
        textAnswer?: string | null;
      }[];
      timeTakenSec?: number;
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

  async getAssessmentResult(assessmentId: string, attemptId?: string): Promise<TraineeAssessmentResultDetail> {
    const qs = attemptId ? `?attemptId=${encodeURIComponent(attemptId)}` : '';
    const res = await authFetch<TraineeAssessmentResultDetail>(
      `/trainee/assessments/${assessmentId}/results${qs}`,
    );
    return res.data!;
  },

  async getLibraryPaginated(params: {
    page: number;
    limit: number;
    search?: string;
    collection?: 'COURSE_BOOK' | 'TRAINER_LIBRARY' | 'ALL';
    courseId?: string;
    category?: string;
    format?: string;
  }): Promise<{
    items: any[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    courses?: { id: string; title: string; code: string }[];
  }> {
    const qs = new URLSearchParams();
    qs.set('page', String(params.page));
    qs.set('limit', String(params.limit));
    if (params.search?.trim()) qs.set('search', params.search.trim());
    if (params.collection && params.collection !== 'ALL') qs.set('collection', params.collection);
    if (params.courseId && params.courseId !== 'All') qs.set('courseId', params.courseId);
    if (params.category && params.category !== 'All') qs.set('category', params.category);
    if (params.format && params.format !== 'All') qs.set('format', params.format);
    const res = await authFetch<{
      items: any[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
      courses?: { id: string; title: string; code: string }[];
    }>(`/trainee/library?${qs.toString()}`);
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

  async downloadLibraryItem(id: string): Promise<Blob> {
    const token = getAccessToken();
    const response = await fetch(`${API_BASE_URL}/trainee/library/${encodeURIComponent(id)}/download`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    });
    if (!response.ok) throw new Error('Unable to download this course resource.');
    return response.blob();
  },

  async getLibraryFeedbackStatus(courseId?: string): Promise<{
    courseId: string | null;
    courseTitle?: string;
    trainerName?: string;
    categoryName?: string;
    totalEligibleMaterials: number;
    distinctDownloadedCount: number;
    downloadRatio: number;
    thresholdReached: boolean;
    alreadySubmitted: boolean;
    shouldPromptFeedback: boolean;
  }> {
    const qs = courseId ? `?courseId=${encodeURIComponent(courseId)}` : '';
    const res = await authFetch<any>(`/trainee/library/feedback-status${qs}`);
    return res.data!;
  },
};
