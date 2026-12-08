import { useTranslation } from 'react-i18next';
import React, { useState, useEffect } from 'react';
import { TraineeTab } from '../../types';
import { useTraineeData } from '../../context/TraineeDataContext';
import { useAdminData } from '../../context/AdminDataContext';
import { analyticsApi, TraineeDashboardAnalytics } from '../../services/analyticsApi';
import {
  BookOpen,
  FileCheck,
  Award,
  ArrowRight,
  TrendingUp,
  Clock,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  RotateCw,
  ExternalLink,
  Flame,
  CheckCircle2,
  Calendar,
  X,
  Megaphone,
} from 'lucide-react';
import { DashboardAnnouncementCard } from '../common/DashboardAnnouncementCard';
import { DashboardSkeleton } from '../common/Skeleton';

interface TraineeDashboardPageProps {
  onSelectTab: (tab: TraineeTab) => void;
  showToast: (msg: string) => void;
}

export const TraineeDashboardPage: React.FC<TraineeDashboardPageProps> = ({
  onSelectTab,
  showToast,
}) => {
  const { t } = useTranslation();
  const { courses, assessments, earnedCertificates, monthlyProgress, weeklyEngagement, mentors, competencies, setSelectedCourseId, profile, isLoading } = useTraineeData();
  const { announcements } = useAdminData();
  const [traineeAnalytics, setTraineeAnalytics] = useState<TraineeDashboardAnalytics | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState<boolean>(true);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);
  const analyticsSeqRef = React.useRef(0);
  const [announcementModalOpen, setAnnouncementModalOpen] = useState(false);

  const loadAnalytics = React.useCallback(() => {
    const seq = ++analyticsSeqRef.current;
    setAnalyticsLoading(true);
    setAnalyticsError(null);
    analyticsApi
      .getTraineeDashboard()
      .then((res) => {
        if (seq === analyticsSeqRef.current) {
          setTraineeAnalytics(res);
        }
      })
      .catch((err: any) => {
        if (seq === analyticsSeqRef.current) {
          setAnalyticsError(err?.message || 'Unable to load your dashboard analytics.');
        }
      })
      .finally(() => {
        if (seq === analyticsSeqRef.current) {
          setAnalyticsLoading(false);
        }
      });
  }, []);

  useEffect(() => {
    loadAnalytics();
    const onRealtime = () => {
      loadAnalytics();
    };
    window.addEventListener('cc_analytics_updated', onRealtime);
    window.addEventListener('cc_competency_updated', onRealtime);
    window.addEventListener('cc_trainer_assigned', onRealtime);
    return () => {
      analyticsSeqRef.current += 1;
      window.removeEventListener('cc_analytics_updated', onRealtime);
      window.removeEventListener('cc_competency_updated', onRealtime);
      window.removeEventListener('cc_trainer_assigned', onRealtime);
    };
  }, [loadAnalytics]);
  const [hoveredProgressMonth, setHoveredProgressMonth] = useState<number | null>(null);
  const [hoveredStudyDay, setHoveredStudyDay] = useState<number | null>(null);
  const currentYear = new Date().getFullYear();
  const [announcementIndex, setAnnouncementIndex] = useState(0);

  // Strictly use authoritative analytics-engine metrics (never substitute local estimates)
  const overallCompletion = traineeAnalytics ? traineeAnalytics.overallCompletion : null;
  const overallAvgScore = traineeAnalytics ? traineeAnalytics.overallAvgScore : null;
  const activeCourseCount = traineeAnalytics ? traineeAnalytics.activeCourseCount : null;
  const dueAssessmentsCount = traineeAnalytics ? traineeAnalytics.dueAssessmentsCount : null;
  const certificatesCount = traineeAnalytics ? traineeAnalytics.certificatesCount : null;
  const competencyAverage = traineeAnalytics ? traineeAnalytics.competencyAverage : null;

  // Shared announcement loop
  const activeAnnouncements = announcements.length > 0 ? announcements : [];
  const currentAnnouncement = activeAnnouncements[announcementIndex % Math.max(activeAnnouncements.length, 1)];

  const handleNextAnnouncement = () => {
    if (activeAnnouncements.length <= 1) return;
    setAnnouncementIndex((prev) => (prev + 1) % activeAnnouncements.length);
  };

  const handlePrevAnnouncement = () => {
    if (activeAnnouncements.length <= 1) return;
    setAnnouncementIndex((prev) => (prev - 1 + activeAnnouncements.length) % activeAnnouncements.length);
  };

  useEffect(() => {
    if (activeAnnouncements.length <= 1) return;
    const timer = setInterval(() => {
      setAnnouncementIndex((prev) => (prev + 1) % activeAnnouncements.length);
    }, 7000);
    return () => clearInterval(timer);
  }, [activeAnnouncements.length]);

  if (isLoading || (analyticsLoading && !traineeAnalytics && !analyticsError)) {
    return <DashboardSkeleton />;
  }

  const chartMonthlyProgress = traineeAnalytics?.monthlyProgress ?? monthlyProgress;
  const chartWeeklyEngagement = traineeAnalytics?.weeklyEngagement ?? weeklyEngagement;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {analyticsError && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center justify-between gap-3">
          <span>{analyticsError}</span>
          <button
            type="button"
            onClick={loadAnalytics}
            className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}
      {/* Page Title */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#1c2333] tracking-tight">
          Dashboard
        </h1>
        <p className="text-xs sm:text-sm text-[#5b6478] mt-1">
          {profile.name ? `Welcome back, ${profile.name}. Here is your learning overview` : 'Your learning overview'}
        </p>
      </div>

      {/* Top Section matching image_f1e6357e.png: Announcement Card (Left) + 4 Metric Cards (2x2 Grid Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
        {/* Left: Large Announcement Card (7 cols) identical across Admin, Trainer, Trainee */}
        <DashboardAnnouncementCard
          onViewAnnouncement={() => setAnnouncementModalOpen(true)}
          showToast={showToast}
          className="lg:col-span-7"
          hidePinnedBadge
          targetRole="trainee"
        />

        {/* Right: 4 Metric Cards in a 2x2 Grid (5 cols) matching image_f1e6357e.png */}
        <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
          {/* Card 1: Completion */}
          <div className="p-4 sm:p-5 rounded-[14px] bg-white border border-[#e6e9f2] shadow-2xs flex flex-col justify-between h-[200px] mt-[45px]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#5b6478]">{t('trainee.completion')}</span>
              <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            </div>
            <div>
              <span className="text-xl sm:text-2xl font-bold text-[#1c2333] block">
                {overallCompletion !== null ? `${overallCompletion}%` : '—'}
              </span>
              <span className="text-[11px] font-semibold text-[#15803d] mt-1 flex items-center gap-1">
                <span>{traineeAnalytics?.completionTrend.label || (overallCompletion === null ? 'No enrollments yet' : 'In progress')}</span>
              </span>
            </div>
            <div className="w-full bg-slate-100 h-1.5 rounded-full mt-2 overflow-hidden">
              <div className="bg-blue-600 h-full rounded-full" style={{ width: `${overallCompletion ?? 0}%` }} />
            </div>
          </div>

          {/* Card 2: Average score */}
          <div className="p-4 sm:p-5 rounded-[14px] bg-white border border-[#e6e9f2] shadow-2xs flex flex-col justify-between h-[200px] mt-[45px]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#5b6478]">{t('trainee.averageScore')}</span>
              <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <Award className="w-4 h-4" />
              </div>
            </div>
            <div>
              <span className="text-xl sm:text-2xl font-bold text-[#1c2333] block">
                {overallAvgScore !== null ? `${overallAvgScore}%` : '—'}
              </span>
              <span className="text-[11px] font-semibold text-[#15803d] mt-1 flex items-center gap-1">
                <span>{traineeAnalytics?.scoreTrend.label || (overallAvgScore === null ? 'No attempts recorded' : 'Assessment average')}</span>
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">{t('trainee.passingBenchmark')}</p>
          </div>

          {/* Card 3: Competency level */}
          <div
            onClick={() => onSelectTab('my-competency')}
            className="p-4 sm:p-5 pt-5 rounded-[14px] bg-white border border-[#e6e9f2] shadow-2xs cursor-pointer hover:border-blue-200 transition-colors flex flex-col justify-between h-[200px] mt-0 mb-0 ml-0"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#5b6478]">{t('trainee.competencyLevel')}</span>
              <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center">
                <TrendingUp className="w-4 h-4" />
              </div>
            </div>
            <div>
              <span className="text-xl sm:text-2xl font-bold text-[#1c2333] block">
                {competencyAverage == null ? '—' : `${competencyAverage}%`}
              </span>
              <span className="text-[11px] font-semibold text-[#15803d] mt-1 flex items-center gap-1">
                <span>{competencies.length} competency areas recorded</span>
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">{competencies.length ? 'Current diagnostic baseline' : 'No competency baseline yet'}</p>
          </div>

          {/* Card 4: Study streak */}
          <div className="p-4 sm:p-5 rounded-[14px] bg-white border border-[#e6e9f2] shadow-2xs flex flex-col justify-between h-[200px] mt-0">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#5b6478]">{t('trainee.studyStreak')}</span>
              <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                <Flame className="w-4 h-4 text-amber-600" />
              </div>
            </div>
            <div>
              <span className="text-xl sm:text-2xl font-bold text-[#1c2333] block">
                {traineeAnalytics ? `${traineeAnalytics.studyStreakDays} days` : '—'}
              </span>
              <span className="text-[11px] font-semibold text-[#15803d] mt-1 flex items-center gap-1">
                <span>{traineeAnalytics ? `${traineeAnalytics.studyHoursThisWeek} hrs this week` : 'No study logs yet'}</span>
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">{t('trainee.activeWeeklyStreak')}</p>
          </div>
        </div>
      </div>

      {/* 3 Summary KPI Cards: My courses, Assessments due, Certificates */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* My courses */}
        <div
          onClick={() => onSelectTab('my-courses')}
          className="p-5 rounded-[14px] bg-white border border-[#e6e9f2] shadow-2xs flex items-center justify-between cursor-pointer hover:border-blue-300 transition-all group"
        >
          <div>
            <span className="text-xs font-medium text-[#5b6478] block">{t('trainee.myCourses')}</span>
            <span className="text-2xl sm:text-3xl font-bold text-[#1c2333] mt-1 block">
              {activeCourseCount !== null ? activeCourseCount : '—'}
            </span>
            <span className="text-xs text-[#5b6478] mt-0.5 block">{t('trainee.inProgress')}</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-[#e8efff] flex items-center justify-center text-[#1f5eff] group-hover:scale-105 transition-transform">
            <BookOpen className="w-6 h-6" />
          </div>
        </div>

        {/* Assessments due */}
        <div
          onClick={() => onSelectTab('assessments')}
          className="p-5 rounded-[14px] bg-white border border-[#e6e9f2] shadow-2xs flex items-center justify-between cursor-pointer hover:border-amber-300 transition-all group"
        >
          <div>
            <span className="text-xs font-medium text-[#5b6478] block">{t('trainee.assessmentsDue')}</span>
            <span className="text-2xl sm:text-3xl font-bold text-[#1c2333] mt-1 block">
              {dueAssessmentsCount !== null ? dueAssessmentsCount : '—'}
            </span>
            <span className="text-xs text-[#5b6478] mt-0.5 block">
              {traineeAnalytics?.nextAssessmentDeadline
                ? `next: ${new Date(traineeAnalytics.nextAssessmentDeadline).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}`
                : dueAssessmentsCount !== null && dueAssessmentsCount > 0
                  ? 'Ready to attempt'
                  : traineeAnalytics
                    ? 'None scheduled'
                    : 'Unavailable'}
            </span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-[#fff1e0] flex items-center justify-center text-[#b45309] group-hover:scale-105 transition-transform">
            <FileCheck className="w-6 h-6" />
          </div>
        </div>

        {/* Certificates */}
        <div
          onClick={() => onSelectTab('certificates')}
          className="p-5 rounded-[14px] bg-white border border-[#e6e9f2] shadow-2xs flex items-center justify-between cursor-pointer hover:border-emerald-300 transition-all group"
        >
          <div>
            <span className="text-xs font-medium text-[#5b6478] block">{t('trainee.certificates')}</span>
            <span className="text-2xl sm:text-3xl font-bold text-[#1c2333] mt-1 block">
              {certificatesCount !== null ? certificatesCount : '—'}
            </span>
            <span className="text-xs text-[#5b6478] mt-0.5 block">{t('trainee.earned')}</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-[#e7f7ee] flex items-center justify-center text-[#15803d] group-hover:scale-105 transition-transform">
            <Award className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Middle Row: Two High-Modern Visual Graphs (Max 2 graphs per requirement) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Graph 1: High Modern Visual Spline Line Chart rendered dynamically from analytics-engine monthlyProgress */}
        {(() => {
          const maxMod = Math.max(...chartMonthlyProgress.map((m) => m.mod), 16);
          const xStepProgress = chartMonthlyProgress.length > 1 ? 440 / (chartMonthlyProgress.length - 1) : 88;
          const splinePoints = chartMonthlyProgress.map((pt, idx) => ({
            cx: Math.round(40 + idx * xStepProgress),
            cy: Math.round(120 - (pt.mod / maxMod) * 106),
            m: pt.m,
            mod: pt.mod,
            score: pt.score,
            idx,
          }));

          let splinePath = splinePoints.length > 0 ? `M ${splinePoints[0].cx},${splinePoints[0].cy}` : 'M 40,110';
          for (let i = 0; i < splinePoints.length - 1; i++) {
            const p0 = splinePoints[i];
            const p1 = splinePoints[i + 1];
            const cp1x = p0.cx + (p1.cx - p0.cx) / 2;
            splinePath += ` C ${cp1x},${p0.cy} ${cp1x},${p1.cy} ${p1.cx},${p1.cy}`;
          }
          const lastPt = splinePoints[splinePoints.length - 1] || { cx: 480, cy: 14 };
          const firstPt = splinePoints[0] || { cx: 40, cy: 110 };
          const areaPath = `${splinePath} L ${lastPt.cx},120 L ${firstPt.cx},120 Z`;

          return (
            <div className="p-5 sm:p-6 rounded-[14px] bg-white border border-[#e6e9f2] shadow-2xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-[#1c2333]">
                      Learning progress & module mastery
                    </h3>
                    <p className="text-xs text-[#5b6478] mt-0.5">
                      Cumulative modules completed across the last six months
                    </p>
                  </div>
                  <span className="text-[11px] font-semibold text-[#15803d] bg-[#e7f7ee] px-2.5 py-1 rounded-full border border-[#15803d]/20">
                    {traineeAnalytics?.learningVelocityTrend.label || 'Module mastery'}
                  </span>
                </div>

                {/* Active Hover Month Status Pill */}
                {hoveredProgressMonth !== null && chartMonthlyProgress[hoveredProgressMonth] && (
                  <div className="mt-3.5 flex items-center justify-between bg-blue-50/60 border border-blue-100 rounded-xl px-3 py-1.5 text-xs">
                    <span className="font-semibold text-slate-700">
                      {chartMonthlyProgress[hoveredProgressMonth].m} {currentYear}
                    </span>
                    <span className="font-bold text-[#1f5eff]">
                      {chartMonthlyProgress[hoveredProgressMonth].mod} Modules Cleared
                    </span>
                    <span className="text-emerald-700 font-semibold bg-emerald-100/80 px-2 py-0.5 rounded text-[10.5px]">
                      Avg Score: {chartMonthlyProgress[hoveredProgressMonth].score ?? 'No attempts'}
                    </span>
                  </div>
                )}
              </div>

              {/* High-Modern Visual Curved Spline SVG */}
              <div className="mt-4 pt-1">
                <div className="h-44 w-full relative">
                  <svg className="w-full h-full" viewBox="0 0 520 140">
                    <defs>
                      <linearGradient id="traineeLineGrad" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor="#3b82f6" />
                        <stop offset="50%" stopColor="#1f5eff" />
                        <stop offset="100%" stopColor="#6366f1" />
                      </linearGradient>
                      <linearGradient id="traineeAreaGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#1f5eff" stopOpacity="0.22" />
                        <stop offset="60%" stopColor="#3b82f6" stopOpacity="0.06" />
                        <stop offset="100%" stopColor="#ffffff" stopOpacity="0.0" />
                      </linearGradient>
                      <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
                        <feGaussianBlur stdDeviation="3" result="blur" />
                        <feComposite in="SourceGraphic" in2="blur" operator="over" />
                      </filter>
                    </defs>

                    {/* Horizontal Dashed Guidelines */}
                    {[0, 4, 8, 12, 16].map((val) => {
                      const y = 120 - (val / 16) * 100;
                      return (
                        <g key={val}>
                          <line
                            x1="30"
                            y1={y}
                            x2="500"
                            y2={y}
                            stroke="#f1f5f9"
                            strokeDasharray={val === 0 ? '0' : '3 3'}
                            strokeWidth="1"
                          />
                          <text x="24" y={y + 3.5} fill="#94a3b8" fontSize="9" textAnchor="end" className="font-mono">
                            {val}
                          </text>
                        </g>
                      );
                    })}

                    {/* Spline Area Fill */}
                    <path
                      d={areaPath}
                      fill="url(#traineeAreaGrad)"
                    />

                    {/* Main Curved Spline Line */}
                    <path
                      d={splinePath}
                      fill="none"
                      stroke="url(#traineeLineGrad)"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                      filter="url(#glow)"
                    />

                    {/* Glowing Nodes & Interaction Circles */}
                    {splinePoints.map((pt) => {
                      const isHovered = hoveredProgressMonth === pt.idx;
                      const isLast = pt.idx === splinePoints.length - 1;
                      return (
                        <g
                          key={pt.m}
                          className="cursor-pointer"
                          onMouseEnter={() => setHoveredProgressMonth(pt.idx)}
                        >
                          {/* Pulse on active last node */}
                          {isLast && (
                            <circle cx={pt.cx} cy={pt.cy} r="10" fill="#1f5eff" fillOpacity="0.2" className="animate-ping" />
                          )}
                          <circle
                            cx={pt.cx}
                            cy={pt.cy}
                            r={isHovered ? 6 : 4}
                            fill="#ffffff"
                            stroke="#1f5eff"
                            strokeWidth={isHovered ? 3.5 : 2.5}
                            className="transition-all duration-150"
                          />
                        </g>
                      );
                    })}
                  </svg>
                </div>

                {/* X-Axis Months */}
                <div className="flex items-center justify-between text-[11px] font-medium text-[#5b6478] mt-2 px-3">
                  {chartMonthlyProgress.map((item, idx) => (
                    <button
                      key={item.m}
                      type="button"
                      onClick={() => setHoveredProgressMonth(idx)}
                      className={`hover:text-[#1f5eff] transition-colors cursor-pointer ${
                        hoveredProgressMonth === idx ? 'text-[#1f5eff] font-bold' : ''
                      }`}
                    >
                      {item.m}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          );
        })()}

        {/* Graph 2: Weekly Study Hours & Learning Velocity (Requested second graph) */}
        {(() => {
          const totalWeeklyHours = chartWeeklyEngagement.reduce((sum, item) => sum + item.h, 0).toFixed(1);
          const maxStudyHours = Math.max(...chartWeeklyEngagement.map((item) => item.h), 3.2);
          const weeklyPct = Math.round((Number(totalWeeklyHours) / 12) * 100);
          const targetY = Math.round(120 - (2.0 / maxStudyHours) * 105);

          return (
            <div className="p-5 sm:p-6 rounded-[14px] bg-white border border-[#e6e9f2] shadow-2xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-[#1c2333]">
                      Weekly study hours & velocity
                    </h3>
                    <p className="text-xs text-[#5b6478] mt-0.5">
                      Daily active learning engagement (target: 2.0 hrs/day)
                    </p>
                  </div>
                  <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full border border-blue-200">
                    {totalWeeklyHours} hrs total ({weeklyPct}%)
                  </span>
                </div>

                {/* Hover Day Detail Info */}
                {hoveredStudyDay !== null && chartWeeklyEngagement[hoveredStudyDay] && (
                  <div className="mt-3.5 flex items-center justify-between bg-emerald-50/70 border border-emerald-100 rounded-xl px-3 py-1.5 text-xs">
                    <span className="font-semibold text-slate-700">
                      {chartWeeklyEngagement[hoveredStudyDay].d}:
                    </span>
                    <span className="font-bold text-emerald-700">
                      {chartWeeklyEngagement[hoveredStudyDay].h} Hours
                    </span>
                    <span className="text-slate-500 text-[11px] truncate max-w-[170px]">
                      {chartWeeklyEngagement[hoveredStudyDay].topic}
                    </span>
                  </div>
                )}
              </div>

              {/* SVG Bar Chart with Target Line */}
              <div className="mt-4 pt-1">
                <div className="h-44 w-full relative">
                  <svg className="w-full h-full select-none" viewBox="0 0 520 140">
                    <defs>
                      <linearGradient id="studyBarGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#10b981" />
                        <stop offset="100%" stopColor="#059669" />
                      </linearGradient>
                      <linearGradient id="studyBarGradActive" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#1f5eff" />
                        <stop offset="100%" stopColor="#1d4ed8" />
                      </linearGradient>
                    </defs>

                    {/* Target dashed line at 2.0 hrs */}
                    <line
                      x1="30"
                      y1={targetY}
                      x2="500"
                      y2={targetY}
                      stroke="#f59e0b"
                      strokeDasharray="4 4"
                      strokeWidth="1.5"
                    />
                    <text x="502" y={targetY + 3} fill="#d97706" fontSize="9" fontWeight="600" textAnchor="start">
                      2h Target
                    </text>

                    {/* Daily Bar Capsules rendered dynamically from weeklyEngagement */}
                    {chartWeeklyEngagement.map((item, idx) => {
                      const barX = 45 + idx * 66;
                      const barH = Math.max(8, (item.h / maxStudyHours) * 105);
                      const barY = 120 - barH;
                      const isHovered = hoveredStudyDay === idx;

                      return (
                        <g
                          key={item.d}
                          className="cursor-pointer"
                          onMouseEnter={() => setHoveredStudyDay(idx)}
                        >
                          {/* Hover column backdrop */}
                          {isHovered && (
                            <rect x={barX - 6} y="15" width="38" height="110" rx="8" fill="#f8fafc" />
                          )}

                          {/* Bar Pillar */}
                          <rect
                            x={barX}
                            y={barY}
                            width="26"
                            height={barH}
                            rx="6"
                            fill={isHovered ? 'url(#studyBarGradActive)' : 'url(#studyBarGrad)'}
                            className="transition-all duration-200"
                          />

                          {/* Top value */}
                          <text
                            x={barX + 13}
                            y={barY - 5}
                            fill={isHovered ? '#1e293b' : '#64748b'}
                            fontSize="9.5"
                            fontWeight="600"
                            textAnchor="middle"
                          >
                            {item.h}h
                          </text>

                          {/* Day Label */}
                          <text
                            x={barX + 13}
                            y="134"
                            fill={isHovered ? '#1f5eff' : '#64748b'}
                            fontWeight={isHovered ? '700' : '500'}
                            fontSize="10"
                            textAnchor="middle"
                          >
                            {item.d}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-[#5b6478]">
                  <span>{t('trainee.recordedHoursThisWeek')} <strong className="text-slate-800">{totalWeeklyHours} hrs</strong></span>
                  <span className="text-slate-500">{t('trainee.basedOnLoggedActivity')}</span>
                </div>
              </div>
            </div>
          );
        })()}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="p-5 sm:p-6 rounded-[14px] bg-white border border-[#e6e9f2] shadow-2xs">
          <h3 className="text-sm font-bold text-[#1c2333]">{t('trainee.availableCourses')}</h3>
          <p className="text-xs text-[#5b6478] mt-0.5">{t('trainee.publishedCoursesFromTeam')}</p>
          <div className="space-y-3 mt-4">
            {courses.filter((course) => !course.enrolled).slice(0, 2).map((course) => (
              <button key={course.id} type="button" onClick={() => { setSelectedCourseId(course.id); onSelectTab('course-catalog'); }} className="w-full text-left p-3.5 rounded-xl border border-[#e6e9f2] hover:border-blue-300 flex items-center justify-between gap-3">
                <span><strong className="block text-sm text-[#1c2333]">{course.title}</strong><span className="text-[11px] text-[#5b6478]">{course.subject} · {course.trainer}</span></span>
                <ArrowRight className="w-4 h-4 text-blue-600 shrink-0" />
              </button>
            ))}
            {!courses.some((course) => !course.enrolled) && <p className="text-xs text-slate-500">No available courses right now.</p>}
          </div>
          <button type="button" onClick={() => onSelectTab('course-catalog')} className="text-xs font-semibold text-[#1f5eff] mt-4">{t('trainee.exploreCourseCatalog')}</button>
        </section>
        <section className="p-5 sm:p-6 rounded-[14px] bg-white border border-[#e6e9f2] shadow-2xs">
          <h3 className="text-sm font-bold text-[#1c2333]">{t('trainee.availableMentors')}</h3>
          <p className="text-xs text-[#5b6478] mt-0.5">{t('trainee.mentorsManagedByTeam')}</p>
          <div className="space-y-3 mt-4">
            {mentors.slice(0, 2).map((mentor) => <div key={mentor.id} className="p-3.5 rounded-xl border border-[#e6e9f2]"><strong className="block text-sm text-[#1c2333]">{mentor.name}</strong><span className="text-[11px] text-[#5b6478]">{mentor.designation || mentor.specialization} · {mentor.domain || mentor.division || ''}</span></div>)}
            {!mentors.length && <p className="text-xs text-slate-500">{t('trainee.noMentorsAvailable')}</p>}
          </div>
          <button type="button" onClick={() => onSelectTab('mentors')} className="text-xs font-semibold text-[#1f5eff] mt-4">{t('trainee.exploreMentors')}</button>
        </section>
      </div>

      {/* Continue learning Table */}
      <div className="p-5 sm:p-6 rounded-[14px] bg-white border border-[#e6e9f2] shadow-2xs">
        <div className="mb-4">
          <h3 className="text-sm font-bold text-[#1c2333]">{t('trainee.continueLearning')}</h3>
          <p className="text-xs text-[#5b6478] mt-0.5">{t('trainee.pickUpWhereLeftOff')}</p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="text-[#5b6478] border-b border-slate-100 font-medium">
                <th className="pb-3 font-medium">{t('trainee.course')}</th>
                <th className="pb-3 font-medium">{t('trainee.nextModule')}</th>
                <th className="pb-3 font-medium">{t('trainee.progress')}</th>
                <th className="pb-3 font-medium">{t('trainee.deadline')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {courses.slice(0, 3).map((c) => {
                const initials = c.title
                  .split(' ')
                  .map((w) => w[0])
                  .filter(Boolean)
                  .slice(0, 2)
                  .join('')
                  .toUpperCase() || 'CC';

                return (
                  <tr
                    key={c.id}
                    onClick={() => {
                      setSelectedCourseId(c.id);
                      onSelectTab('course-player');
                    }}
                    className="hover:bg-slate-50/70 transition-colors cursor-pointer group"
                  >
                    <td className="py-3.5 pr-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 font-bold text-[11px] flex items-center justify-center shrink-0 border border-blue-200">
                          {initials}
                        </div>
                        <div>
                          <span className="font-bold text-[#1c2333] group-hover:text-blue-600 block">
                            {c.title}
                          </span>
                          <span className="text-[11px] text-[#5b6478]">{c.subject}</span>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-[#1c2333] font-medium">
                      {c.nextModule || 'M2 · Practice exercises'}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2.5 w-32">
                        <div className="flex-1 bg-slate-100 h-2 rounded-full overflow-hidden">
                          <div className="bg-[#1f5eff] h-2 rounded-full" style={{ width: `${c.progress}%` }} />
                        </div>
                        <span className="text-[11px] text-[#5b6478] font-semibold w-7">
                          {c.progress}%
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 pl-4 text-[#1c2333] font-medium">{c.deadline || '30 Nov'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Full Announcement Modal */}
      {announcementModalOpen && currentAnnouncement && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150">
            {currentAnnouncement.imageUrl && (
              <div className="relative aspect-[21/9] w-full overflow-hidden bg-slate-950">
                <img
                  src={currentAnnouncement.imageUrl}
                  alt={currentAnnouncement.title}
                  className="w-full h-full object-cover"
                />
              </div>
            )}
            <div className="p-5 sm:p-6">
              <div className="flex items-start justify-between">
                <div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#e8efff] text-[#1d4ed8]">
                    {currentAnnouncement.type?.toUpperCase() || 'ADMIN ANNOUNCEMENT'}
                  </span>
                  <h3 className="text-lg font-bold text-[#1c2333] mt-2">
                    {currentAnnouncement.title}
                  </h3>
                  <p className="text-xs text-[#5b6478] mt-0.5">
                    {currentAnnouncement.publishOn ? `Published ${currentAnnouncement.publishOn}` : currentAnnouncement.date} · IMD Training Directorate
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAnnouncementModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="mt-4 text-xs sm:text-sm text-slate-700 space-y-3 leading-relaxed border-t border-slate-100 pt-4">
                <p>{currentAnnouncement.message}</p>
                <div className="p-3 bg-blue-50/60 rounded-xl border border-blue-100 text-xs text-blue-900">
                  <span className="font-semibold block mb-0.5">Announcement</span>
                  Review the full notice from your administrator.
                </div>
              </div>

              <div className="mt-6 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAnnouncementModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-xs rounded-xl cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAnnouncementModalOpen(false);
                    onSelectTab('course-player');
                  }}
                  className="px-4 py-2 bg-[#1f5eff] hover:bg-blue-600 text-white font-semibold text-xs rounded-xl shadow-xs cursor-pointer"
                >
                  Open Course Player
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
