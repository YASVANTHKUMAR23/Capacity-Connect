import { authFetch } from './authApi';

export interface AdminCompetencyOverview {
  kpis: {
    organizationalCapacity: number;
    domainsCovered: number;
    skillGapsOpen: number;
    subjectsOnTarget: number;
    subjectsWithTrainer: number;
    totalSubjectsEvaluated: number;
    activeTrainersCount: number;
    traineesAssessed: number;
    totalEligibleTrainees: number;
    assessedPercentage: number;
    insufficientDataTrainees: number;
  };
  organizationalMetrics: {
    totalTrainersEvaluated: number;
    totalTraineesEvaluated: number;
    avgTrainerInformationScore: number;
    avgTrainerFeedbackScore: number | null;
    avgTraineeCompetency: number;
    subjectsCoveredByTrainers: number;
    subjectsWithTrainerShortage: number;
    totalActiveAssignments: number;
    traineesAwaitingAllocation: number;
    trainerCapacityUtilizationPct: number;
    trainersAtMaxCapacity: number;
    learningActivityCompletionRate: number;
    feedbackCoveragePct: number;
  };
  gapDistribution: {
    meetsTargetCount: number;
    minorGapCount: number;
    majorGapCount: number;
    insufficientDataCount: number;
    meetsTargetPct: number;
    minorGapPct: number;
    majorGapPct: number;
  };
  subjectBreakdown: Array<{
    id: string;
    subject: string;
    category: string;
    traineesMapped: number;
    measuredCount: number;
    averageLevel: number | null;
    targetScore: number;
    gapStatus: 'None' | 'Minor' | 'Major' | 'Insufficient Data';
    recommendation:
      | 'Maintain'
      | 'Assign mentors'
      | 'Add specialized trainer'
      | 'Review assessment'
      | 'Awaiting trainer availability';
    suitableTrainersCount: number;
    availableTrainersCount: number;
  }>;
  trainerCapacities: Array<{
    trainerId: string;
    trainerName: string;
    specialization: string;
    activeTraineeCount: number;
    maxActiveTrainees: number;
    availableSeats: number;
  }>;
  traineesList: Array<{ id: string; name: string }>;
  recentAssignments: Array<{
    id: string;
    trainerId: string | null;
    trainerName: string | null;
    traineeId: string;
    traineeName: string;
    subject: string;
    status: string;
    compatibilityScore: number | null;
    assignedAt: string;
  }>;
  trainerInformationAnalyses?: Array<{
    id: string;
    trainerId: string;
    trainerName: string;
    subject: string;
    category: string;
    informationScore: number;
    suitableToTeach: boolean;
    supportingEvidence?: { details?: string[] } | null;
    missingInformation: string[];
    calculatedAt: string;
  }>;
  trainerFeedbackAnalyses?: Array<{
    id: string;
    trainerId: string;
    trainerName: string;
    subject: string;
    feedbackScore: number | null;
    feedbackCount: number;
    teachingClarityLevel: string | null;
    subjectExplanationLevel: string | null;
    practicalExplanationLevel: string | null;
    doubtClarificationLevel: string | null;
    sentimentBreakdown?: { positive?: number; neutral?: number; negative?: number } | null;
    dataSufficiency: string;
    calculatedAt: string;
  }>;
}

export interface TrainerRecommendationItem {
  traineeId: string;
  trainerId: string;
  trainerName: string;
  designation: string;
  organization: string;
  subject: string;
  category: string;
  trainerInformationScore: number;
  trainerFeedbackScore: number | null;
  trainerSuitabilityScore: number;
  traineeCompetencyScore: number | null;
  traineeGapStatus: string;
  compatibilityScore: number;
  matchingExplanation: string;
  capacity: {
    activeTraineeCount: number;
    maxActiveTrainees: number;
    availableSeats: number;
    canAcceptTrainee: boolean;
  };
  alreadyAssigned: boolean;
}

export interface TrainerCompetencyOverview {
  totalAssignedTrainees: number;
  activeLearners: number;
  availableCapacity: number;
  maxActiveTrainees: number;
  operationalTarget: number;
  learningActivitiesPending: number;
  learningActivitiesCompleted: number;
  traineesRequiringAttention: number;
  informationScore: number;
  feedbackScore: number | null;
  feedbackSufficiency: string;
  suitabilityScore: number;
}

export interface AssignedTraineeItem {
  assignmentId: string;
  traineeId: string;
  traineeName: string;
  email: string;
  division: string;
  designation: string;
  assignedSubject: string;
  category: string;
  competencyScore: number | null;
  knowledgeLevel: string;
  proficiencyStatus: string;
  learningProgress: number;
  learningGaps: string[];
  compatibilityScore: number | null;
  trainerSuitabilityScore: number | null;
  allocationReason: string;
  assignedAt: string;
  activities: Array<{
    id: string;
    title: string;
    description: string | null;
    courseId: string | null;
    materialId: string | null;
    dueDate: string | null;
    status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';
    completedAt: string | null;
    createdAt: string;
  }>;
}

export const competencyApi = {
  async getAdminOverview(): Promise<AdminCompetencyOverview> {
    const res = await authFetch<AdminCompetencyOverview>('/competency/admin/overview');
    return res.data!;
  },

  async recalculateAll(): Promise<{ trainersEvaluated: number; traineesEvaluated: number }> {
    const res = await authFetch<{ trainersEvaluated: number; traineesEvaluated: number }>(
      '/competency/admin/recalculate',
      { method: 'POST' },
    );
    return res.data!;
  },

  async allocateTrainer(payload: {
    traineeId: string;
    trainerId?: string | null;
    subject: string;
    category?: string;
    overrideReason?: string;
  }) {
    const res = await authFetch('/competency/admin/assign', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async getTraineeRecommendations(): Promise<{
    recommendations: TrainerRecommendationItem[];
    awaitingAllocation: boolean;
    assignments: any[];
  }> {
    const res = await authFetch<{
      recommendations: TrainerRecommendationItem[];
      awaitingAllocation: boolean;
      assignments: any[];
    }>('/competency/trainee/recommendations');
    return res.data!;
  },

  async getTraineeActivities() {
    const res = await authFetch<any[]>('/competency/trainee/activities');
    return res.data || [];
  },

  async updateActivityStatus(
    activityId: string,
    status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED',
  ) {
    const res = await authFetch(`/competency/activities/${encodeURIComponent(activityId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    return res.data;
  },

  async getTrainerOverview(): Promise<TrainerCompetencyOverview> {
    const res = await authFetch<TrainerCompetencyOverview>('/competency/trainer/overview');
    return res.data!;
  },

  async getTrainerAssignedTrainees(): Promise<AssignedTraineeItem[]> {
    const res = await authFetch<AssignedTraineeItem[]>('/competency/trainer/assigned-trainees');
    return res.data || [];
  },

  async assignLearningActivity(payload: {
    traineeId: string;
    title: string;
    description?: string;
    courseId?: string;
    materialId?: string;
    dueDate?: string;
  }) {
    const res = await authFetch('/competency/trainer/activities', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },
};
