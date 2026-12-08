export type Screen =
  | 'login'
  | 'signup'
  | 'verify-otp'
  | 'forgot-password'
  | 'check-email'
  | 'reset-password'
  | 'pending-approval'
  | 'access-denied'
  | 'admin-portal'
  | 'trainer-portal'
  | 'trainer-setup'
  | 'trainee-portal'
  | 'trainee-setup'
  | 'trainee-take-assessment';

export type TraineeTab =
  | 'dashboard'
  | 'my-courses'
  | 'course-catalog'
  | 'course-detail'
  | 'assessments'
  | 'my-competency'
  | 'mentors'
  | 'course-player'
  | 'course-feedback'
  | 'assessment-result'
  | 'notifications'
  | 'profile'
  | 'certificates'
  | 'library';

export type TrainerTab =
  | 'dashboard'
  | 'my-courses'
  | 'trainer-library'
  | 'assessments'
  | 'trainees'
  | 'feedback'
  | 'profile'
  | 'notifications';

export interface TrainerCourse {
  id: string;
  code: string;
  title: string;
  category: string;
  enrolled: number;
  completed: number;
  completionRate: number;
  avgProgress?: number;
  enrollmentDistribution?: {
    completed: number;
    inProgress: number;
    notStarted: number;
  };
  rating: number;
  ratingCount?: number;
  status: 'Active' | 'Draft' | 'Inactive' | 'Archived';
  lastUpdated: string;
  description: string;
  thumbnailUrl?: string;
  imageUrl?: string;
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  language?: string;
  duration: string;
  learningObjectives?: string[];
  tags?: string[];
  modulesCount: number;
  lessonsCount?: number;
  modules: TrainerCourseModule[];
}

export interface TrainerCourseModule {
  id: string;
  title: string;
  description?: string;
  duration: string;
  status: 'Published' | 'Draft';
  lessons: {
    id: string;
    title: string;
    type: 'video' | 'document' | 'presentation' | 'quiz' | 'text';
    duration: string;
    completedCount?: number;
    contentHeading?: string;
    contentBody?: string;
    keyTakeaways?: string[];
    takeawaysItems?: any[];
    takeawayCards?: any[];
    blocks?: any[];
    videoUrl?: string;
    presentationUrl?: string;
    presentationFileName?: string;
    documentUrl?: string;
    documentFileName?: string;
    quizConfig?: any;
    resources?: any[];
  }[];
}

export type AssessmentQuestionType = 'MCQ' | 'TRUE_FALSE' | 'SHORT_ANSWER' | 'DESCRIPTIVE' | 'MULTI_SELECT';
export type AssessmentStatusType = 'DRAFT' | 'SCHEDULED' | 'LIVE' | 'COMPLETED' | 'ARCHIVED';
export type AssessmentTypeLabel = 'Quick Quiz' | 'Assignment' | 'Practice Test' | 'Final Evaluation' | 'Mid-term' | 'Quiz' | 'Final';

export interface AssessmentQuestionItem {
  id: string;
  prompt: string;
  type: AssessmentQuestionType;
  options: string[];
  correctIndex: number;
  correctAnswerText?: string;
  points: number;
  sequenceNumber?: number;
  explanation?: string;
  topic?: string;
  isReusable?: boolean;
}

export interface TrainerAssessment {
  id: string;
  title: string;
  instructions?: string;
  courseId: string;
  courseTitle: string;
  moduleId?: string | null;
  moduleTitle: string;
  type: AssessmentTypeLabel | string;
  rawType?: string;
  submissions: number;
  totalEnrolled: number;
  submissionRate: number;
  passRate: number;
  avgScore: number;
  avgTimeMins: number;
  deadline: string | null;
  scheduledAt?: string | null;
  publishedAt?: string | null;
  status: AssessmentStatusType;
  timeLimitMinutes: number;
  totalMarks: number;
  passMarks: number;
  maxAttempts?: number;
  shuffleQuestions?: boolean;
  detectTabSwitching?: boolean;
  showAnswersAfterDeadline?: boolean;
  questionsCount: number;
  questions?: AssessmentQuestionItem[];
  createdAt?: string;
  updatedAt?: string;
}

export interface QuestionBankItem extends AssessmentQuestionItem {
  sourceAssessmentTitle?: string;
  sourceCourseTitle?: string;
}

export interface AssessmentResultsResponse {
  assessment: TrainerAssessment;
  distribution: { range: string; count: number; pct: number }[];
  hardestQuestions: {
    questionId: string;
    questionNumber: number;
    prompt: string;
    topic: string;
    totalResponses: number;
    correctPct: number;
  }[];
  submissions: {
    attemptId: string;
    traineeId: string;
    traineeName: string;
    traineeEmail: string;
    division: string;
    attemptNumber: number;
    score: number;
    maxScore: number;
    percentage: number;
    passed: boolean;
    timeTakenMins: number;
    timeTakenSec: number;
    tabSwitchCount: number;
    gradingStatus: string;
    submittedAt: string;
    answers: {
      answerId: string | null;
      questionId: string;
      questionNumber: number;
      prompt: string;
      type: AssessmentQuestionType;
      points: number;
      chosen: string;
      correct: string;
      isCorrect: boolean;
      marksAwarded: number;
      feedback: string;
      explanation: string;
    }[];
  }[];
}

export interface TrainerSubmission {
  id: string;
  traineeName: string;
  traineeEmail: string;
  division: string;
  submittedAt: string;
  timeSpent: string;
  score: number;
  totalMarks: number;
  status: 'Passed' | 'Failed';
  answers: {
    questionId: string;
    traineeAnswerIndex: number;
    isCorrect: boolean;
  }[];
}

export interface TrainerTrainee {
  id: string;
  name: string;
  email: string;
  division: string;
  designation: string;
  avatarBg: string;
  initials: string;
  enrolledCourseId: string;
  enrolledCourseTitle: string;
  courseProgress: number;
  avgScore: number | null;
  attemptsCount: number;
  lastActive: string | null;
  phone?: string | null;
  station?: string | null;
  enrolledDate?: string | null;
  enrollments?: {
    courseId: string;
    courseTitle: string | null;
    status: string;
    progress: number;
    enrolledDate: string;
  }[];
  status: 'On track' | 'On Track' | 'Needs attention' | 'Needs Attention' | 'Completed' | 'Inactive';
  skillGaps: { skill: string; score: number }[];
  attempts: {
    assessmentTitle: string;
    date: string;
    score: number;
    status: 'Passed' | 'Failed';
  }[];
}

export interface TrainerMaterial {
  id: string;
  title: string;
  category: string;
  format:
    | 'PDF Manual'
    | 'PDF Document'
    | 'Word Document'
    | 'PowerPoint'
    | 'Excel'
    | 'Video'
    | 'Image'
    | 'PDF'
    | 'MP4'
    | 'PPTX'
    | 'ZIP'
    | string;
  size: string;
  courseAttached?: string;
  uploadedDate: string;
  version: string;
  downloadsCount: number;
  status: 'Approved' | 'Pending' | 'Needs edit' | 'Active';
  tags: string[];
  url?: string;
}

export interface TrainerFeedbackItem {
  id: string;
  traineeName: string;
  traineeDivision: string;
  courseTitle: string;
  rating: number;
  date: string;
  comment: string;
  sentiment: 'Positive' | 'Neutral' | 'Constructive';
  addressed: boolean;
  replyText?: string;
}

export interface TrainerNotification {
  id: string;
  title: string;
  description: string;
  type: 'Announcements' | 'Trainee Activity' | 'System Alerts';
  timestamp: string;
  read: boolean;
  actionUrl?: string;
}

export type AdminTab =
  | 'dashboard'
  | 'courses'
  | 'trainers'
  | 'trainees'
  | 'role-management'
  | 'announcements'
  | 'analytics'
  | 'competency'
  | 'settings';

export type UserRole = 'trainee' | 'trainer' | 'admin';

export interface UserAccount {
  firstName: string;
  lastName: string;
  email: string;
  organization: string;
  role: UserRole;
  status: 'pending' | 'approved' | 'rejected' | 'suspended';
  submittedDate: string;
  profileComplete?: boolean;
}

export interface PendingApprovalItem {
  id: string;
  name: string;
  email: string;
  division: string;
  roleRequested: 'Trainer' | 'Trainee';
  submitted: string;
  avatarBg?: string;
  initials: string;
}

export interface UserDirectoryItem {
  id: string;
  name: string;
  email: string;
  role: 'Trainer' | 'Trainee' | 'Admin' | 'Editor' | 'Viewer' | string;
  status: 'Active' | 'Suspended' | 'Inactive';
  joined: string;
  avatarBg?: string;
  initials: string;
}

export interface AnnouncementAudienceItem {
  audienceType: 'EVERYONE' | 'TRAINERS' | 'TRAINEES' | 'ADMINS' | 'DIVISION';
  divisionName?: string;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  shortDescription?: string;
  type: 'Announcement' | 'New content' | 'Achievement' | 'Notification';
  status: 'Published' | 'Scheduled' | 'Draft' | 'Expired' | 'Archived';
  priority?: 'Normal' | 'Important' | 'Urgent';
  date: string;
  message: string;
  publishOn: string;
  publishAt?: string;
  expiresAt?: string;
  isPinned: boolean;
  bannerOrder?: number;
  bannerStartAt?: string;
  bannerEndAt?: string;
  imageUrl?: string;
  externalUrl?: string;
  audiences?: AnnouncementAudienceItem[];
}

export interface RejectedUserRecord {
  id: string;
  name: string;
  email: string;
  division: string;
  roleRequested: 'Trainer' | 'Trainee';
  rejectedDate: string;
  reason: string;
}

export interface TrainerItem {
  id: string;
  name: string;
  email: string;
  expertise: string;
  coursesCount: number;
  traineesCount: number;
  lastActive: string;
  status: 'Active' | 'Inactive';
  initials: string;
  avatarBg: string;
}

export interface TraineeItem {
  id: string;
  name: string;
  email: string;
  division: string;
  enrolledCount: number;
  avgProgress: number;
  lastActive: string;
  status: 'Active' | 'Inactive';
  initials: string;
  avatarBg: string;
}

export interface CourseItem {
  id: string;
  title: string;
  category: string;
  trainer: string;
  enrolled: number;
  completion: number;
  deadline: string;
  status: 'Active' | 'Inactive';
  initials: string;
  avatarBg: string;
  level?: string;
}

export interface PortalSettings {
  portalName: string;
  defaultLanguage: string;
  timeZone: string;
  supportEmail: string;
  requireAdminApproval: boolean;
  restrictOrgEmails: boolean;
  detectTabSwitching: boolean;
  allowRetakes: boolean;
  sendDeadlineReminders: boolean;
}

// Trainee Portal Interfaces
export interface TraineeCourseItem {
  id: string;
  code: string;
  title: string;
  subject: string;
  trainer: string;
  modulesCount: number;
  lessonsCount?: number;
  languages: string[];
  enrolled: boolean;
  progress?: number;
  deadline?: string;
  status?: 'Enrolled' | 'Completed' | 'Available';
  nextModule?: string;
  rating?: number;
  reviewsCount?: number;
  level?: 'Beginner' | 'Intermediate' | 'Advanced';
  hours?: string;
  institution?: string;
  imageUrl?: string;
  description?: string;
  assessments?: any[];
}

export interface TraineeAssessmentItem {
  id: string;
  title: string;
  instructions?: string;
  type?: string;
  courseTitle: string;
  courseId: string;
  moduleTitle?: string;
  deadline: string | null;
  scheduledAt?: string | null;
  attemptsUsed: number;
  maxAttempts: number;
  status: 'Live' | 'Upcoming' | 'Completed';
  backendStatus?: AssessmentStatusType;
  canAttempt?: boolean;
  isEnrolled?: boolean;
  score?: number;
  rawScore?: number;
  totalMarks?: number;
  passMark?: number;
  passed?: boolean | null;
  gradingStatus?: string;
  timeLimitMinutes: number;
  completedDate?: string;
  timeTakenMinutes?: number | null;
  classAvgScore?: number;
  questionsCount?: number;
}

export interface TraineeSubjectCompetency {
  subject: string;
  currentScore: number;
  targetScore: number;
  status: 'Meets target' | 'Gap';
}

export interface TraineeMentorItem {
  id: string;
  trainerId?: string;
  name: string;
  specialization: string;
  gapMatched: string;
  coursesCount: number;
  traineesCount: number;
  initials: string;
  available: boolean;
  matchScore?: number;
  rating?: number;
  avatarUrl?: string;
  matchRationale?: string;
  availableSlot?: string;
  domain?: string;
  designation?: string;
  division?: string;
}

export interface TraineeSessionRequest {
  id: string;
  mentorName: string;
  topic: string;
  requestedDate: string;
  status: 'Pending' | 'Completed' | 'Approved';
}

export interface TraineeEarnedCertificate {
  id: string;
  title: string;
  issuer?: string;
  issueDate: string;
  score?: number | null;
  verificationCode: string;
  downloadUrl?: string;
}

export interface TraineeUploadedEvidence {
  id: string;
  fileName: string;
  provider: string;
  year: string;
  uploadedDate: string;
  evidenceCheck: 'Verified' | 'Pending' | 'Rejected';
  notes?: string;
}

export interface TraineeNotificationItem {
  id: string;
  title: string;
  meta: string;
  category: 'Announcements' | 'Deadlines' | 'Content' | 'Assessments' | 'Sessions';
  tag: 'Announcement' | 'Deadline' | 'New content' | 'Assessment' | 'Session';
  read: boolean;
  timestamp: string;
  detail?: string;
}

export interface TraineeProfileData {
  name: string;
  email: string;
  location: string;
  role: string;
  employeeId: string;
  phone?: string;
  qualifications: { id?: string; degree: string; institution: string; year: string }[];
  workExperience: { id?: string; role: string; organization: string; duration: string }[];
  interests: string[];
  skills: string[];
}

