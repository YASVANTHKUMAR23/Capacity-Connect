import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Download,
  ChevronDown,
  Users,
  CheckCircle2,
  Target,
  Award,
  Building2,
} from 'lucide-react';
import { ScrollDrivenTable } from './ScrollDrivenTable';
import { useAdminData } from '../../context/AdminDataContext';
import { ParticipationBubbleChart } from './ParticipationBubbleChart';
import { CardSkeleton, ChartSkeleton } from '../common/Skeleton';
import {
  AdminAnalysisAnalytics,
  analyticsApi,
} from '../../services/analyticsApi';
import { triggerAnalyticsPdfDownload } from '../../utils/pdfExport';

interface AnalyticsPageProps {
  showToast: (msg: string) => void;
}

const formatPct = (val: number | null | undefined, emptyLabel = '—'): string => {
  if (val === null || val === undefined || Number.isNaN(val)) return emptyLabel;
  return `${val}%`;
};

export const AnalyticsPage: React.FC<AnalyticsPageProps> = ({ showToast }) => {
  const { subjectScores, isLoading: contextLoading } = useAdminData();
  const [timeframe, setTimeframe] = useState<string>('all');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [divisionId, setDivisionId] = useState<string>('');
  const [courseId, setCourseId] = useState<string>('');
  const [subject, setSubject] = useState<string>('');
  const [analysis, setAnalysis] = useState<AdminAnalysisAnalytics | null>(null);
  const [isFetching, setIsFetching] = useState<boolean>(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Monotonic sequence guard against out-of-order async responses
  const requestSeqRef = useRef(0);

  const loadAnalysis = useCallback(async () => {
    if (startDate && endDate && startDate > endDate) {
      setFetchError('Start date must be before or equal to end date.');
      setIsFetching(false);
      return;
    }

    const seq = ++requestSeqRef.current;
    setIsFetching(true);
    setFetchError(null);
    try {
      const data = await analyticsApi.getAdminAnalysis({
        timeframe: startDate || endDate ? 'custom' : timeframe,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        divisionId: divisionId || undefined,
        courseId: courseId || undefined,
        subject: subject || undefined,
      });
      if (seq === requestSeqRef.current) {
        setAnalysis(data);
      }
    } catch (err: any) {
      if (seq === requestSeqRef.current) {
        setFetchError(err?.message || 'Unable to load analytics report.');
      }
    } finally {
      if (seq === requestSeqRef.current) {
        setIsFetching(false);
      }
    }
  }, [timeframe, startDate, endDate, divisionId, courseId, subject]);

  useEffect(() => {
    void loadAnalysis();
  }, [loadAnalysis]);

  useEffect(() => {
    const handleRealtimeRefresh = () => {
      void loadAnalysis();
    };
    window.addEventListener('cc_analytics_updated', handleRealtimeRefresh);
    return () => {
      window.removeEventListener('cc_analytics_updated', handleRealtimeRefresh);
    };
  }, [loadAnalysis]);

  const handleExport = () => {
    if (!analysis) {
      showToast('Analytics data is still loading.');
      return;
    }
    const divisionName = analysis.filterOptions.divisions.find((d) => d.id === divisionId)?.name;
    const courseName = analysis.filterOptions.courses.find((c) => c.id === courseId)?.title;
    const filename = triggerAnalyticsPdfDownload(analysis, { divisionName, courseName });
    showToast(`Downloaded PDF analytics report: ${filename}`);
  };

  if ((contextLoading || isFetching) && !analysis) {
    return (
      <div className="w-full max-w-full min-w-0 space-y-4 sm:space-y-6">
        <div className="flex justify-between items-center">
          <div className="h-7 w-36 bg-slate-200/80 rounded-xl animate-pulse" />
          <div className="h-9 w-28 bg-slate-200/80 rounded-xl animate-pulse" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <ChartSkeleton className="lg:col-span-7" />
          <ChartSkeleton className="lg:col-span-5" />
        </div>
      </div>
    );
  }

  const kpis = analysis?.kpis;
  const monthlySeries = analysis?.monthlyEnrollments || [];
  const assessmentOutcomes = analysis?.assessmentOutcomes;
  const heatmap = analysis?.participationHeatmap;
  const coursePerformance = analysis?.coursePerformance || [];
  const divisionAnalysis = analysis?.divisionAnalysis || [];
  const priorityHubs = analysis?.priorityHubs || [];
  const filterOptions = analysis?.filterOptions || { divisions: [], courses: [], subjects: [] };

  const rawMax = Math.max(
    1,
    ...monthlySeries.map((m) => Math.max(m.enrollments, m.completions)),
  );
  const maxAxisVal = Math.max(10, Math.ceil(rawMax / 5) * 5);
  const yTicks = [
    maxAxisVal,
    Math.round(maxAxisVal * 0.75),
    Math.round(maxAxisVal * 0.5),
    Math.round(maxAxisVal * 0.25),
    0,
  ];
  const chartHeight = 160;
  const xStep = monthlySeries.length > 1 ? 440 / (monthlySeries.length - 1) : 90;

  const compCoords = monthlySeries.map((m, i) => {
    const x = 30 + i * xStep;
    const y = Math.round(chartHeight - (m.completions / maxAxisVal) * 125 - 15);
    return { x, y, val: m.completions };
  });

  const enrCoords = monthlySeries.map((m, i) => {
    const x = 30 + i * xStep;
    const y = Math.round(chartHeight - (m.enrollments / maxAxisVal) * 125 - 15);
    return { x, y, val: m.enrollments };
  });

  const compPolyline = compCoords.map((c) => `${c.x},${c.y}`).join(' ');
  const enrPolyline = enrCoords.map((c) => `${c.x},${c.y}`).join(' ');

  const visibleSubjectScores = subject
    ? subjectScores.filter((s) => s.subject.toLowerCase() === subject.toLowerCase())
    : subjectScores;

  const totalOutcomeCount =
    (assessmentOutcomes?.passedCount || 0) +
    (assessmentOutcomes?.retakeNeededCount || 0) +
    (assessmentOutcomes?.notAttemptedCount || 0);
  const passedArc = ((assessmentOutcomes?.passedPercent ?? 0) / 100) * 326;
  const retakeArc = ((assessmentOutcomes?.retakeNeededPercent ?? 0) / 100) * 326;

  return (
    <div className="w-full max-w-full min-w-0 space-y-4 sm:space-y-6">
      {/* Top Filter and Action Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <select
              aria-label="Filter timeframe"
              value={startDate || endDate ? 'custom' : timeframe}
              onChange={(e) => {
                const next = e.target.value;
                setTimeframe(next);
                if (next !== 'custom') {
                  setStartDate('');
                  setEndDate('');
                }
              }}
              className="appearance-none bg-white border border-slate-200/90 rounded-xl px-3.5 py-2 pr-8 text-xs font-semibold text-slate-800 shadow-2xs focus:outline-hidden cursor-pointer"
            >
              <option value="all">All time</option>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="90d">Last 90 days</option>
              <option value="6m">Last 6 months</option>
              <option value="1y">This year</option>
              {(startDate || endDate) && <option value="custom">Custom range</option>}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          <div className="flex items-center gap-1.5">
            <input
              aria-label="Start date"
              type="date"
              value={startDate}
              max={endDate || undefined}
              onChange={(e) => {
                setStartDate(e.target.value);
                if (e.target.value) setTimeframe('custom');
              }}
              className="bg-white border border-slate-200/90 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-2xs focus:outline-hidden"
            />
            <span className="text-xs text-slate-400">to</span>
            <input
              aria-label="End date"
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => {
                setEndDate(e.target.value);
                if (e.target.value) setTimeframe('custom');
              }}
              className="bg-white border border-slate-200/90 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-2xs focus:outline-hidden"
            />
            {(startDate || endDate) && (
              <button
                type="button"
                onClick={() => {
                  setStartDate('');
                  setEndDate('');
                  setTimeframe('all');
                }}
                className="text-xs text-slate-500 hover:text-slate-800 px-2 py-1 rounded-lg border border-slate-200 bg-white cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          <div className="relative">
            <select
              aria-label="Filter division"
              value={divisionId}
              onChange={(e) => setDivisionId(e.target.value)}
              className="appearance-none bg-white border border-slate-200/90 rounded-xl px-3.5 py-2 pr-8 text-xs font-semibold text-slate-800 shadow-2xs focus:outline-hidden cursor-pointer"
            >
              <option value="">All divisions</option>
              {filterOptions.divisions.map((div) => (
                <option key={div.id} value={div.id}>
                  {div.name}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          <div className="relative">
            <select
              aria-label="Filter course"
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
              className="appearance-none bg-white border border-slate-200/90 rounded-xl px-3.5 py-2 pr-8 text-xs font-semibold text-slate-800 shadow-2xs focus:outline-hidden cursor-pointer"
            >
              <option value="">All courses</option>
              {filterOptions.courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          <div className="relative">
            <select
              aria-label="Filter subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="appearance-none bg-white border border-slate-200/90 rounded-xl px-3.5 py-2 pr-8 text-xs font-semibold text-slate-800 shadow-2xs focus:outline-hidden cursor-pointer"
            >
              <option value="">All subjects</option>
              {filterOptions.subjects.map((subjName) => (
                <option key={subjName} value={subjName}>
                  {subjName}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>

        <button
          type="button"
          onClick={handleExport}
          disabled={!analysis || isFetching}
          className="flex items-center gap-2 bg-white hover:bg-slate-50 disabled:opacity-50 border border-slate-200/90 text-slate-800 px-4 py-2 rounded-xl text-xs font-semibold shadow-2xs transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export PDF</span>
        </button>
      </div>

      {fetchError && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center justify-between gap-3">
          <span>{fetchError}</span>
          <button
            type="button"
            onClick={() => void loadAnalysis()}
            className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* 4 Top KPI Cards computed directly from centralized analytics-engine */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <span className="text-[13px] sm:text-[14px] text-slate-500 font-normal">Total Enrollments</span>
            <div className="w-[40px] h-[40px] rounded-xl bg-pink-50 text-pink-600 flex items-center justify-center shrink-0">
              <Users className="w-[26px] h-[26px]" />
            </div>
          </div>
          <div className="my-2">
            <div className="text-[32px] sm:text-[36px] font-semibold text-slate-900 tracking-tight leading-none">
              {(kpis?.totalEnrollments ?? 0).toLocaleString()}
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-slate-500 font-medium">{kpis?.activeLearners ?? 0} active learners</span>
            <span className="text-slate-400 font-normal">· {kpis?.enrollmentTrend.label || 'Filtered view'}</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <span className="text-[13px] sm:text-[14px] text-slate-500 font-normal">Completion Rate</span>
            <div className="w-[40px] h-[40px] rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-[26px] h-[26px]" />
            </div>
          </div>
          <div className="my-2">
            <div className="text-[32px] sm:text-[36px] font-semibold text-slate-900 tracking-tight leading-none">
              {formatPct(kpis?.completionRate, '—')}
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-slate-500 font-medium">
              {kpis?.completedEnrollments ?? 0} completed
            </span>
            <span className="text-slate-400 font-normal">· {kpis?.completionTrend.label || 'Active enrollments'}</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <span className="text-[13px] sm:text-[14px] text-slate-500 font-normal">Avg. Assessment Score</span>
            <div className="w-[40px] h-[40px] rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <Target className="w-[26px] h-[26px]" />
            </div>
          </div>
          <div className="my-2">
            <div className="text-[32px] sm:text-[36px] font-semibold text-slate-900 tracking-tight leading-none">
              {formatPct(kpis?.avgAssessmentScore, '—')}
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-slate-500 font-medium">
              Pass rate: {formatPct(kpis?.assessmentPassRate, 'No attempts')}
            </span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <span className="text-[13px] sm:text-[14px] text-slate-500 font-normal">Certificates Issued</span>
            <div className="w-[40px] h-[40px] rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
              <Award className="w-[26px] h-[26px]" />
            </div>
          </div>
          <div className="my-2">
            <div className="text-[32px] sm:text-[36px] font-semibold text-slate-900 tracking-tight leading-none">
              {(kpis?.certificatesIssued ?? 0).toLocaleString()}
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-slate-500 font-medium">{kpis?.activeTrainers ?? 0} active trainers</span>
            <span className="text-slate-400 font-normal">verified</span>
          </div>
        </div>
      </div>

      {/* Middle Row: Line Chart + Bar Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <h3 className="font-bold text-slate-900 text-sm">Enrollments and completions</h3>
              <div className="flex items-center gap-3 text-[11px]">
                <span className="inline-flex items-center gap-1 text-slate-600 font-medium">
                  <span className="w-2.5 h-0.5 bg-blue-600 rounded-full" />
                  Enrollments
                </span>
                <span className="inline-flex items-center gap-1 text-slate-500 font-medium">
                  <span className="w-2.5 h-0.5 bg-blue-300 rounded-full" />
                  Completions
                </span>
              </div>
            </div>
            <span className="text-[11px] text-slate-400 font-medium">Monthly</span>
          </div>

          <div className="h-56 relative pt-4 flex flex-col justify-between">
            {yTicks.map((tick, idx) => (
              <div
                key={`${tick}-${idx}`}
                className="border-b border-slate-100 text-[10px] text-slate-400 leading-none pb-0.5"
              >
                {tick}
              </div>
            ))}

            <svg className="w-full h-44 overflow-visible absolute inset-x-0 top-4 z-10" viewBox="0 0 500 160">
              {compCoords.length > 0 && (
                <polyline
                  fill="none"
                  stroke="#bfdbfe"
                  strokeWidth="2.5"
                  points={compPolyline}
                />
              )}
              {compCoords.map((c, i) => (
                <circle
                  key={`comp-${i}`}
                  cx={c.x}
                  cy={c.y}
                  r="3.5"
                  fill="#ffffff"
                  stroke="#93c5fd"
                  strokeWidth="2"
                />
              ))}

              {enrCoords.length > 0 && (
                <polyline
                  fill="none"
                  stroke="#2563eb"
                  strokeWidth="2.5"
                  points={enrPolyline}
                />
              )}
              {enrCoords.map((c, i) => (
                <circle
                  key={`enr-${i}`}
                  cx={c.x}
                  cy={c.y}
                  r="4"
                  fill="#ffffff"
                  stroke="#2563eb"
                  strokeWidth="2"
                />
              ))}
            </svg>

            <div className="flex justify-between px-4 text-xs text-slate-400 font-medium mt-2">
              {monthlySeries.map((m, idx) => (
                <span key={`${m.month}-${m.year}-${idx}`}>{m.month}</span>
              ))}
            </div>
          </div>
        </div>

        {/* Average score by subject (5 cols) */}
        <div className="lg:col-span-5 bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-slate-900 text-sm">Average score by subject</h3>
            <span className="text-[11px] text-slate-400 font-medium">Percent</span>
          </div>

          {visibleSubjectScores.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-400">
              No subject score data available
            </div>
          ) : (
            <div className="w-full overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-slate-200 scrollbar-track-transparent">
              <div
                className="h-56 flex items-end px-2 pt-6 min-w-full"
                style={{
                  gap: '16px',
                  justifyContent: visibleSubjectScores.length <= 4 ? 'space-around' : 'flex-start',
                }}
              >
                {visibleSubjectScores.map((subj) => {
                  const barHeight = Math.max(16, Math.min(144, Math.round((subj.score / 100) * 144)));
                  return (
                    <div
                      key={subj.subject}
                      className="flex flex-col items-center group relative shrink-0"
                      style={{ width: '72px' }}
                    >
                      <div className="h-36 w-full flex items-end justify-center">
                        <div
                          className="w-8 sm:w-9 bg-blue-600 rounded-t-lg transition-all duration-300 group-hover:bg-blue-700 cursor-pointer shadow-2xs"
                          style={{ height: `${barHeight}px` }}
                          title={`${subj.subject}: ${subj.score}%`}
                        />
                      </div>
                      <div className="absolute top-2 opacity-0 group-hover:opacity-100 transition-opacity bg-slate-900 text-white text-[10px] font-semibold px-2 py-0.5 rounded shadow-md pointer-events-none whitespace-nowrap z-20">
                        {subj.score}%
                      </div>
                      <div className="mt-2 w-full text-center px-0.5">
                        <span
                          className="text-[11px] text-slate-500 font-medium leading-tight block break-words line-clamp-2"
                          title={subj.subject}
                        >
                          {subj.subject}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Charts Row: Real Assessment outcomes + Real Participation Heatmap */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs">
          <h3 className="font-bold text-slate-900 text-sm mb-4">Assessment outcomes</h3>

          {!assessmentOutcomes || totalOutcomeCount === 0 ? (
            <div className="h-40 flex items-center justify-center text-xs text-slate-400">
              No assessment attempts recorded for these filters
            </div>
          ) : (
            <div className="flex items-center justify-between gap-4">
              <div className="relative w-36 h-36 flex items-center justify-center shrink-0">
                <svg className="w-36 h-36 transform -rotate-90">
                  <circle
                    cx="72"
                    cy="72"
                    r="52"
                    stroke="#e2e8f0"
                    strokeWidth="12"
                    fill="transparent"
                  />
                  {retakeArc > 0 && (
                    <circle
                      cx="72"
                      cy="72"
                      r="52"
                      stroke="#93c5fd"
                      strokeWidth="12"
                      fill="transparent"
                      strokeDasharray={326}
                      strokeDashoffset={326 - (passedArc + retakeArc)}
                    />
                  )}
                  {passedArc > 0 && (
                    <circle
                      cx="72"
                      cy="72"
                      r="52"
                      stroke="#2563eb"
                      strokeWidth="12"
                      fill="transparent"
                      strokeDasharray={326}
                      strokeDashoffset={326 - passedArc}
                    />
                  )}
                </svg>
                <div className="absolute text-center">
                  <span className="text-xl font-bold text-slate-900">
                    {totalOutcomeCount.toLocaleString()}
                  </span>
                  <span className="block text-[10px] text-slate-400">records</span>
                </div>
              </div>

              <div className="space-y-3 text-xs w-full">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-slate-600 font-medium">
                    <span className="w-2 h-2 rounded-full bg-blue-600" />
                    Passed ({assessmentOutcomes.passedCount})
                  </span>
                  <span className="font-bold text-slate-900">
                    {formatPct(assessmentOutcomes.passedPercent)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-slate-600 font-medium">
                    <span className="w-2 h-2 rounded-full bg-blue-300" />
                    Retake needed ({assessmentOutcomes.retakeNeededCount})
                  </span>
                  <span className="font-bold text-slate-900">
                    {formatPct(assessmentOutcomes.retakeNeededPercent)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-slate-600 font-medium">
                    <span className="w-2 h-2 rounded-full bg-slate-200" />
                    Not attempted ({assessmentOutcomes.notAttemptedCount})
                  </span>
                  <span className="font-bold text-slate-900">
                    {formatPct(assessmentOutcomes.notAttemptedPercent)}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-7 bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-slate-900 text-sm">Participation by day and week</h3>
            <span className="text-[11px] text-slate-400 font-medium">
              {heatmap ? `${heatmap.totalInteractions} learning activities (${heatmap.weeks.length} weeks)` : 'Recent weeks'}
            </span>
          </div>

          {!heatmap || heatmap.totalInteractions === 0 ? (
            <div className="h-40 flex items-center justify-center text-xs text-slate-400">
              No participation activity recorded in this window
            </div>
          ) : (
            <div className="space-y-1.5 text-[10px] text-slate-400">
              {heatmap.days.map((day, dayIdx) => (
                <div key={day} className="flex items-center gap-2">
                  <span className="w-7 font-medium">{day}</span>
                  <div
                    className="flex-1 grid gap-1"
                    style={{ gridTemplateColumns: `repeat(${heatmap.weeks.length}, minmax(0, 1fr))` }}
                  >
                    {heatmap.weeks.map((weekLabel, weekIdx) => {
                      const cell = heatmap.cells.find(
                        (c) => c.dayIndex === dayIdx && c.weekIndex === weekIdx,
                      );
                      const intensity = cell?.intensity ?? 0;
                      const count = cell?.count ?? 0;
                      return (
                        <div
                          key={`${day}-${weekLabel}`}
                          title={`${day} ${weekLabel}: ${count} activity events`}
                          className={`h-4 rounded-xs flex items-center justify-center text-[9px] font-semibold ${
                            intensity === 3
                              ? 'bg-blue-600 text-white'
                              : intensity === 2
                                ? 'bg-blue-400/80 text-white'
                                : intensity === 1
                                  ? 'bg-blue-200 text-blue-900'
                                  : 'bg-slate-100 text-slate-400'
                          }`}
                        >
                          {count > 0 ? count : ''}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
              <div className="flex items-center gap-2 pt-1 text-[10px] text-slate-400">
                <span className="w-7" />
                <div
                  className="flex-1 grid gap-1 text-center font-medium"
                  style={{ gridTemplateColumns: `repeat(${heatmap.weeks.length}, minmax(0, 1fr))` }}
                >
                  {heatmap.weeks.map((w, idx) => (
                    <span key={w} className="truncate">{idx % 2 === 0 ? w : ''}</span>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Course Detail Analytics Table */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400 font-semibold">
                <th className="pb-3.5 font-medium">Course</th>
                <th className="pb-3.5 font-medium">Enrolled</th>
                <th className="pb-3.5 font-medium">Completion</th>
                <th className="pb-3.5 font-medium">Avg. score</th>
                <th className="pb-3.5 font-medium">Completed</th>
                <th className="pb-3.5 font-medium">Participation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {coursePerformance.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No course metrics available for the active filter selection.
                  </td>
                </tr>
              ) : (
                coursePerformance.map((c) => (
                  <tr key={c.courseId} className="hover:bg-slate-50/50">
                    <td className="py-3.5 font-semibold text-slate-900">{c.title}</td>
                    <td className="py-3.5 text-slate-700 font-medium">{c.enrollments}</td>
                    <td className="py-3.5">
                      {c.completionRate === null ? (
                        <span className="text-slate-400">—</span>
                      ) : (
                        <div className="flex items-center gap-2">
                          <div className="w-16 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div className="h-full bg-blue-600" style={{ width: `${c.completionRate}%` }} />
                          </div>
                          <span className="text-slate-500 font-medium">{c.completionRate}%</span>
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 text-slate-700 font-medium">
                      {formatPct(c.avgScore)}
                    </td>
                    <td className="py-3.5 text-slate-700 font-medium">{c.completed}</td>
                    <td className="py-3.5">
                      {c.participationRate === null ? (
                        <span className="text-slate-400">—</span>
                      ) : (
                        <div className="flex items-center gap-2">
                          <div className="w-16 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div className="h-full bg-blue-600" style={{ width: `${c.participationRate}%` }} />
                          </div>
                          <span className="text-slate-500 font-medium">{c.participationRate}%</span>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Participation by Division */}
      <div id="participation-by-division" className="w-full max-w-full min-w-0 bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs space-y-4 sm:space-y-6 overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center">
                <Building2 className="w-4 h-4" />
              </div>
              <h2 className="text-lg font-bold text-slate-900 tracking-tight">
                Participation by Division
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Multi-angle demographic distribution, training velocity, and competency completion across all meteorological divisions.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-blue-50 text-blue-700 self-start sm:self-auto">
            <span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse" />
            <span>{divisionAnalysis.length} Regional Divisions Active</span>
          </span>
        </div>

        <div className="bg-slate-50/70 rounded-2xl p-4 sm:p-6 border border-slate-200/80">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 tracking-tight">
                Division Trainee Density & Regional Cluster
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Proportional overlapping distribution. Bubble area scales with active division participation.
              </p>
            </div>
          </div>

          <div className="max-w-[420px] mx-auto py-2">
            <ParticipationBubbleChart data={divisionAnalysis} />
          </div>
        </div>

        {/* Top Priority Divisions Ranked by Completion */}
        <div>
          <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">
            Top Performing Divisions
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {priorityHubs.map((divItem) => {
              const totalDivTrainees = divisionAnalysis.reduce((acc, d) => acc + d.count, 0);
              const natShare = totalDivTrainees > 0 ? Math.round((divItem.count / totalDivTrainees) * 100) : 0;

              return (
                <div key={divItem.id} className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/60 hover:bg-white hover:shadow-xs transition-all">
                  <div className="flex items-center justify-between text-xs mb-2">
                    <span className="font-bold text-slate-900">{divItem.name}</span>
                    <span className={`text-[11px] font-semibold px-1.5 py-0.5 rounded ${divItem.isPositive ? 'text-emerald-600 bg-emerald-50' : 'text-rose-600 bg-rose-50'}`}>
                      {divItem.change}
                    </span>
                  </div>
                  <div className="text-2xl font-bold text-slate-900 tabular-nums">{divItem.count}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{natShare}% national share</div>
                  <div className="mt-3 w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${divItem.completionRate ?? 0}%`, backgroundColor: divItem.color }}
                    />
                  </div>
                  <div className="flex justify-between text-[10px] text-slate-500 mt-1.5">
                    <span>Completion: {formatPct(divItem.completionRate)}</span>
                    <span>Avg score: {formatPct(divItem.avgScore)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Detailed Comparative Table */}
        <div className="w-full max-w-full min-w-0 overflow-hidden">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-bold text-slate-900 text-sm">
              Complete Division Metrics & Competency Fulfillment
            </h3>
            <span className="text-xs text-slate-400 font-medium">
              {analysis ? `Updated ${new Date(analysis.generatedAt).toLocaleTimeString()}` : 'Live'}
            </span>
          </div>

          <ScrollDrivenTable minWidth="min-w-[940px]">
            <table className="w-full text-left text-xs min-w-[940px]">
              <thead>
                <tr className="border-b border-slate-100 text-slate-400 font-semibold">
                  <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[220px]">Division</th>
                  <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[100px]">Zone</th>
                  <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[130px]">Trainees</th>
                  <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[90px]">Trend</th>
                  <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[170px]">Completion Rate</th>
                  <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[100px]">Avg Score</th>
                  <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[140px]">Completed Enrollments</th>
                  <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[110px]">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {divisionAnalysis.map((d) => {
                  const statusStr =
                    d.completionRate === null
                      ? 'No Data'
                      : d.completionRate >= 70
                        ? 'On Track'
                        : 'Attention';

                  return (
                    <tr key={d.id} className="hover:bg-slate-50/50">
                      <td className="py-4 px-5 sm:px-6 whitespace-nowrap font-semibold text-slate-900 flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: d.color }} />
                        {d.name}
                      </td>
                      <td className="py-4 px-5 sm:px-6 whitespace-nowrap text-slate-600 font-medium">{d.zone}</td>
                      <td className="py-4 px-5 sm:px-6 whitespace-nowrap text-slate-900 font-bold tabular-nums">{d.count}</td>
                      <td className={`py-4 px-5 sm:px-6 whitespace-nowrap font-semibold ${d.isPositive ? 'text-emerald-600' : 'text-rose-600'}`}>
                        {d.change}
                      </td>
                      <td className="py-4 px-5 sm:px-6 whitespace-nowrap">
                        {d.completionRate === null ? (
                          <span className="text-slate-400">No enrollments</span>
                        ) : (
                          <div className="flex items-center gap-2">
                            <div className="w-16 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                              <div className="h-full bg-blue-600" style={{ width: `${d.completionRate}%` }} />
                            </div>
                            <span className="text-slate-600 font-semibold">{d.completionRate}%</span>
                          </div>
                        )}
                      </td>
                      <td className="py-4 px-5 sm:px-6 whitespace-nowrap text-slate-700 font-medium">
                        {formatPct(d.avgScore)}
                      </td>
                      <td className="py-4 px-5 sm:px-6 whitespace-nowrap text-slate-700 font-medium">{d.completions}</td>
                      <td className="py-4 px-5 sm:px-6 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full ${
                          statusStr === 'On Track'
                            ? 'text-emerald-700 bg-emerald-50'
                            : statusStr === 'Attention'
                              ? 'text-amber-700 bg-amber-50'
                              : 'text-slate-600 bg-slate-100'
                        }`}>
                          {statusStr}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </ScrollDrivenTable>
        </div>
      </div>
    </div>
  );
};
