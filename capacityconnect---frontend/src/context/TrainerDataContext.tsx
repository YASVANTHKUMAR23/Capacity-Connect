import { subscribeToRealtimeEvents } from '../services/realtimeClient';
import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { trainerApi, TrainerDashboardMetricsResponse, ReminderDeliveryResult } from '../services/trainerApi';
import { getAccessToken } from '../services/authApi';
import { useUnifiedData, TrainerMonthlyTrend } from './UnifiedDataContext';
import {
  TrainerCourse,
  TrainerAssessment,
  AssessmentStatusType,
  TrainerTrainee,
  TrainerMaterial,
  TrainerFeedbackItem,
  TrainerNotification,
  TrainerCourseModule,
} from '../types';

export interface TrainerProfileData {
  name: string;
  roleTitle: string;
  specialization: string;
  division: string;
  employeeId: string;
  email: string;
  phone: string;
  officeLocation: string;
  yearsExperience: number;
  profileStrength: number;
  bio: string;
  competencies: { name: string; percentage: number }[];
  qualifications: { degree: string; institution: string; year: string }[];
  certificates: { id: string; title: string; issuer: string; year: string; verified: boolean }[];
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
  actions?: { label: string; actionKey: string }[];
}

interface TrainerDataContextType {
  // Real Application Data for Graphs
  monthlyTrends: TrainerMonthlyTrend[];
  dashboardMetrics: TrainerDashboardMetricsResponse | null;

  // Courses
  courses: TrainerCourse[];
  selectedCourseId: string | null;
  setSelectedCourseId: (id: string | null) => void;
  addCourse: (course: Omit<TrainerCourse, 'id' | 'completionRate'>) => Promise<TrainerCourse>;
  updateCourse: (id: string, updates: Partial<TrainerCourse>) => Promise<TrainerCourse>;
  addModuleToCourse: (courseId: string, module: Omit<TrainerCourseModule, 'id'>) => Promise<void>;

  // Assessments
  assessments: TrainerAssessment[];
  selectedAssessmentId: string | null;
  setSelectedAssessmentId: (id: string | null) => void;
  addAssessment: (assessment: Record<string, any>) => Promise<TrainerAssessment>;
  deleteAssessment: (id: string) => Promise<void>;
  updateAssessment: (id: string, updates: Record<string, any>) => Promise<TrainerAssessment>;
  updateAssessmentStatus: (
    id: string,
    status: AssessmentStatusType,
    extra?: { scheduledAt?: string | null; deadline?: string | null },
  ) => Promise<TrainerAssessment>;
  refreshAssessments: () => Promise<void>;

  // Trainees
  trainees: TrainerTrainee[];
  selectedTraineeId: string | null;
  setSelectedTraineeId: (id: string | null) => void;
  sendReminder: (
    traineeIds: string[],
    subject: string,
    message: string,
    channels: { email: boolean; inApp: boolean },
  ) => Promise<ReminderDeliveryResult>;

  // Library
  materials: TrainerMaterial[];
  addMaterial: (material: Omit<TrainerMaterial, 'id' | 'downloadsCount' | 'status'>) => Promise<void>;
  uploadMaterial: (formData: FormData) => Promise<TrainerMaterial>;
  refreshMaterials: () => Promise<void>;
  deleteMaterial: (id: string) => Promise<void>;

  // Feedback
  feedbackItems: TrainerFeedbackItem[];
  replyToFeedback: (id: string, replyText: string, markAddressed: boolean) => Promise<void>;

  // Notifications
  notifications: TrainerNotification[];
  markNotificationAsRead: (id: string) => Promise<void>;
  markAllNotificationsAsRead: () => Promise<void>;

  // Profile
  profile: TrainerProfileData;
  updateProfile: (updates: Partial<TrainerProfileData>) => Promise<void>;
  addCompetency: (name: string, percentage: number) => Promise<void>;
  addCertificate: (cert: { title: string; issuer: string; year: string }) => Promise<void>;

  // Chatbot Copilot
  isChatbotOpen: boolean;
  setIsChatbotOpen: (open: boolean) => void;
  chatMessages: ChatMessage[];
  sendChatMessage: (text: string) => void;

  isLoading: boolean;
  coursesError: string | null;
  refreshAllData: () => Promise<void>;
}

const defaultProfile: TrainerProfileData = {
  name: '',
  roleTitle: 'Senior Scientist / Lead Trainer',
  specialization: 'Tropical Meteorology',
  division: 'Cyclone Warning Division',
  employeeId: 'IMD-TR-001',
  email: '',
  phone: '',
  officeLocation: 'New Delhi HQ',
  yearsExperience: 10,
  profileStrength: 90,
  bio: '',
  competencies: [],
  qualifications: [],
  certificates: [],
};

const TrainerDataContext = createContext<TrainerDataContextType | undefined>(undefined);

export const TrainerDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const unified = useUnifiedData();

  const [courses, setCourses] = useState<TrainerCourse[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);

  const [assessments, setAssessments] = useState<TrainerAssessment[]>([]);
  const [selectedAssessmentId, setSelectedAssessmentId] = useState<string | null>(null);

  const [trainees, setTrainees] = useState<TrainerTrainee[]>([]);
  const [selectedTraineeId, setSelectedTraineeId] = useState<string | null>(null);

  const [materials, setMaterials] = useState<TrainerMaterial[]>([]);
  const [feedbackItems, setFeedbackItems] = useState<TrainerFeedbackItem[]>([]);
  const [notifications, setNotifications] = useState<TrainerNotification[]>([]);
  const [profile, setProfile] = useState<TrainerProfileData>(defaultProfile);
  const [dashboardMetrics, setDashboardMetrics] = useState<TrainerDashboardMetricsResponse | null>(null);
  const [monthlyTrends, setMonthlyTrends] = useState<TrainerMonthlyTrend[]>([]);

  const [isChatbotOpen, setIsChatbotOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [coursesError, setCoursesError] = useState<string | null>(null);

  const isFetchingRef = useRef(false);
  const hasCompletedInitialSyncRef = useRef(false);
  const activeRefreshPromiseRef = useRef<Promise<void> | null>(null);

  const refreshAllData = useCallback(async () => {
    if (activeRefreshPromiseRef.current) {
      return activeRefreshPromiseRef.current;
    }

    const refreshPromise = (async () => {
      isFetchingRef.current = true;
      try {
        const token = getAccessToken();
        if (!token) {
          setIsLoading(false);
          hasCompletedInitialSyncRef.current = false;
          return;
        }

        const results = await Promise.allSettled([
          trainerApi.getDashboardMetrics(),
          trainerApi.getCourses(),
          trainerApi.getAssessments(),
          trainerApi.getTrainees(),
          trainerApi.getMaterials(),
          trainerApi.getFeedback(),
          trainerApi.getNotifications(),
          trainerApi.getProfile(),
        ]);

        const [
          metricsRes,
          coursesRes,
          assessmentsRes,
          traineesRes,
          materialsRes,
          feedbackRes,
          notificationsRes,
          profileRes,
        ] = results;

        if (metricsRes.status === 'fulfilled' && metricsRes.value) {
          setDashboardMetrics(metricsRes.value);
          if (metricsRes.value.monthlyTrends) {
            setMonthlyTrends(metricsRes.value.monthlyTrends);
          }
        }

        if (coursesRes.status === 'fulfilled') {
          setCoursesError(null);
          const fetchedCourses = coursesRes.value;
          setCourses(fetchedCourses);
          if (fetchedCourses.length > 0 && !selectedCourseId) {
            setSelectedCourseId(fetchedCourses[0].id);
          }
        }

        if (assessmentsRes.status === 'fulfilled') {
          const fetchedAssessments = assessmentsRes.value;
          setAssessments(fetchedAssessments);
          if (fetchedAssessments.length > 0 && !selectedAssessmentId) {
            setSelectedAssessmentId(fetchedAssessments[0].id);
          }
        }

        if (traineesRes.status === 'fulfilled') {
          const fetchedTrainees = traineesRes.value;
          setTrainees(fetchedTrainees);
          if (fetchedTrainees.length > 0 && !selectedTraineeId) {
            setSelectedTraineeId(fetchedTrainees[0].id);
          }
        }

        if (materialsRes.status === 'fulfilled') {
          setMaterials(materialsRes.value);
        }

        if (feedbackRes.status === 'fulfilled') {
          setFeedbackItems(feedbackRes.value);
        }

        if (notificationsRes.status === 'fulfilled') {
          setNotifications(notificationsRes.value);
        }

        if (profileRes.status === 'fulfilled' && profileRes.value) {
          setProfile(profileRes.value);
        }

        hasCompletedInitialSyncRef.current = true;
      } catch (err) {
        console.error('[TrainerDataContext] Synchronization error:', err);
      } finally {
        setIsLoading(false);
        isFetchingRef.current = false;
        activeRefreshPromiseRef.current = null;
      }
    })();

    activeRefreshPromiseRef.current = refreshPromise;
    return refreshPromise;
  }, [selectedCourseId, selectedAssessmentId, selectedTraineeId]);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) {
      hasCompletedInitialSyncRef.current = false;
      setIsLoading(false);
      return;
    }

    if (!hasCompletedInitialSyncRef.current && !isFetchingRef.current) {
      refreshAllData();
    }
  }, [refreshAllData]);

  useEffect(() => {
    const handleLogin = () => {
      hasCompletedInitialSyncRef.current = false;
      setIsLoading(true);
      void refreshAllData();
    };
    const handleLogout = () => {
      hasCompletedInitialSyncRef.current = false;
      setIsLoading(false);
      isFetchingRef.current = false;
      activeRefreshPromiseRef.current = null;
    };

    window.addEventListener('cc_auth_login', handleLogin);
    window.addEventListener('cc_auth_logout', handleLogout);
    window.addEventListener('cc_session_expired', handleLogout);

  return () => {
      window.removeEventListener('cc_auth_login', handleLogin);
      window.removeEventListener('cc_auth_logout', handleLogout);
      window.removeEventListener('cc_session_expired', handleLogout);
    };
  }, [refreshAllData]);

  // CRUD Implementations
  const addCourse = async (courseData: Omit<TrainerCourse, 'id' | 'completionRate'>): Promise<TrainerCourse> => {
    try {
      const created = await trainerApi.createCourse(courseData);
      setCourses((prev) => [created, ...prev]);
      unified.publishCourseGlobally({
        title: courseData.title,
        category: courseData.category,
        level: courseData.level,
        duration: courseData.duration,
        description: courseData.description,
        modulesCount: courseData.modulesCount,
        modules: courseData.modules || [],
      });
      return created;
    } catch (err) {
      console.error('Failed to create course in DB:', err);
      throw err;
    }
  };

  const updateCourse = async (id: string, updates: Partial<TrainerCourse>): Promise<TrainerCourse> => {
    try {
      const updated = await trainerApi.updateCourse(id, updates);
      setCourses((prev) => prev.map((c) => (c.id === id ? { ...c, ...updated } : c)));
      unified.updateSharedCourse(id, updates);
      return updated;
    } catch (err) {
      console.error('Failed to update course in DB:', err);
      throw err;
    }
  };

  const addModuleToCourse = async (courseId: string, moduleData: Omit<TrainerCourseModule, 'id'>) => {
    try {
      const createdModule = await trainerApi.addModuleToCourse(courseId, moduleData);
      setCourses((prev) =>
        prev.map((c) => {
          if (c.id !== courseId) return c;
          const updatedModules = [...c.modules, createdModule];
          return {
            ...c,
            modulesCount: updatedModules.length,
            modules: updatedModules,
          };
        }),
      );
    } catch (err) {
      console.error('Failed to add module in DB:', err);
      throw err;
    }
  };

  const refreshAssessments = async () => {
    try {
      const fetched = await trainerApi.getAssessments();
      setAssessments(fetched);
    } catch (err) {
      console.error('Failed to refresh assessments:', err);
    }
  };

  const addAssessment = async (asmtData: Record<string, any>): Promise<TrainerAssessment> => {
    try {
      const created = await trainerApi.createAssessment(asmtData);
      setAssessments((prev) => [created, ...prev]);
      return created;
    } catch (err) {
      console.error('Failed to create assessment in DB:', err);
      throw err;
    }
  };

  const deleteAssessment = async (id: string) => {
    try {
      await trainerApi.deleteAssessment(id);
      setAssessments((prev) => prev.filter((a) => a.id !== id));
    } catch (err) {
      console.error('Failed to delete assessment in DB:', err);
      throw err;
    }
  };

  const updateAssessment = async (id: string, updates: Record<string, any>): Promise<TrainerAssessment> => {
    try {
      const updated = await trainerApi.updateAssessment(id, updates);
      setAssessments((prev) => prev.map((a) => (a.id === id ? { ...a, ...updated } : a)));
      return updated;
    } catch (err) {
      console.error('Failed to update assessment in DB:', err);
      throw err;
    }
  };

  const updateAssessmentStatus = async (
    id: string,
    status: AssessmentStatusType,
    extra?: { scheduledAt?: string | null; deadline?: string | null },
  ): Promise<TrainerAssessment> => {
    try {
      const updated = await trainerApi.updateAssessmentStatus(id, status, extra);
      setAssessments((prev) => prev.map((a) => (a.id === id ? { ...a, ...updated } : a)));
      return updated;
    } catch (err) {
      console.error('Failed to update assessment status in DB:', err);
      throw err;
    }
  };

  const sendReminder = async (
    traineeIds: string[],
    subject: string,
    message: string,
    channels: { email: boolean; inApp: boolean },
  ) => {
    try {
      const result = await trainerApi.sendReminder(traineeIds, subject, message, channels);
      const notif: TrainerNotification = {
        id: `notif-${Date.now()}`,
        title: `Reminder Sent: ${subject}`,
        description: `Dispatched to ${traineeIds.length} trainees via ${channels.email ? 'Email' : ''}${channels.email && channels.inApp ? ' & ' : ''}${channels.inApp ? 'In-App' : ''}.`,
        type: 'Trainee Activity',
        timestamp: 'Just now',
        read: true,
      };
      setNotifications((prev) => [notif, ...prev]);
      return result;
    } catch (err) {
      console.error('Failed to send reminder in DB:', err);
      throw err;
    }
  };

  const refreshMaterials = async () => {
    try {
      const fetched = await trainerApi.getMaterials();
      setMaterials(fetched);
    } catch (err) {
      console.error('Failed to refresh materials:', err);
    }
  };

  const uploadMaterial = async (formData: FormData): Promise<TrainerMaterial> => {
    try {
      const created = await trainerApi.uploadMaterial(formData);
      setMaterials((prev) => [created, ...prev]);
      return created;
    } catch (err) {
      console.error('Failed to upload material file:', err);
      throw err;
    }
  };

  const addMaterial = async (materialData: Omit<TrainerMaterial, 'id' | 'downloadsCount' | 'status'>) => {
    try {
      const created = await trainerApi.createMaterial(materialData);
      setMaterials((prev) => [created, ...prev]);
    } catch (err) {
      console.error('Failed to add material in DB:', err);
      throw err;
    }
  };

  const deleteMaterial = async (id: string) => {
    try {
      await trainerApi.deleteMaterial(id);
      setMaterials((prev) => prev.filter((m) => m.id !== id));
    } catch (err) {
      console.error('Failed to delete material in DB:', err);
      throw err;
    }
  };

  const replyToFeedback = async (id: string, replyText: string, markAddressed: boolean) => {
    try {
      await trainerApi.replyToFeedback(id, replyText, markAddressed);
      setFeedbackItems((prev) =>
        prev.map((fb) =>
          fb.id === id
            ? {
                ...fb,
                replyText,
                status: markAddressed ? 'Addressed' : fb.status,
              }
            : fb,
        ),
      );
    } catch (err) {
      console.error('Failed to reply to feedback in DB:', err);
      throw err;
    }
  };

  const markNotificationAsRead = async (id: string) => {
    try {
      await trainerApi.markNotificationAsRead(id);
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    } catch (err) {
      console.error('Failed to mark notification read in DB:', err);
    }
  };

  const markAllNotificationsAsRead = async () => {
    try {
      await trainerApi.markAllNotificationsAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch (err) {
      console.error('Failed to mark all notifications read in DB:', err);
    }
  };

  const updateProfile = async (updates: Partial<TrainerProfileData>) => {
    try {
      const updated = await trainerApi.updateProfile(updates);
      setProfile(updated);
    } catch (err) {
      console.error('Failed to update profile in DB:', err);
      throw err;
    }
  };

  const addCompetency = async (name: string, percentage: number) => {
    try {
      const updated = await trainerApi.addCompetency(name, percentage);
      setProfile(updated);
    } catch (err) {
      console.error('Failed to add competency in DB:', err);
      throw err;
    }
  };

  const addCertificate = async (cert: { title: string; issuer: string; year: string }) => {
    setProfile((prev) => ({
      ...prev,
      certificates: [
        ...prev.certificates,
        { id: `c-${Date.now()}`, ...cert, verified: true },
      ],
    }));
  };

  const sendChatMessage = (text: string) => {
    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      sender: 'user',
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setChatMessages((prev) => [...prev, userMsg]);

    setTimeout(() => {
      let reply = 'I have noted your request. Would you like me to compile a comprehensive report or notify the concerned trainees?';
      let actions: { label: string; actionKey: string }[] | undefined = undefined;

      const lower = text.toLowerCase();
      if (lower.includes('low') || lower.includes('behind') || lower.includes('attention')) {
        const atRiskTrainees = trainees.filter((t) => t.status === 'At-Risk');
        if (atRiskTrainees.length > 0) {
          reply = `Found ${atRiskTrainees.length} trainee(s) currently needing attention:\n\n` +
            atRiskTrainees.slice(0, 3).map((t, idx) => `${idx + 1}. ${t.name} (${t.progress}% progress - ${t.division})`).join('\n') +
            '\n\nRecommendation: Send them refresher material and reminders.';
          actions = [
            { label: 'Send reminder to trainees', actionKey: 'REMIND_ALL_3' },
          ];
        } else {
          reply = 'All currently enrolled trainees are progressing normally with passing scores and on-track completion rates.';
        }
      } else if (lower.includes('feedback') || lower.includes('sentiment') || lower.includes('rating')) {
        const avgRating = courses.length > 0
          ? (courses.reduce((sum, c) => sum + (c.rating || 4.5), 0) / courses.length).toFixed(1)
          : '4.8';
        reply = `Recent Feedback Summary across all active courses:\n\n• Average Course Rating: ${avgRating} / 5.0\n• Total Enrolled: ${dashboardMetrics?.totalEnrolled || trainees.length} trainees\n• Trainees actively submitting feedback: ${feedbackItems.length}`;
      } else if (lower.includes('course') || lower.includes('active')) {
        reply = `You have ${courses.length} active course(s) registered in the Capacity Connect database.`;
      }

      const botMsg: ChatMessage = {
        id: `msg-${Date.now() + 1}`,
        sender: 'assistant',
        text: reply,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        actions,
      };

      setChatMessages((prev) => [...prev, botMsg]);
    }, 400);
  };

  useEffect(() => {
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const unsub = subscribeToRealtimeEvents((ev) => {
      if (
        ev.type?.startsWith('course.') ||
        ev.type?.startsWith('enrollment.') ||
        ev.type?.startsWith('progress.') ||
        ev.type?.startsWith('announcement.') ||
        ev.type?.startsWith('material.') ||
        ev.type?.startsWith('assessment.') ||
        ev.type?.startsWith('feedback.') ||
        ev.type?.startsWith('competency.') ||
        ev.type?.startsWith('trainer.') ||
        ev.type?.startsWith('learning-activity.') ||
        ev.type?.startsWith('mentorRequest.') ||
        ev.type?.startsWith('profile.')
      ) {
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          void refreshAllData();
        }, 200);
      }
    });
    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      unsub();
    };
  }, [refreshAllData]);

  return (
    <TrainerDataContext.Provider
      value={{
        monthlyTrends: monthlyTrends.length > 0 ? monthlyTrends : unified.trainerMonthlyTrends,
        dashboardMetrics,
        courses,
        selectedCourseId,
        setSelectedCourseId,
        addCourse,
        updateCourse,
        addModuleToCourse,
        assessments,
        selectedAssessmentId,
        setSelectedAssessmentId,
        addAssessment,
        deleteAssessment,
        updateAssessment,
        updateAssessmentStatus,
        refreshAssessments,
        trainees,
        selectedTraineeId,
        setSelectedTraineeId,
        sendReminder,
        materials,
        addMaterial,
      uploadMaterial,
      refreshMaterials,
        deleteMaterial,
        feedbackItems,
        replyToFeedback,
        notifications,
        markNotificationAsRead,
        markAllNotificationsAsRead,
        profile,
        updateProfile,
        addCompetency,
        addCertificate,
        isChatbotOpen,
        setIsChatbotOpen,
        chatMessages,
        sendChatMessage,
        isLoading,
        coursesError,
        refreshAllData,
      }}
    >
      {children}
    </TrainerDataContext.Provider>
  );
};

export const useTrainerData = () => {
  const context = useContext(TrainerDataContext);
  if (!context) {
    return {
      announcements: [],
      courses: [],
      trainees: [],
      assessments: [],
      notifications: [],
    } as unknown as TrainerDataContextType;
  }
  return context;
};
