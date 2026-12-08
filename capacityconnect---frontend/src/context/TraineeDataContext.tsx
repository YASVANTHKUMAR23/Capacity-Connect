import { subscribeToRealtimeEvents } from '../services/realtimeClient';
import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import {
  TraineeCourseItem,
  TraineeAssessmentItem,
  TraineeSubjectCompetency,
  TraineeMentorItem,
  TraineeSessionRequest,
  TraineeEarnedCertificate,
  TraineeUploadedEvidence,
  TraineeNotificationItem,
  TraineeProfileData,
} from '../types';
import { TraineeMonthlyProgressItem, TraineeWeeklyEngagementItem } from './UnifiedDataContext';
import { traineeApi } from '../services/traineeApi';
import type { OnboardingDiagnostic } from '../services/traineeApi';
import { getAccessToken } from '../services/authApi';

export interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  time: string;
  quickAction?: { label: string; action: string };
  links?: { title: string; date?: string; score?: string }[];
}

interface TraineeDataContextType {
  profile: TraineeProfileData;
  updateProfile: (updated: Partial<TraineeProfileData>) => Promise<void>;
  courses: TraineeCourseItem[];
  enrollCourse: (courseId: string) => Promise<void>;
  assessments: TraineeAssessmentItem[];
  selectedResultAssessmentId: string | null;
  setSelectedResultAssessmentId: (id: string | null) => void;
  refreshTraineeData: () => Promise<void>;
  submitAssessment: (assessmentId: string, score: number, timeTaken: number) => void;
  competencies: TraineeSubjectCompetency[];
  onboardingResults: OnboardingDiagnostic['results'];
  mentors: TraineeMentorItem[];
  sessionRequests: TraineeSessionRequest[];
  requestMentorSession: (mentorId: string, topic: string, notes?: string) => Promise<void>;
  earnedCertificates: TraineeEarnedCertificate[];
  uploadedEvidence: TraineeUploadedEvidence[];
  addEvidence: (file: File, provider: string, year: string) => Promise<void>;
  notifications: TraineeNotificationItem[];
  markNotificationAsRead: (id: string) => Promise<void>;
  markAllNotificationsAsRead: () => Promise<void>;
  activeLanguage: 'English' | 'Hindi';
  setActiveLanguage: (lang: 'English' | 'Hindi') => void;
  isChatbotOpen: boolean;
  setIsChatbotOpen: (open: boolean) => void;
  chatMessages: ChatMessage[];
  sendChatMessage: (text: string) => void;
  // Feedback
  submitCourseFeedback: (courseId: string, rating: number, metrics: Record<string, number>, comment: string) => Promise<void>;
  // Course Player selection & Saved courses
  selectedCourseId: string;
  setSelectedCourseId: (courseId: string) => void;
  savedCourseIds: string[];
  toggleSaveCourse: (courseId: string) => Promise<boolean>;
  isCourseSaved: (courseId: string) => boolean;
  refreshSavedCourses: () => Promise<void>;
  coursesError: string | null;
  domainErrors: {
    courses?: string | null;
    assessments?: string | null;
    profile?: string | null;
    certificates?: string | null;
    notifications?: string | null;
  };
  isLoading: boolean;

  // Real Application Data for Graphs
  monthlyProgress: TraineeMonthlyProgressItem[];
  weeklyEngagement: TraineeWeeklyEngagementItem[];
  recordStudyHour: (day: string, hours: number, topic: string) => Promise<void>;
}

const TraineeDataContext = createContext<TraineeDataContextType | undefined>(undefined);

export const TraineeDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeLanguage, setActiveLanguage] = useState<'English' | 'Hindi'>('English');
  const [isChatbotOpen, setIsChatbotOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [coursesError, setCoursesError] = useState<string | null>(null);
  const [domainErrors, setDomainErrors] = useState<{
    courses?: string | null;
    assessments?: string | null;
    profile?: string | null;
    certificates?: string | null;
    notifications?: string | null;
  }>({});
  const refreshSeqRef = useRef(0);

  const [selectedResultAssessmentId, setSelectedResultAssessmentId] = useState<string | null>(null);

  const refreshTraineeData = useCallback(async () => {
    const token = getAccessToken();
    if (!token) {
      setIsLoading(false);
      return;
    }

    const seq = ++refreshSeqRef.current;

    try {
      const [coursesRes, savedCoursesRes, assessmentsRes, profileRes, certificatesRes, notificationsRes, competenciesRes, mentorsRes, mentorRequestsRes, studyRes, onboardingRes] = await Promise.allSettled([
        traineeApi.getCourses(),
        traineeApi.getSavedCourses(),
        traineeApi.getAssessments(),
        traineeApi.getProfile(),
        traineeApi.getCertificates(),
        traineeApi.getNotifications(),
        traineeApi.getCompetencies(),
        traineeApi.getMentors(),
        traineeApi.getMentorRequests(),
        traineeApi.getStudyActivity(),
        traineeApi.getOnboardingState(),
      ]);

      if (seq !== refreshSeqRef.current) return;

      const nextErrors: {
        courses?: string | null;
        assessments?: string | null;
        profile?: string | null;
        certificates?: string | null;
        notifications?: string | null;
      } = {};

      const extractErr = (reason: unknown, fallback: string) =>
        reason instanceof Error ? reason.message : fallback;

      if (coursesRes.status === 'fulfilled' && Array.isArray(coursesRes.value)) {
        setCoursesError(null);
        nextErrors.courses = null;
        setCourses(coursesRes.value);
      } else if (coursesRes.status === 'rejected') {
        const msg = extractErr(coursesRes.reason, 'Failed to load courses from the server.');
        setCoursesError(msg);
        nextErrors.courses = msg;
      }
      if (savedCoursesRes.status === 'fulfilled' && Array.isArray(savedCoursesRes.value)) {
        setSavedCourseIds(savedCoursesRes.value);
      }
      if (assessmentsRes.status === 'fulfilled' && Array.isArray(assessmentsRes.value)) {
        nextErrors.assessments = null;
        setAssessments(assessmentsRes.value);
        if (assessmentsRes.value.length > 0) {
          const completed = assessmentsRes.value.find((a) => a.attemptsUsed > 0);
          if (completed) {
            setSelectedResultAssessmentId((prev) => prev || completed.id);
          }
        }
      } else if (assessmentsRes.status === 'rejected') {
        nextErrors.assessments = extractErr(assessmentsRes.reason, 'Failed to load assessments.');
      }
      if (profileRes.status === 'fulfilled' && profileRes.value) {
        nextErrors.profile = null;
        setProfile(profileRes.value);
        setUploadedEvidence(profileRes.value.evidences || []);
      } else if (profileRes.status === 'rejected') {
        nextErrors.profile = extractErr(profileRes.reason, 'Failed to load profile details.');
      }
      if (certificatesRes.status === 'fulfilled') {
        nextErrors.certificates = null;
        setEarnedCertificates(certificatesRes.value);
      } else if (certificatesRes.status === 'rejected') {
        nextErrors.certificates = extractErr(certificatesRes.reason, 'Failed to load certificates.');
      }
      if (notificationsRes.status === 'fulfilled') {
        nextErrors.notifications = null;
        setNotifications(notificationsRes.value);
      } else if (notificationsRes.status === 'rejected') {
        nextErrors.notifications = extractErr(notificationsRes.reason, 'Failed to load notifications.');
      }
      setDomainErrors(nextErrors);
      if (competenciesRes.status === 'fulfilled') setCompetencies(competenciesRes.value);
      if (mentorsRes.status === 'fulfilled') setMentors(mentorsRes.value);
      if (mentorRequestsRes.status === 'fulfilled') setSessionRequests(mentorRequestsRes.value);
      if (studyRes.status === 'fulfilled') {
        setMonthlyProgress(studyRes.value.monthlyProgress || []);
        setWeeklyEngagement(studyRes.value.weeklyEngagement || []);
      }
      if (onboardingRes.status === 'fulfilled') setOnboardingResults(onboardingRes.value.results || null);
    } catch (err) {
      console.error('[TraineeDataContext] Failed to synchronize data:', err);
    } finally {
      if (seq === refreshSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    refreshTraineeData();

    const handleLogin = () => {
      setIsLoading(true);
      void refreshTraineeData();
    };
    const handleLogout = () => {
      setCourses([]);
      setSavedCourseIds([]);
      setAssessments([]);
      setProfile({ name: '', email: '', location: '', role: 'Trainee', employeeId: '', qualifications: [], workExperience: [], interests: [], skills: [] });
      setEarnedCertificates([]);
      setUploadedEvidence([]);
      setNotifications([]);
      setCompetencies([]);
      setOnboardingResults(null);
      setMentors([]);
      setSessionRequests([]);
      setMonthlyProgress([]);
      setWeeklyEngagement([]);
      setSelectedResultAssessmentId(null);
      setIsLoading(false);
    };

    window.addEventListener('cc_auth_login', handleLogin);
    window.addEventListener('cc_auth_logout', handleLogout);
    window.addEventListener('cc_session_expired', handleLogout);

  return () => {
      window.removeEventListener('cc_auth_login', handleLogin);
      window.removeEventListener('cc_auth_logout', handleLogout);
      window.removeEventListener('cc_session_expired', handleLogout);
    };
  }, [refreshTraineeData]);

  const [profile, setProfile] = useState<TraineeProfileData>({
    name: '', email: '', location: '', role: 'Trainee', employeeId: '',
    qualifications: [], workExperience: [], interests: [], skills: [],
  });

  const updateProfile = async (updated: Partial<TraineeProfileData>) => {
    const saved = await traineeApi.updateProfile(updated as Record<string, unknown>);
    setProfile(saved);
  };

  const [courses, setCourses] = useState<TraineeCourseItem[]>([]);

  const enrollCourse = async (courseId: string) => {
    if (!getAccessToken()) throw new Error('Sign in to enroll in a course.');
    await traineeApi.enrollCourse(courseId);
    const [freshCourses, freshAssessments] = await Promise.all([
      traineeApi.getCourses(),
      traineeApi.getAssessments(),
    ]);
    setCourses(freshCourses);
    setCoursesError(null);
    setAssessments(freshAssessments);
  };

  const [assessments, setAssessments] = useState<TraineeAssessmentItem[]>([]);

  const submitAssessment = (_assessmentId: string, _score: number, _timeTaken: number) => {
    void refreshTraineeData();
  };

  const [competencies, setCompetencies] = useState<TraineeSubjectCompetency[]>([]);
  const [onboardingResults, setOnboardingResults] = useState<OnboardingDiagnostic['results']>(null);

  const [mentors, setMentors] = useState<TraineeMentorItem[]>([]);

  const [sessionRequests, setSessionRequests] = useState<TraineeSessionRequest[]>([]);

  const requestMentorSession = async (mentorId: string, topic: string, notes?: string) => {
    await traineeApi.requestMentorSession(mentorId, topic, notes);
    const requests = await traineeApi.getMentorRequests();
    setSessionRequests(requests);
  };

  const [earnedCertificates, setEarnedCertificates] = useState<TraineeEarnedCertificate[]>([]);

  const [uploadedEvidence, setUploadedEvidence] = useState<TraineeUploadedEvidence[]>([]);

  const addEvidence = async (file: File, provider: string, year: string) => {
    const saved = await traineeApi.addEvidence({ file, provider, year });
    setUploadedEvidence((prev) => [saved, ...prev]);
  };

  const [notifications, setNotifications] = useState<TraineeNotificationItem[]>([]);

  const markNotificationAsRead = async (id: string) => {
    await traineeApi.markNotificationRead(id);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  };

  const markAllNotificationsAsRead = async () => {
    await traineeApi.markAllNotificationsRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  const [monthlyProgress, setMonthlyProgress] = useState<TraineeMonthlyProgressItem[]>([]);
  const [weeklyEngagement, setWeeklyEngagement] = useState<TraineeWeeklyEngagementItem[]>([]);

  const sendChatMessage = (text: string) => {
    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const userMsg: ChatMessage = {
      id: `usr-${Date.now()}`,
      sender: 'user',
      text,
      time: now,
    };
    const lower = text.toLowerCase();
    const dueAssessments = assessments.filter((assessment) => assessment.status === 'Live' || assessment.status === 'Upcoming');
    const weakest = [...competencies].sort((a, b) => a.currentScore - b.currentScore)[0];
    let reply = 'I can summarize courses, assessments, competencies, mentor requests, and certificates currently in your portal.';
    if (lower.includes('due') || lower.includes('deadline')) {
      reply = dueAssessments.length
        ? `You have ${dueAssessments.length} open assessment${dueAssessments.length === 1 ? '' : 's'}: ${dueAssessments.map((assessment) => assessment.title).join(', ')}.`
        : 'There are no open assessments in your portal right now.';
    } else if (lower.includes('skill') || lower.includes('gap') || lower.includes('competency')) {
      reply = weakest
        ? `Your lowest recorded competency is ${weakest.subject} at ${Math.round(weakest.currentScore)}%.`
        : 'No competency scores have been recorded yet.';
    } else if (lower.includes('course') || lower.includes('progress')) {
      const enrolled = courses.filter((course) => course.enrolled);
      reply = enrolled.length
        ? `You are enrolled in ${enrolled.length} course${enrolled.length === 1 ? '' : 's'}: ${enrolled.map((course) => `${course.title} (${course.progress || 0}%)`).join(', ')}.`
        : 'You are not enrolled in any courses yet.';
    } else if (lower.includes('mentor') || lower.includes('session')) {
      reply = `You have ${sessionRequests.length} mentor session request${sessionRequests.length === 1 ? '' : 's'} recorded.`;
    } else if (lower.includes('certificate')) {
      reply = `Your portal has ${earnedCertificates.length} certificate${earnedCertificates.length === 1 ? '' : 's'} and ${uploadedEvidence.length} evidence file${uploadedEvidence.length === 1 ? '' : 's'}.`;
    }
    const botMsg: ChatMessage = { id: `bot-${Date.now()}`, sender: 'assistant', text: reply, time: now };
    setChatMessages((prev) => [...prev, userMsg, botMsg]);
  };

  // Course Player selection & Saved Courses
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [savedCourseIds, setSavedCourseIds] = useState<string[]>([]);

  const refreshSavedCourses = async () => {
    if (!getAccessToken()) return;
    const ids = await traineeApi.getSavedCourses();
    setSavedCourseIds(ids);
  };

  const toggleSaveCourse = async (courseId: string): Promise<boolean> => {
    if (!getAccessToken()) throw new Error('Sign in to save courses.');
    const currentlySaved = savedCourseIds.includes(courseId);
    const res = currentlySaved
      ? await traineeApi.unsaveCourse(courseId)
      : await traineeApi.saveCourse(courseId);
    setSavedCourseIds((prev) =>
      res.saved ? (prev.includes(courseId) ? prev : [...prev, courseId]) : prev.filter((id) => id !== courseId),
    );
    return res.saved;
  };

  const isCourseSaved = (courseId: string) => savedCourseIds.includes(courseId);

  const submitCourseFeedback = async (
    courseId: string,
    rating: number,
    metrics: Record<string, number>,
    comment: string
  ) => {
    await traineeApi.submitCourseFeedback(courseId, rating, metrics, comment);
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
        ev.type?.startsWith('notification.') ||
        ev.type?.startsWith('assessment.') ||
        ev.type?.startsWith('certificate.') ||
        ev.type?.startsWith('evidence.') ||
        ev.type?.startsWith('competency.') ||
        ev.type?.startsWith('trainer.') ||
        ev.type?.startsWith('learning-activity.') ||
        ev.type?.startsWith('mentorRequest.') ||
        ev.type?.startsWith('profile.') ||
        ev.type?.startsWith('digilocker.')
      ) {
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          void refreshTraineeData();
        }, 200);
      }
    });
    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      unsub();
    };
  }, [refreshTraineeData]);

  return (
    <TraineeDataContext.Provider
      value={{
        profile,
        updateProfile,
        courses,
        enrollCourse,
        assessments,
        selectedResultAssessmentId,
        setSelectedResultAssessmentId,
        refreshTraineeData,
        submitAssessment,
        competencies,
        onboardingResults,
        mentors,
        sessionRequests,
        requestMentorSession,
        earnedCertificates,
        uploadedEvidence,
        addEvidence,
        notifications,
        markNotificationAsRead,
        markAllNotificationsAsRead,
        activeLanguage,
        setActiveLanguage,
        isChatbotOpen,
        setIsChatbotOpen,
        chatMessages,
        sendChatMessage,
        submitCourseFeedback,
        selectedCourseId,
        setSelectedCourseId,
        savedCourseIds,
        toggleSaveCourse,
        isCourseSaved,
        refreshSavedCourses,
        coursesError,
        domainErrors,
        monthlyProgress,
        weeklyEngagement,
        recordStudyHour: async (day, hours, topic) => {
          const result = await traineeApi.recordStudyActivity(day, hours, topic);
          setMonthlyProgress(result.monthlyProgress || []);
          setWeeklyEngagement(result.weeklyEngagement || []);
        },
        isLoading,
      }}
    >
      {children}
    </TraineeDataContext.Provider>
  );
};

export const useTraineeData = (): TraineeDataContextType => {
  const context = useContext(TraineeDataContext);
  if (!context) {
    throw new Error('useTraineeData must be used within a TraineeDataProvider');
  }
  return context;
};
