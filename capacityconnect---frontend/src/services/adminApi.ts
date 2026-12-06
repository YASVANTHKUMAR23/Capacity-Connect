import { authFetch } from './authApi';
import type { AdminUserVerificationSummary } from './digilockerApi';

export interface AdminCourseDetails {
  id: string;
  code: string;
  title: string;
  description: string;
  subject: string;
  trainer: string;
  institution: string;
  imageUrl?: string | null;
  level: string;
  duration: string;
  status: 'Active' | 'Inactive' | 'Draft';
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
      durationMinutes?: number | null;
      sequenceNumber: number;
    }[];
  }[];
  materials: {
    id: string;
    moduleId?: string | null;
    title: string;
    description?: string | null;
    collection?: string | null;
    fileName?: string | null;
    fileFormat?: string | null;
    fileSize?: string | null;
  }[];
}
import {
  AnnouncementItem,
  CourseItem,
  PendingApprovalItem,
  PortalSettings,
  RejectedUserRecord,
  TraineeItem,
  TrainerItem,
  UserDirectoryItem,
} from '../types';
import { MonthData, DivisionItem, CompetencyGaugeItem } from '../context/UnifiedDataContext';

export interface DashboardMetricsResponse {
  totalUsers: number;
  totalTrainers: number;
  totalTrainees: number;
  pendingCount: number;
  activeCoursesCount: number;
  totalCertificates: number;
  totalEnrollmentsCount: number;
  completedEnrollmentsCount: number;
  courseCompletionRate: number;
  avgAssessmentScore: number;
  assessmentPassRate: number;
  divisionStats: DivisionItem[];
  monthlyEnrollments: MonthData[];
}

export const adminApi = {
  // 1. Announcements CRUD
  async getAnnouncements(): Promise<AnnouncementItem[]> {
    const res = await authFetch<AnnouncementItem[]>('/admin/announcements');
    return res.data || [];
  },

  async getAnnouncementsPaginated(params: {
    page?: number;
    limit?: number;
    search?: string;
    type?: string;
    status?: string;
    audience?: string;
    priority?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }): Promise<{
    data: AnnouncementItem[];
    pagination: { page: number; limit: number; totalRecords: number; totalPages: number };
  }> {
    const qs = new URLSearchParams();
    if (params.page) qs.set('page', String(params.page));
    qs.set('limit', '5');
    if (params.search) qs.set('search', params.search);
    if (params.type && params.type !== 'All') qs.set('type', params.type);
    if (params.status && params.status !== 'All') qs.set('status', params.status);
    if (params.audience && params.audience !== 'All') qs.set('audience', params.audience);
    if (params.priority && params.priority !== 'All') qs.set('priority', params.priority);
    if (params.sortBy) qs.set('sortBy', params.sortBy);
    if (params.sortOrder) qs.set('sortOrder', params.sortOrder);

    const res = await authFetch<AnnouncementItem[]>(`/admin/announcements?${qs.toString()}`) as any;
    return {
      data: res.data || [],
      pagination: res.pagination || { page: 1, limit: 5, totalRecords: 0, totalPages: 1 },
    };
  },

  async createAnnouncement(data: Partial<AnnouncementItem>): Promise<AnnouncementItem> {
    const res = await authFetch<AnnouncementItem>('/admin/announcements', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return res.data!;
  },

  async updateAnnouncement(id: string, data: Partial<AnnouncementItem>): Promise<AnnouncementItem> {
    const res = await authFetch<AnnouncementItem>(`/admin/announcements/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
    return res.data!;
  },

  async deleteAnnouncement(id: string): Promise<{ success: boolean; id: string }> {
    const res = await authFetch<{ success: boolean; id: string }>(`/admin/announcements/${id}`, {
      method: 'DELETE',
    });
    return res.data || { success: true, id };
  },

  // 2. User Governance & Approvals
  async getPendingApprovals(): Promise<PendingApprovalItem[]> {
    const res = await authFetch<PendingApprovalItem[]>('/admin/users/pending');
    return res.data || [];
  },

  async getRejectedUsers(): Promise<RejectedUserRecord[]> {
    const res = await authFetch<RejectedUserRecord[]>('/admin/users/rejected');
    return res.data || [];
  },

  async getUserDirectory(): Promise<UserDirectoryItem[]> {
    const res = await authFetch<UserDirectoryItem[]>('/admin/users/directory');
    return res.data || [];
  },

  async approveUser(userId: string): Promise<{
    success: boolean;
    emailSent: boolean;
    emailDeliveryStatus?: 'SENT' | 'FAILED';
    message?: string;
  }> {
    return authFetch(`/admin/users/${userId}/approve`, {
      method: 'PATCH',
    });
  },

  async retryApprovalEmail(userId: string): Promise<{
    success: boolean;
    emailSent: boolean;
    emailDeliveryStatus?: 'SENT' | 'FAILED';
    message?: string;
  }> {
    return authFetch(`/admin/users/${userId}/approval-email/retry`, {
      method: 'POST',
    });
  },

  async rejectUser(userId: string, reason?: string): Promise<any> {
    return authFetch(`/admin/users/${userId}/reject`, {
      method: 'PATCH',
      body: JSON.stringify({ reason }),
    });
  },

  async updateUserRole(userId: string, role: string): Promise<any> {
    return authFetch(`/admin/users/${userId}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    });
  },

  // 3. Courses Management
  async getCourses(): Promise<CourseItem[]> {
    const res = await authFetch<CourseItem[]>('/admin/courses');
    return res.data || [];
  },

  async getCourseDetails(id: string): Promise<AdminCourseDetails> {
    const res = await authFetch<AdminCourseDetails>(`/admin/courses/${id}`);
    if (!res.data) throw new Error('Course details not found.');
    return res.data;
  },

  async createCourse(data: Partial<CourseItem>): Promise<any> {
    return authFetch('/admin/courses', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async updateCourse(id: string, data: Partial<CourseItem>): Promise<any> {
    return authFetch(`/admin/courses/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  },

  async deleteCourse(id: string): Promise<any> {
    return authFetch(`/admin/courses/${id}`, {
      method: 'DELETE',
    });
  },

  // 4. Trainers & Trainees Rosters
  async getTrainers(): Promise<TrainerItem[]> {
    const res = await authFetch<TrainerItem[]>('/admin/trainers');
    return res.data || [];
  },

  async updateTrainer(id: string, data: Partial<TrainerItem>): Promise<any> {
    return authFetch(`/admin/trainers/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  },

  async deleteTrainer(id: string): Promise<any> {
    return authFetch(`/admin/trainers/${id}`, {
      method: 'DELETE',
    });
  },

  async getTrainerDetails(id: string): Promise<any> {
    const res = await authFetch<any>(`/admin/trainers/${id}`);
    return res.data;
  },

  async getTrainees(): Promise<TraineeItem[]> {
    const res = await authFetch<TraineeItem[]>('/admin/trainees');
    return res.data || [];
  },

  async getTraineesPaginated(params: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
    division?: string;
    courseId?: string;
    enrollmentStatus?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }): Promise<{
    data: TraineeItem[];
    counts: { all: number; active: number; inactive: number };
    pagination: { page: number; limit: number; totalRecords: number; totalPages: number };
  }> {
    const qs = new URLSearchParams();
    if (params.page) qs.set('page', String(params.page));
    qs.set('limit', '20');
    if (params.search) qs.set('search', params.search);
    if (params.status && params.status !== 'All') qs.set('status', params.status);
    if (params.division && params.division !== 'All') qs.set('division', params.division);
    if (params.courseId && params.courseId !== 'All') qs.set('courseId', params.courseId);
    if (params.enrollmentStatus && params.enrollmentStatus !== 'All') {
      qs.set('enrollmentStatus', params.enrollmentStatus);
    }
    if (params.sortBy) qs.set('sortBy', params.sortBy);
    if (params.sortOrder) qs.set('sortOrder', params.sortOrder);

    const res = (await authFetch<TraineeItem[]>(`/admin/trainees?${qs.toString()}`)) as any;
    return {
      data: res.data || [],
      counts: res.counts || { all: 0, active: 0, inactive: 0 },
      pagination: res.pagination || { page: 1, limit: 20, totalRecords: 0, totalPages: 1 },
    };
  },

  async getTraineeDetails(id: string): Promise<any> {
    const res = await authFetch<any>(`/admin/trainees/${id}`);
    return res.data;
  },

  async updateTrainee(id: string, data: Partial<TraineeItem>): Promise<any> {
    return authFetch(`/admin/trainees/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  },

  async deleteTrainee(id: string): Promise<any> {
    return authFetch(`/admin/trainees/${id}`, {
      method: 'DELETE',
    });
  },

  // 5. Competencies Matrix
  async getCompetencies(): Promise<CompetencyGaugeItem[]> {
    const res = await authFetch<CompetencyGaugeItem[]>('/admin/competencies');
    return res.data || [];
  },

  async createCompetency(data: Partial<CompetencyGaugeItem>): Promise<any> {
    return authFetch('/admin/competencies', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async updateCompetency(id: string, data: Partial<CompetencyGaugeItem>): Promise<any> {
    return authFetch(`/admin/competencies/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  },

  async deleteCompetency(id: string): Promise<any> {
    return authFetch(`/admin/competencies/${id}`, {
      method: 'DELETE',
    });
  },

  // 5b. Divisions
  async createDivision(data: Partial<DivisionItem>): Promise<any> {
    return authFetch('/admin/divisions', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  // 6. Portal Settings
  async getSettings(): Promise<PortalSettings> {
    const res = await authFetch<PortalSettings>('/admin/settings');
    return res.data!;
  },

  async updateSettings(data: Partial<PortalSettings>): Promise<PortalSettings> {
    const res = await authFetch<PortalSettings>('/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
    return res.data!;
  },

  // 7. Dashboard & Analytics
  async getDashboardMetrics(): Promise<DashboardMetricsResponse> {
    const res = await authFetch<DashboardMetricsResponse>('/admin/dashboard/metrics');
    return res.data!;
  },

  // 8. Dedicated Analytics Endpoints
  async getAnalyticsOverview(): Promise<any> {
    const res = await authFetch('/admin/analytics/overview');
    return res.data;
  },

  async getAnalyticsEnrollments(): Promise<any> {
    const res = await authFetch('/admin/analytics/enrollments');
    return res.data;
  },

  async getAnalyticsAssessments(): Promise<any> {
    const res = await authFetch('/admin/analytics/assessments');
    return res.data;
  },

  async getAnalyticsParticipation(): Promise<any> {
    const res = await authFetch('/admin/analytics/participation');
    return res.data;
  },

  // 9. NVIDIA Kimi K3.1 Pro AI Assistant
  async sendAiChat(question: string, history?: Array<{ role: 'user' | 'assistant'; text: string }>): Promise<any> {
    const res = await authFetch('/admin/ai/chat', {
      method: 'POST',
      body: JSON.stringify({ question, history }),
    });
    return res.data;
  },

  // 10. DigiLocker Trainee Verification Summary
  async getUserVerificationSummary(userId: string): Promise<AdminUserVerificationSummary> {
    const res = await authFetch<AdminUserVerificationSummary>(
      `/admin/users/${encodeURIComponent(userId)}/verification-summary`,
    );
    return res.data!;
  },
};
