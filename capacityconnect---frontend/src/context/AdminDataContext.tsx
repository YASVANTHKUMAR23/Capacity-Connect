import { subscribeToRealtimeEvents } from '../services/realtimeClient';
import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { adminApi, DashboardMetricsResponse } from '../services/adminApi';
import { getAccessToken } from '../services/authApi';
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
import { MonthData, DivisionItem, CompetencyGaugeItem, SubjectScoreItem } from './UnifiedDataContext';

interface AdminDataContextType {
  announcements: AnnouncementItem[];
  addAnnouncement: (item: Omit<AnnouncementItem, 'id'>) => Promise<void>;
  updateAnnouncement: (id: string, updates: Partial<AnnouncementItem>) => Promise<void>;
  deleteAnnouncement: (id: string) => Promise<void>;
  selectedAnnouncementId: string;
  setSelectedAnnouncementId: (id: string) => void;
  pinnedAnnouncement: AnnouncementItem | undefined;

  pendingApprovals: PendingApprovalItem[];
  approveUser: (id: string) => Promise<{ emailSent: boolean; message?: string }>;
  retryApprovalEmail: (id: string) => Promise<{ emailSent: boolean; message?: string }>;
  rejectUser: (id: string, reason?: string) => Promise<void>;
  rejectedRecords: RejectedUserRecord[];

  userDirectory: UserDirectoryItem[];
  updateUserRole: (id: string, role: 'Trainer' | 'Trainee' | 'Admin') => Promise<void>;

  trainers: TrainerItem[];
  updateTrainer: (id: string, updates: Partial<TrainerItem>) => Promise<void>;
  deleteTrainer: (id: string) => Promise<void>;
  trainees: TraineeItem[];
  updateTrainee: (id: string, updates: Partial<TraineeItem>) => Promise<void>;
  deleteTrainee: (id: string) => Promise<void>;
  courses: CourseItem[];
  createCourse: (data: Partial<CourseItem>) => Promise<void>;
  updateCourse: (id: string, updates: Partial<CourseItem>) => Promise<void>;
  deleteCourse: (id: string) => Promise<void>;

  // Real Application Data for Graphs
  monthlyEnrollments: MonthData[];
  divisions: DivisionItem[];
  addDivision: (division: Omit<DivisionItem, 'id'>) => Promise<void>;
  competencyGauge: CompetencyGaugeItem[];
  createCompetency: (data: Partial<CompetencyGaugeItem>) => Promise<void>;
  updateCompetency: (id: string, updates: Partial<CompetencyGaugeItem>) => Promise<void>;
  deleteCompetency: (id: string) => Promise<void>;
  subjectScores: SubjectScoreItem[];
  dashboardMetrics: DashboardMetricsResponse | null;

  settings: PortalSettings;
  updateSettings: (updates: Partial<PortalSettings>) => Promise<void>;

  isChatbotOpen: boolean;
  setIsChatbotOpen: (open: boolean) => void;

  refreshAllData: () => Promise<void>;
  isLoading: boolean;
}

const defaultSettings: PortalSettings = {
  portalName: 'Capacity Connect - India Meteorological Department',
  defaultLanguage: 'English',
  timeZone: 'Asia/Kolkata',
  supportEmail: 'support.capacity@imd.gov.in',
  requireAdminApproval: true,
  restrictOrgEmails: true,
  detectTabSwitching: true,
  allowRetakes: true,
  sendDeadlineReminders: true,
};

const AdminDataContext = createContext<AdminDataContextType | undefined>(undefined);

export const AdminDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [selectedAnnouncementId, setSelectedAnnouncementId] = useState<string>('');
  const [pendingApprovals, setPendingApprovals] = useState<PendingApprovalItem[]>([]);
  const [rejectedRecords, setRejectedRecords] = useState<RejectedUserRecord[]>([]);
  const [userDirectory, setUserDirectory] = useState<UserDirectoryItem[]>([]);
  const [trainers, setTrainers] = useState<TrainerItem[]>([]);
  const [trainees, setTrainees] = useState<TraineeItem[]>([]);
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [competencyGauge, setCompetencyGauge] = useState<CompetencyGaugeItem[]>([]);
  const [divisions, setDivisions] = useState<DivisionItem[]>([]);
  const [monthlyEnrollments, setMonthlyEnrollments] = useState<MonthData[]>([]);
  const [dashboardMetrics, setDashboardMetrics] = useState<DashboardMetricsResponse | null>(null);
  const [settings, setSettings] = useState<PortalSettings>(defaultSettings);
  const [isChatbotOpen, setIsChatbotOpen] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const isFetchingRef = useRef(false);
  // Session-scoped flag ensuring initial refresh runs strictly once per app opening or login session
  const hasCompletedInitialSyncRef = useRef(false);
  const activeRefreshPromiseRef = useRef<Promise<void> | null>(null);

  // Subject scores dynamically derived from real competencies
  const subjectScores: SubjectScoreItem[] = competencyGauge.map((c) => ({
    subject: c.subject,
    score: c.level || 0,
  }));

  const pinnedAnnouncement = announcements.find((a) => a.isPinned) || announcements[0];

  // Primary data synchronization function with backend Prisma database
  const refreshAllData = useCallback(async () => {
    // If a refresh is already in-flight, return the existing active promise (deduplication)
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
          adminApi.getAnnouncements(),
          adminApi.getPendingApprovals(),
          adminApi.getRejectedUsers(),
          adminApi.getUserDirectory(),
          adminApi.getTrainers(),
          adminApi.getTrainees(),
          adminApi.getCourses(),
          adminApi.getCompetencies(),
          adminApi.getSettings(),
          adminApi.getDashboardMetrics(),
        ]);

        const [
          annList,
          pendingList,
          rejectedList,
          dirList,
          trainersList,
          traineesList,
          coursesList,
          compList,
          settingsData,
          metricsData,
        ] = results;

        const endpointNames = [
          'announcements',
          'pendingApprovals',
          'rejectedUsers',
          'userDirectory',
          'trainers',
          'trainees',
          'courses',
          'competencies',
          'settings',
          'dashboardMetrics',
        ];

        results.forEach((res, i) => {
          if (res.status === 'rejected') {
            console.error(`[AdminDataContext] Error syncing ${endpointNames[i]}:`, res.reason);
          }
        });

        if (annList.status === 'fulfilled' && annList.value) {
          setAnnouncements(annList.value);
          setSelectedAnnouncementId((prev) => {
            if (prev) return prev;
            const pinned = annList.value.find((a) => a.isPinned);
            return pinned ? pinned.id : annList.value[0]?.id || '';
          });
        }

        if (pendingList.status === 'fulfilled' && pendingList.value) {
          setPendingApprovals(pendingList.value);
        }

        if (rejectedList.status === 'fulfilled' && rejectedList.value) {
          setRejectedRecords(rejectedList.value);
        }

        if (dirList.status === 'fulfilled' && dirList.value) {
          setUserDirectory(dirList.value);
        }

        if (trainersList.status === 'fulfilled' && trainersList.value) {
          setTrainers(trainersList.value);
        }

        if (traineesList.status === 'fulfilled' && traineesList.value) {
          setTrainees(traineesList.value);
        }

        if (coursesList.status === 'fulfilled' && coursesList.value) {
          setCourses(coursesList.value);
        }

        if (compList.status === 'fulfilled' && compList.value) {
          setCompetencyGauge(compList.value);
        }

        if (settingsData.status === 'fulfilled' && settingsData.value) {
          setSettings(settingsData.value);
        }

        if (metricsData.status === 'fulfilled' && metricsData.value) {
          const m = metricsData.value as DashboardMetricsResponse;
          setDashboardMetrics(m);
          if (m.divisionStats) setDivisions(m.divisionStats);
          if (m.monthlyEnrollments) setMonthlyEnrollments(m.monthlyEnrollments);
        }

        // Mark initial synchronization complete once all requests have settled and state is updated
        hasCompletedInitialSyncRef.current = true;
      } catch (err) {
        console.error('[AdminDataContext] Failed to refresh admin portal data from DB:', err);
      } finally {
        setIsLoading(false);
        isFetchingRef.current = false;
        activeRefreshPromiseRef.current = null;
      }
    })();

    activeRefreshPromiseRef.current = refreshPromise;
    return refreshPromise;
  }, []);

  // Controlled Initial Lifecycle: runs ONCE when application opens with restored session
  useEffect(() => {
    // If not authenticated or already completed for this app opening, do not execute
    if (hasCompletedInitialSyncRef.current) {
      setIsLoading(false);
      return;
    }

    const token = getAccessToken();
    if (token) {
      void refreshAllData();
    } else {
      setIsLoading(false);
    }
  }, [refreshAllData]);

  // Auth Lifecycle Listeners:
  // - On successful login: trigger immediate fresh initial sync and show skeleton until settled
  // - On logout / session expiry: reset initial sync ref so the next login session runs a fresh sync
  useEffect(() => {
    const handleLogin = () => {
      hasCompletedInitialSyncRef.current = false;
      setIsLoading(true);
      void refreshAllData();
    };

    const handleLogoutOrExpired = () => {
      hasCompletedInitialSyncRef.current = false;
      setIsLoading(false);
      isFetchingRef.current = false;
      activeRefreshPromiseRef.current = null;
    };

    window.addEventListener('cc_auth_login', handleLogin);
    window.addEventListener('cc_auth_logout', handleLogoutOrExpired);
    window.addEventListener('cc_session_expired', handleLogoutOrExpired);

  return () => {
      window.removeEventListener('cc_auth_login', handleLogin);
      window.removeEventListener('cc_auth_logout', handleLogoutOrExpired);
      window.removeEventListener('cc_session_expired', handleLogoutOrExpired);
    };
  }, [refreshAllData]);

  // 1. Announcements CRUD with immediate database persistence and localized state updates
  const addAnnouncement = async (item: Omit<AnnouncementItem, 'id'>) => {
    try {
      const created = await adminApi.createAnnouncement(item);
      setAnnouncements((prev) => [created, ...prev]);
      setSelectedAnnouncementId(created.id);
    } catch (err) {
      console.error('Failed to create announcement:', err);
      throw err;
    }
  };

  const updateAnnouncement = async (id: string, updates: Partial<AnnouncementItem>) => {
    try {
      const updated = await adminApi.updateAnnouncement(id, updates);
      setAnnouncements((prev) => prev.map((a) => (a.id === id ? { ...a, ...updated } : a)));
    } catch (err) {
      console.error('Failed to update announcement:', err);
      throw err;
    }
  };

  const deleteAnnouncement = async (id: string) => {
    try {
      await adminApi.deleteAnnouncement(id);
      setAnnouncements((prev) => prev.filter((a) => a.id !== id));
      setSelectedAnnouncementId((prev) => (prev === id ? '' : prev));
    } catch (err) {
      console.error('Failed to delete announcement:', err);
      throw err;
    }
  };

  // 2. User Governance CRUD with immediate database persistence and localized state updates
  const approveUser = async (id: string) => {
    try {
      const approved = pendingApprovals.find((p) => p.id === id);
      const res = await adminApi.approveUser(id);
      setPendingApprovals((prev) => prev.filter((p) => p.id !== id));
      if (approved) {
        setUserDirectory((prev) => [
          {
            id: approved.id,
            name: approved.name,
            email: approved.email,
            role: approved.roleRequested,
            status: 'Active',
            approvalEmailStatus: res.emailSent ? 'SENT' : 'FAILED',
            approvalEmailError: res.emailSent ? null : res.message || 'Email delivery failed',
            joined: 'Just now',
            division: approved.division,
          },
          ...prev,
        ]);
      }
    } catch (err) {
      console.error('Failed to approve user:', err);
      throw err;
    }
  };

  const retryApprovalEmail = async (id: string) => {
    try {
      const res = await adminApi.retryApprovalEmail(id);
      setUserDirectory((prev) =>
        prev.map((u) =>
          u.id === id
            ? {
                ...u,
                approvalEmailStatus: res.emailSent ? 'SENT' : 'FAILED',
                approvalEmailError: res.emailSent ? null : res.message || 'Email delivery failed',
              }
            : u,
        ),
      );
      return { emailSent: Boolean(res?.emailSent), message: res?.message };
    } catch (err) {
      console.error('Failed to retry approval email:', err);
      throw err;
    }
  };

  const rejectUser = async (id: string, reason?: string) => {
    try {
      const rejected = pendingApprovals.find((p) => p.id === id);
      await adminApi.rejectUser(id, reason);
      setPendingApprovals((prev) => prev.filter((p) => p.id !== id));
      if (rejected) {
        setRejectedRecords((prev) => [
          {
            id: `rej-${Date.now()}`,
            name: rejected.name,
            email: rejected.email,
            roleRequested: rejected.roleRequested,
            division: rejected.division,
            reason: reason || 'Not specified',
            rejectedAt: new Date().toISOString(),
          },
          ...prev,
        ]);
      }
    } catch (err) {
      console.error('Failed to reject user:', err);
      throw err;
    }
  };

  const updateUserRole = async (id: string, newRole: 'Trainer' | 'Trainee' | 'Admin') => {
    try {
      await adminApi.updateUserRole(id, newRole);
      setUserDirectory((prev) =>
        prev.map((u) => (u.id === id ? { ...u, role: newRole } : u))
      );
    } catch (err) {
      console.error('Failed to update user role:', err);
      throw err;
    }
  };

  // 3. Courses CRUD
  const deleteTrainee = async (id: string) => {
    try {
      await adminApi.deleteTrainee(id);
      setTrainees((prev) => prev.map((t) => (t.id === id ? { ...t, status: 'Inactive' } : t)));
    } catch (err) {
      console.error('Failed to delete trainee:', err);
      throw err;
    }
  };

  const createCourse = async (data: Partial<CourseItem>) => {
    try {
      const created = await adminApi.createCourse(data);
      setCourses((prev) => [created, ...prev]);
    } catch (err) {
      console.error('Failed to create course:', err);
      throw err;
    }
  };

  const updateCourse = async (id: string, updates: Partial<CourseItem>) => {
    try {
      const updated = await adminApi.updateCourse(id, updates);
      setCourses((prev) => prev.map((c) => (c.id === id ? { ...c, ...updated } : c)));
    } catch (err) {
      console.error('Failed to update course:', err);
      throw err;
    }
  };

  const deleteCourse = async (id: string) => {
    try {
      await adminApi.deleteCourse(id);
      setCourses((prev) => prev.filter((c) => c.id !== id));
    } catch (err) {
      console.error('Failed to delete course:', err);
      throw err;
    }
  };

  const updateTrainer = async (id: string, updates: Partial<TrainerItem>) => {
    try {
      const updated = await adminApi.updateTrainer(id, updates);
      setTrainers((prev) => prev.map((t) => (t.id === id ? { ...t, ...updated } : t)));
    } catch (err) {
      console.error('Failed to update trainer:', err);
      throw err;
    }
  };

  const deleteTrainer = async (id: string) => {
    try {
      await adminApi.deleteTrainer(id);
      setTrainers((prev) => prev.map((t) => (t.id === id ? { ...t, status: 'Inactive' } : t)));
    } catch (err) {
      console.error('Failed to delete trainer:', err);
      throw err;
    }
  };

  const updateTrainee = async (id: string, updates: Partial<TraineeItem>) => {
    try {
      const updated = await adminApi.updateTrainee(id, updates);
      setTrainees((prev) => prev.map((t) => (t.id === id ? { ...t, ...updated } : t)));
    } catch (err) {
      console.error('Failed to update trainee:', err);
      throw err;
    }
  };

  const addDivision = async (division: Omit<DivisionItem, 'id'>) => {
    try {
      const created = await adminApi.createDivision(division);
      setDivisions((prev) => [...prev, created]);
    } catch (err) {
      console.error('Failed to create division:', err);
      throw err;
    }
  };

  const createCompetency = async (data: Partial<CompetencyGaugeItem>) => {
    try {
      const created = await adminApi.createCompetency(data);
      setCompetencyGauge((prev) => [...prev, created]);
    } catch (err) {
      console.error('Failed to create competency:', err);
      throw err;
    }
  };

  const updateCompetency = async (id: string, updates: Partial<CompetencyGaugeItem>) => {
    try {
      const updated = await adminApi.updateCompetency(id, updates);
      setCompetencyGauge((prev) => prev.map((c) => (c.id === id ? { ...c, ...updated } : c)));
    } catch (err) {
      console.error('Failed to update competency:', err);
      throw err;
    }
  };

  const deleteCompetency = async (id: string) => {
    try {
      await adminApi.deleteCompetency(id);
      setCompetencyGauge((prev) => prev.filter((c) => c.id !== id));
    } catch (err) {
      console.error('Failed to delete competency:', err);
      throw err;
    }
  };

  // 4. Portal Settings CRUD
  const updateSettings = async (updates: Partial<PortalSettings>) => {
    try {
      const saved = await adminApi.updateSettings(updates);
      setSettings(saved);
    } catch (err) {
      console.error('Failed to save settings:', err);
      throw err;
    }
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
        ev.type?.startsWith('certificate.') ||
        ev.type?.startsWith('feedback.') ||
        ev.type?.startsWith('competency.') ||
        ev.type?.startsWith('trainer.') ||
        ev.type?.startsWith('learning-activity.') ||
        ev.type?.startsWith('user.') ||
        ev.type?.startsWith('profile.') ||
        ev.type?.startsWith('digilocker.')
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
    <AdminDataContext.Provider
      value={{
        announcements,
        addAnnouncement,
        updateAnnouncement,
        deleteAnnouncement,
        selectedAnnouncementId,
        setSelectedAnnouncementId,
        pinnedAnnouncement,

        pendingApprovals,
        approveUser,
        retryApprovalEmail,
        rejectUser,
        rejectedRecords,

        userDirectory,
        updateUserRole,

        trainers,
        updateTrainer,
        deleteTrainer,
        trainees,
        updateTrainee,
        deleteTrainee,
        courses,
        createCourse,
        updateCourse,
        deleteCourse,

        // Real Application Data for Graphs
        monthlyEnrollments,
        divisions,
        addDivision,
        competencyGauge,
        createCompetency,
        updateCompetency,
        deleteCompetency,
        subjectScores,
        dashboardMetrics,

        settings,
        updateSettings,

        isChatbotOpen,
        setIsChatbotOpen,

        refreshAllData,
        isLoading,
      }}
    >
      {children}
    </AdminDataContext.Provider>
  );
};

export const useAdminData = () => {
  const context = useContext(AdminDataContext);
  if (!context) {
    return { announcements: [] } as unknown as AdminDataContextType;
  }
  return context;
};
