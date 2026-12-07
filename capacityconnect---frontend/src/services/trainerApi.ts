import { authFetch, getAccessToken } from './authApi';
import {
  TrainerCourse,
  TrainerAssessment,
  AssessmentStatusType,
  AssessmentResultsResponse,
  QuestionBankItem,
  TrainerTrainee,
  TrainerMaterial,
  TrainerFeedbackItem,
  TrainerNotification,
  TrainerCourseModule,
} from '../types';
import { TrainerMonthlyTrend } from '../context/UnifiedDataContext';
import { TrainerProfileData } from '../context/TrainerDataContext';

export interface ReminderDeliveryResult {
  success: boolean;
  status: 'SENT' | 'PARTIAL' | 'FAILED';
  sentToCount: number;
  emailSentCount?: number;
  channels: {
    email: { attempted: boolean; delivered: boolean; message: string };
    inApp: { attempted: boolean; delivered: boolean; message: string };
  };
}

export interface InterventionNoteItem {
  id: string;
  note: string;
  courseId?: string | null;
  courseTitle?: string | null;
  author: string;
  date: string;
  createdAt: string;
}

export interface PaginatedTraineesRow {
  id: string;
  trainee: {
    id: string;
    name: string;
    email: string;
    division: string | null;
    lastActive: string | null;
  };
  enrollment: {
    id: string;
    courseId: string;
    courseTitle: string | null;
    enrolledAt: string;
    status: string;
    rawStatus: string;
    progress: number;
    avgScore: number | null;
    attemptsCount: number;
  };
}

export interface PaginatedTraineesResponse {
  data: PaginatedTraineesRow[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface TrainerDashboardMetricsResponse {
  totalCourses: number;
  totalEnrolled: number;
  completedCount: number;
  avgCompletion: number;
  assessmentsCount: number;
  uniqueTraineesCount: number;
  monthlyTrends: TrainerMonthlyTrend[];
}

export const trainerApi = {
  // 1. Dashboard Metrics
  async getDashboardMetrics(): Promise<TrainerDashboardMetricsResponse> {
    const res = await authFetch<TrainerDashboardMetricsResponse>('/trainer/dashboard');
    return res.data!;
  },

  // 2. Courses
  async getCourses(): Promise<TrainerCourse[]> {
    const res = await authFetch<TrainerCourse[]>('/trainer/courses');
    return res.data || [];
  },

  async createCourse(course: Omit<TrainerCourse, 'id' | 'completionRate'>): Promise<TrainerCourse> {
    const res = await authFetch<TrainerCourse>('/trainer/courses', {
      method: 'POST',
      body: JSON.stringify(course),
    });
    return res.data!;
  },

  async updateCourse(id: string, updates: Partial<TrainerCourse>): Promise<TrainerCourse> {
    const res = await authFetch<TrainerCourse>(`/trainer/courses/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    return res.data!;
  },

  async addModuleToCourse(
    courseId: string,
    moduleData: Omit<TrainerCourseModule, 'id'>,
  ): Promise<TrainerCourseModule> {
    const res = await authFetch<TrainerCourseModule>(`/trainer/courses/${courseId}/modules`, {
      method: 'POST',
      body: JSON.stringify(moduleData),
    });
    return res.data!;
  },

  async updateModule(moduleId: string, updates: { title?: string; description?: string }): Promise<any> {
    const res = await authFetch(`/trainer/modules/${moduleId}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    return res.data!;
  },

  async deleteModule(moduleId: string): Promise<{ success: boolean; id: string }> {
    const res = await authFetch<{ success: boolean; id: string }>(`/trainer/modules/${moduleId}`, {
      method: 'DELETE',
    });
    return res.data!;
  },

  async addLessonToModule(moduleId: string, lessonData: any): Promise<any> {
    const res = await authFetch(`/trainer/modules/${moduleId}/lessons`, {
      method: 'POST',
      body: JSON.stringify(lessonData),
    });
    return res.data!;
  },

  async updateLesson(lessonId: string, updates: any): Promise<any> {
    const res = await authFetch(`/trainer/lessons/${lessonId}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    return res.data!;
  },

  async deleteLesson(lessonId: string): Promise<{ success: boolean; id: string }> {
    const res = await authFetch<{ success: boolean; id: string }>(`/trainer/lessons/${lessonId}`, {
      method: 'DELETE',
    });
    return res.data!;
  },

  async reorderModules(courseId: string, moduleIds: string[]): Promise<any> {
    const res = await authFetch(`/trainer/courses/${courseId}/modules/reorder`, {
      method: 'POST',
      body: JSON.stringify({ moduleIds }),
    });
    return res.data!;
  },

  async reorderLessons(moduleId: string, lessonIds: string[]): Promise<any> {
    const res = await authFetch(`/trainer/modules/${moduleId}/lessons/reorder`, {
      method: 'POST',
      body: JSON.stringify({ lessonIds }),
    });
    return res.data!;
  },

  // 3. Assessments
  async getAssessments(): Promise<TrainerAssessment[]> {
    const res = await authFetch<TrainerAssessment[]>('/trainer/assessments');
    return res.data || [];
  },

  async getAssessmentById(id: string): Promise<TrainerAssessment> {
    const res = await authFetch<TrainerAssessment>(`/trainer/assessments/${id}`);
    return res.data!;
  },

  async getAssessmentResults(id: string): Promise<AssessmentResultsResponse> {
    const res = await authFetch<AssessmentResultsResponse>(`/trainer/assessments/${id}/results`);
    return res.data!;
  },

  async getQuestionBank(filters?: { type?: string; search?: string; courseId?: string }): Promise<QuestionBankItem[]> {
    const params = new URLSearchParams();
    if (filters?.type && filters.type !== 'ALL') params.set('type', filters.type);
    if (filters?.search?.trim()) params.set('search', filters.search.trim());
    if (filters?.courseId && filters.courseId !== 'ALL') params.set('courseId', filters.courseId);
    const qs = params.toString();
    const res = await authFetch<QuestionBankItem[]>(`/trainer/assessments/question-bank${qs ? `?${qs}` : ''}`);
    return res.data || [];
  },

  async createAssessment(payload: Record<string, any>): Promise<TrainerAssessment> {
    const res = await authFetch<TrainerAssessment>('/trainer/assessments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data!;
  },

  async updateAssessment(
    id: string,
    updates: Record<string, any>,
  ): Promise<TrainerAssessment> {
    const res = await authFetch<TrainerAssessment>(`/trainer/assessments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    return res.data!;
  },

  async updateAssessmentStatus(
    id: string,
    status: AssessmentStatusType,
    extra?: { scheduledAt?: string | null; deadline?: string | null },
  ): Promise<TrainerAssessment> {
    const res = await authFetch<TrainerAssessment>(`/trainer/assessments/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, ...(extra || {}) }),
    });
    return res.data!;
  },

  async gradeAttempt(
    attemptId: string,
    grades: { answerId: string; marksAwarded: number; feedback?: string }[],
  ): Promise<any> {
    const res = await authFetch(`/trainer/assessments/attempts/${attemptId}/grade`, {
      method: 'PATCH',
      body: JSON.stringify({ grades }),
    });
    return res.data!;
  },

  async deleteAssessment(id: string): Promise<{ success: boolean; id: string }> {
    const res = await authFetch<{ success: boolean; id: string }>(`/trainer/assessments/${id}`, {
      method: 'DELETE',
    });
    return res.data!;
  },

  // 4. Trainees
  async getTrainees(): Promise<TrainerTrainee[]> {
    const res = await authFetch<TrainerTrainee[]>('/trainer/trainees');
    return res.data || [];
  },

  async getTraineesPaginated(params: {
    page: number;
    limit: number;
    search?: string;
    courseId?: string;
    status?: string;
    division?: string;
  }): Promise<PaginatedTraineesResponse> {
    const qs = new URLSearchParams();
    qs.set('page', String(params.page));
    qs.set('limit', String(params.limit));
    if (params.search?.trim()) qs.set('search', params.search.trim());
    if (params.courseId && params.courseId !== 'All') qs.set('courseId', params.courseId);
    if (params.status && params.status !== 'All') qs.set('status', params.status);
    if (params.division && params.division !== 'All') qs.set('division', params.division);
    const res = await authFetch<PaginatedTraineesResponse>(`/trainer/trainees?${qs.toString()}`);
    return res.data!;
  },

  async exportTraineesCsv(params: {
    search?: string;
    courseId?: string;
    status?: string;
    division?: string;
  }): Promise<Blob> {
    const baseUrl =
      (import.meta as any).env?.VITE_API_URL || 'http://localhost:5000/api/v1';
    const qs = new URLSearchParams();
    if (params.search?.trim()) qs.set('search', params.search.trim());
    if (params.courseId && params.courseId !== 'All') qs.set('courseId', params.courseId);
    if (params.status && params.status !== 'All') qs.set('status', params.status);
    if (params.division && params.division !== 'All') qs.set('division', params.division);
    const token = getAccessToken();
    const res = await fetch(`${baseUrl}/trainer/trainees/export?${qs.toString()}`, {
      method: 'GET',
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      throw new Error('Failed to export trainee enrollments CSV.');
    }
    return await res.blob();
  },

  async getTraineeNotes(traineeId: string, courseId?: string): Promise<InterventionNoteItem[]> {
    const qs = courseId ? `?courseId=${encodeURIComponent(courseId)}` : '';
    const res = await authFetch<InterventionNoteItem[]>(`/trainer/trainees/${traineeId}/notes${qs}`);
    return res.data || [];
  },

  async addTraineeNote(
    traineeId: string,
    note: string,
    courseId: string,
  ): Promise<InterventionNoteItem> {
    const res = await authFetch<InterventionNoteItem>(`/trainer/trainees/${traineeId}/notes`, {
      method: 'POST',
      body: JSON.stringify({ note, courseId }),
    });
    return res.data!;
  },

  async sendReminder(
    traineeIds: string[],
    subject: string,
    message: string,
    channels: { email: boolean; inApp: boolean },
  ): Promise<ReminderDeliveryResult> {
    const res = await authFetch<ReminderDeliveryResult>('/trainer/trainees/remind', {
      method: 'POST',
      body: JSON.stringify({ traineeIds, subject, message, channels }),
    });
    return res.data!;
  },

  // 5. Course Book & Trainer Library
  async getLibrary(params?: {
    collection?: 'COURSE_BOOK' | 'TRAINER_LIBRARY';
    courseId?: string;
    category?: string;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<{
    items: any[];
    pagination: { total: number; page: number; limit: number; totalPages: number };
    analytics: {
      totalCourses: number;
      totalCourseBookFiles: number;
      totalTrainerLibraryResources: number;
      curriculumCoverage: number;
      categoryCounts: Record<string, number>;
      totalViews: number;
      totalDownloads: number;
    };
  }> {
    const qs = new URLSearchParams();
    if (params?.collection) qs.set('collection', params.collection);
    if (params?.courseId && params.courseId !== 'All') qs.set('courseId', params.courseId);
    if (params?.category && params.category !== 'All') qs.set('category', params.category);
    if (params?.search?.trim()) qs.set('search', params.search.trim());
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const queryStr = qs.toString();
    const res = await authFetch(`/trainer/library${queryStr ? `?${queryStr}` : ''}`);
    return res.data!;
  },

  async stageFile(file: File): Promise<{ stagingKey: string; previewUrl: string; sha256: string; size: number }> {
    const baseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';
    const token = getAccessToken();
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch(`${baseUrl}/trainer/storage/stage`, {
      method: 'POST',
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });
    const json = await res.json();
    if (!res.ok || !json?.data?.previewUrl) {
      throw new Error(json?.message || 'File staging upload failed');
    }
    const apiOrigin = baseUrl.replace(/\/api(\/v1)?\/?$/, '');
    return {
      ...json.data,
      previewUrl: `${apiOrigin}${json.data.previewUrl}`,
    };
  },

  uploadLibraryWithProgress(
    formData: FormData,
    onProgress?: (pct: number) => void,
    replaceItemId?: string,
  ): Promise<any> {
    return new Promise((resolve, reject) => {
      const baseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';
      const url = replaceItemId
        ? `${baseUrl}/trainer/library/${replaceItemId}/replace`
        : `${baseUrl}/trainer/library/upload`;

      const xhr = new XMLHttpRequest();
      xhr.open(replaceItemId ? 'PATCH' : 'POST', url, true);
      xhr.withCredentials = true;
      const token = getAccessToken();
      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }

      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && onProgress) {
          onProgress(Math.round((e.loaded / e.total) * 100));
        }
      };

      xhr.onload = () => {
        try {
          const parsed = JSON.parse(xhr.responseText || '{}');
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(parsed.data);
          } else {
            reject({ status: xhr.status, message: parsed.message || 'Upload failed' });
          }
        } catch {
          reject({ status: xhr.status, message: 'Unexpected server response during upload.' });
        }
      };

      xhr.onerror = () => {
        reject({ status: 0, message: 'Network error while uploading file.' });
      };

      xhr.send(formData);
    });
  },

  async updateLibraryItem(id: string, updates: Record<string, any>): Promise<any> {
    const res = await authFetch(`/trainer/library/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    return res.data!;
  },

  async deleteLibraryItem(id: string): Promise<{ success: boolean; id: string }> {
    const res = await authFetch<{ success: boolean; id: string }>(`/trainer/library/${id}`, {
      method: 'DELETE',
    });
    return res.data!;
  },

  async recordLibraryView(id: string): Promise<any> {
    const res = await authFetch(`/trainer/library/${id}/view`, { method: 'POST' });
    return res.data;
  },

  async getMaterials(): Promise<TrainerMaterial[]> {
    const res = await authFetch<TrainerMaterial[]>('/trainer/materials');
    return res.data || [];
  },

  async uploadMaterial(formData: FormData): Promise<TrainerMaterial> {
    const res = await authFetch<TrainerMaterial>('/trainer/materials/upload', {
      method: 'POST',
      body: formData,
    });
    return res.data!;
  },

  async createMaterial(
    material: Omit<TrainerMaterial, 'id' | 'downloadsCount' | 'status'>,
  ): Promise<TrainerMaterial> {
    const res = await authFetch<TrainerMaterial>('/trainer/materials', {
      method: 'POST',
      body: JSON.stringify(material),
    });
    return res.data!;
  },

  async deleteMaterial(id: string): Promise<{ success: boolean; id: string }> {
    const res = await authFetch<{ success: boolean; id: string }>(`/trainer/materials/${id}`, {
      method: 'DELETE',
    });
    return res.data!;
  },

  // 6. Feedback
  async getFeedback(): Promise<TrainerFeedbackItem[]> {
    const res = await authFetch<TrainerFeedbackItem[]>('/trainer/feedback');
    return res.data || [];
  },

  async replyToFeedback(
    feedbackId: string,
    replyText: string,
    markAddressed: boolean,
  ): Promise<{ success: boolean; feedbackId: string; reply: string }> {
    const res = await authFetch<{ success: boolean; feedbackId: string; reply: string }>(
      `/trainer/feedback/${feedbackId}/reply`,
      {
        method: 'POST',
        body: JSON.stringify({ replyText, markAddressed }),
      },
    );
    return res.data!;
  },

  // 7. Notifications
  async getNotifications(): Promise<TrainerNotification[]> {
    const res = await authFetch<TrainerNotification[]>('/trainer/notifications');
    return res.data || [];
  },

  async markNotificationAsRead(id: string): Promise<{ success: boolean; id: string }> {
    const res = await authFetch<{ success: boolean; id: string }>(`/trainer/notifications/${id}/read`, {
      method: 'PATCH',
    });
    return res.data!;
  },

  async markAllNotificationsAsRead(): Promise<{ success: boolean }> {
    const res = await authFetch<{ success: boolean }>('/trainer/notifications/read-all', {
      method: 'POST',
    });
    return res.data!;
  },

  // 8. Profile & Onboarding
  async getCategories(): Promise<{ id: string; name: string; code: string }[]> {
    const res = await authFetch<{ id: string; name: string; code: string }[]>('/trainer/categories');
    return res.data || [];
  },

  async getOnboardingState(): Promise<{
    completed: boolean;
    profile: TrainerProfileData & Record<string, any>;
    categories: { id: string; name: string; code: string }[];
  }> {
    const res = await authFetch<any>('/trainer/onboarding');
    return res.data!;
  },

  async saveOnboarding(payload: {
    qualification: string;
    degreeSpecialization: string;
    yearsExperience: number;
    organization: string;
    designation: string;
    subjectExpertise: string[];
    technicalSkills: string[];
    relevantSkills: string[];
    courseName: string;
    courseCategoryId: string;
  }): Promise<any> {
    const res = await authFetch<any>('/trainer/onboarding', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data!;
  },

  async getProfile(): Promise<TrainerProfileData & Record<string, any>> {
    const res = await authFetch<TrainerProfileData & Record<string, any>>('/trainer/profile');
    return res.data!;
  },

  async updateProfile(updates: Partial<TrainerProfileData> & Record<string, any>): Promise<TrainerProfileData> {
    const res = await authFetch<TrainerProfileData>('/trainer/profile', {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    return res.data!;
  },

  async addCompetency(name: string, percentage: number): Promise<TrainerProfileData> {
    const res = await authFetch<TrainerProfileData>('/trainer/profile/competencies', {
      method: 'POST',
      body: JSON.stringify({ name, percentage }),
    });
    return res.data!;
  },
};
