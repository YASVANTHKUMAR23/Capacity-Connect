import { authFetch } from './authApi';
import {
  TrainerCourse,
  TrainerAssessment,
  TrainerTrainee,
  TrainerMaterial,
  TrainerFeedbackItem,
  TrainerNotification,
  TrainerCourseModule,
} from '../types';
import { TrainerMonthlyTrend } from '../context/UnifiedDataContext';
import { TrainerProfileData } from '../context/TrainerDataContext';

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

  async createAssessment(
    assessment: Omit<
      TrainerAssessment,
      'id' | 'submissions' | 'submissionRate' | 'passRate' | 'avgScore' | 'avgTimeMins'
    >,
  ): Promise<TrainerAssessment> {
    const res = await authFetch<TrainerAssessment>('/trainer/assessments', {
      method: 'POST',
      body: JSON.stringify(assessment),
    });
    return res.data!;
  },

  async updateAssessment(
    id: string,
    updates: Partial<TrainerAssessment>,
  ): Promise<TrainerAssessment> {
    const res = await authFetch<TrainerAssessment>(`/trainer/assessments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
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

  async sendReminder(
    traineeIds: string[],
    subject: string,
    message: string,
    channels: { email: boolean; inApp: boolean },
  ): Promise<{ success: boolean; sentToCount: number }> {
    const res = await authFetch<{ success: boolean; sentToCount: number }>('/trainer/trainees/remind', {
      method: 'POST',
      body: JSON.stringify({ traineeIds, subject, message, channels }),
    });
    return res.data!;
  },

  // 5. Materials / Library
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

  // 8. Profile
  async getProfile(): Promise<TrainerProfileData> {
    const res = await authFetch<TrainerProfileData>('/trainer/profile');
    return res.data!;
  },

  async updateProfile(updates: Partial<TrainerProfileData>): Promise<TrainerProfileData> {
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
