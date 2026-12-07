import React, { useEffect, useState } from 'react';
import { useFormatters } from '../../i18n/useFormatters';
import { useTraineeData } from '../../context/TraineeDataContext';
import { competencyApi } from '../../services/competencyApi';
import { TraineeTab } from '../../types';
import { Target, TrendingUp, Sparkles, AlertCircle, ArrowRight } from 'lucide-react';
import { CardSkeleton, ChartSkeleton } from '../common/Skeleton';

interface TraineeCompetencyPageProps {
  onSelectTab: (tab: TraineeTab) => void;
  showToast: (msg: string) => void;
}

export const TraineeCompetencyPage: React.FC<TraineeCompetencyPageProps> = ({
  onSelectTab,
  showToast,
}) => {
  const { formatDate } = useFormatters();
  const { competencies, onboardingResults, isLoading, setSelectedCourseId } = useTraineeData();
  const [assignedActivities, setAssignedActivities] = useState<any[]>([]);

  useEffect(() => {
    let active = true;
    competencyApi
      .getTraineeActivities()
      .then((list) => {
        if (active) setAssignedActivities(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleMarkActivity = async (activityId: string, status: 'IN_PROGRESS' | 'COMPLETED') => {
    try {
      await competencyApi.updateActivityStatus(activityId, status);
      setAssignedActivities((prev) =>
        prev.map((a) => (a.id === activityId ? { ...a, status } : a)),
      );
      showToast(status === 'COMPLETED' ? 'Learning activity marked complete.' : 'Learning activity updated.');
    } catch (err: any) {
      showToast(err?.message || 'Unable to update activity status.');
    }
  };
  const subjects = competencies.map((item) => ({ name: item.subject, score: item.currentScore, target: item.targetScore }));
  const overallScore = competencies.length ? Math.round(competencies.reduce((sum, item) => sum + item.currentScore, 0) / competencies.length) : null;
  const gaps = competencies.filter((item) => item.currentScore < item.targetScore);
  const recommendations = onboardingResults?.recommendations || [];

  if (isLoading) {
    return (
      <div className="space-y-6 max-w-7xl mx-auto">
        <div className="space-y-1.5">
          <div className="h-7 w-48 bg-slate-200/80 rounded-xl animate-pulse" />
          <div className="h-4 w-64 bg-slate-200/80 rounded-xl animate-pulse" />
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <ChartSkeleton className="lg:col-span-2" />
          <CardSkeleton className="lg:col-span-1" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Title */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#1c2333] tracking-tight">
          My competency
        </h1>
        <p className="text-xs sm:text-sm text-[#5b6478] mt-1">
          Skill levels, gaps and recommended learning
        </p>
      </div>

      {/* 4 KPI Cards matching 14-my-competency */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Overall level */}
        <div className="p-5 rounded-[14px] bg-white border border-[#e6e9f2] shadow-2xs">
          <span className="text-xs font-medium text-[#5b6478] block">Overall level</span>
          <span className="text-2xl sm:text-3xl font-bold text-[#1c2333] mt-1 block">
            {overallScore == null ? '—' : `${overallScore}%`}
          </span>
          <span className="text-xs font-semibold text-[#15803d] mt-1 block">
            {competencies.length ? `${competencies.length} competency areas recorded` : 'Diagnostic baseline not available'}
          </span>
        </div>

        {/* Skill gaps */}
        <div className="p-5 rounded-[14px] bg-white border border-[#e6e9f2] shadow-2xs">
          <span className="text-xs font-medium text-[#5b6478] block">Skill gaps</span>
          <span className="text-2xl sm:text-3xl font-bold text-[#1c2333] mt-1 block">
            {gaps.length}
          </span>
          <span className="text-xs font-semibold text-[#b91c1c] mt-1 block">
            {gaps.length ? gaps.slice(0, 2).map((item) => item.subject).join(', ') : 'No recorded gaps'}
          </span>
        </div>

        {/* Meets target */}
        <div className="p-5 rounded-[14px] bg-white border border-[#e6e9f2] shadow-2xs">
          <span className="text-xs font-medium text-[#5b6478] block">Meets target</span>
          <span className="text-2xl sm:text-3xl font-bold text-[#1c2333] mt-1 block">
            {competencies.length - gaps.length}
          </span>
          <span className="text-xs text-[#5b6478] mt-1 block">of {competencies.length} subjects</span>
        </div>

        {/* Pre-assessment */}
        <div className="p-5 rounded-[14px] bg-white border border-[#e6e9f2] shadow-2xs">
          <span className="text-xs font-medium text-[#5b6478] block">Pre-assessment</span>
          <span className="text-2xl sm:text-3xl font-bold text-[#1c2333] mt-1 block">
            {onboardingResults ? `${onboardingResults.percentage}%` : '—'}
          </span>
          <span className="text-xs text-[#5b6478] mt-1 block">{onboardingResults?.submittedAt ? `submitted ${new Date(onboardingResults.submittedAt).toLocaleDateString()}` : 'Not yet completed'}</span>
        </div>
      </div>

      {/* Two Column Layout: Level by subject & AI recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Card: Level by subject (2 cols) */}
        <div className="lg:col-span-2 p-6 sm:p-7 rounded-[14px] bg-white border border-[#e6e9f2] shadow-2xs space-y-6">
          <div>
            <h3 className="text-sm font-bold text-[#1c2333]">Level by subject</h3>
            <p className="text-xs text-[#5b6478] mt-0.5">
              Current level against target
            </p>
          </div>

          <div className="space-y-5 pt-2">
            {subjects.map((s) => (
              <div key={s.name} className="flex items-center justify-between gap-4">
                <span className="w-32 sm:w-36 text-xs sm:text-sm font-semibold text-[#1c2333] truncate">
                  {s.name}
                </span>

                {/* Progress bar with vertical target marker line at 70% */}
                <div className="flex-1 relative h-2.5 bg-slate-100 rounded-full">
                  <div
                    className="h-2.5 bg-[#1f5eff] rounded-full transition-all duration-300"
                    style={{ width: `${s.score}%` }}
                  />
                  {/* Vertical target line at 70% */}
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-slate-900 z-10"
                    style={{ left: `${s.target}%` }}
                    title={`Target: ${s.target}%`}
                  />
                </div>

                <span className="w-10 text-right text-xs sm:text-sm font-bold text-[#1c2333]">
                  {s.score}%
                </span>
              </div>
            ))}
          </div>
          {!subjects.length && <p className="text-sm text-slate-500">Competency scores will appear after the diagnostic assessment is submitted.</p>}
        </div>

        {/* Right Card: AI recommendations matching 14-my-competency */}
        <div>
          <div className="p-6 rounded-[14px] bg-white border border-[#e6e9f2] shadow-2xs space-y-4">
            <div>
              <h3 className="text-sm font-bold text-[#1c2333]">
                AI recommendations
              </h3>
              <p className="text-xs text-[#5b6478] mt-0.5">Closes your biggest gaps</p>
            </div>

            <div className="space-y-3 pt-1">
              {recommendations.map((course) => (
                <button key={course.id} type="button" onClick={() => { setSelectedCourseId(course.id); onSelectTab('course-detail'); }} className="w-full text-left p-3.5 rounded-xl border border-[#e6e9f2] hover:border-blue-300 transition-all flex items-center justify-between group">
                  <span><strong className="block text-xs sm:text-sm text-[#1c2333] group-hover:text-blue-600">{course.title}</strong><span className="text-[11px] text-[#5b6478]">{course.subject} · {course.trainer}</span></span>
                  <ArrowRight className="w-4 h-4 text-blue-600 shrink-0" />
                </button>
              ))}
              {!recommendations.length && <p className="text-xs text-slate-500">No published courses currently match your diagnostic gaps.</p>}
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => onSelectTab('mentors')}
                className="w-full py-2.5 px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-[#1c2333] transition-colors text-center cursor-pointer flex items-center justify-center gap-1.5"
              >
                <span>Find mentors for skill gaps</span>
                <ArrowRight className="w-3.5 h-3.5 text-blue-600" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Assigned Learning Activities from Trainer */}
      <div className="p-6 rounded-[14px] bg-white border border-[#e6e9f2] shadow-2xs space-y-4">
        <div>
          <h3 className="text-sm font-bold text-[#1c2333]">Assigned Learning Activities</h3>
          <p className="text-xs text-[#5b6478] mt-0.5">
            Targeted remediation and skill-building activities assigned by your allocated trainer
          </p>
        </div>
        {assignedActivities.length === 0 ? (
          <p className="text-xs text-slate-500">No trainer-assigned learning activities yet.</p>
        ) : (
          <div className="space-y-2.5">
            {assignedActivities.map((act) => (
              <div key={act.id} className="p-3.5 rounded-xl border border-[#e6e9f2] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs sm:text-sm font-bold text-[#1c2333]">{act.title}</p>
                  <p className="text-[11px] text-[#5b6478]">
                    Assigned by {act.trainerName}
                    {act.dueDate ? ` · Due ${new Date(act.dueDate).toLocaleDateString()}` : ''}
                  </p>
                  {act.description && <p className="text-xs text-slate-600 mt-1">{act.description}</p>}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                      act.status === 'COMPLETED'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {act.status}
                  </span>
                  {act.status !== 'COMPLETED' && (
                    <button
                      type="button"
                      onClick={() => void handleMarkActivity(act.id, 'COMPLETED')}
                      className="px-3 py-1.5 rounded-lg bg-[#1f5eff] hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      Mark Complete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
