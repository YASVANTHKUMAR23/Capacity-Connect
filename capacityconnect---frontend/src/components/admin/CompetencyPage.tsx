import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Target,
  X,
  LayoutGrid,
  Award,
  Search,
  RefreshCw,
  ArrowUpDown,
  UserPlus,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { ScrollDrivenTable } from './ScrollDrivenTable';
import { CardSkeleton, TableSkeleton } from '../common/Skeleton';
import { AdminCompetencyOverview, competencyApi } from '../../services/competencyApi';

const PAGE_SIZE = 8;

export const CompetencyPage: React.FC = () => {
  const [overview, setOverview] = useState<AdminCompetencyOverview | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isRecalculating, setIsRecalculating] = useState(false);

  // Table state
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [sortBy, setSortBy] = useState<'subject' | 'averageLevel' | 'traineesMapped' | 'gapStatus'>('subject');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);

  // Allocation modal state
  const [isAllocateOpen, setIsAllocateOpen] = useState(false);
  const [allocTraineeId, setAllocTraineeId] = useState('');
  const [allocTrainerId, setAllocTrainerId] = useState('');
  const [allocSubject, setAllocSubject] = useState('');
  const [allocOverrideReason, setAllocOverrideReason] = useState('');
  const [allocMessage, setAllocMessage] = useState<string | null>(null);
  const [isAllocating, setIsAllocating] = useState(false);

  const loadOverview = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await competencyApi.getAdminOverview();
      setOverview(data);
    } catch (err: any) {
      setError(err?.message || 'Failed to load competency overview.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleRecalculate = async () => {
    if (isRecalculating) return;
    setIsRecalculating(true);
    try {
      await competencyApi.recalculateAll();
      await loadOverview();
    } catch (err: any) {
      setError(err?.message || 'Failed to recalculate competency metrics.');
    } finally {
      setIsRecalculating(false);
    }
  };

  const handleAllocateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allocTraineeId || !allocSubject || isAllocating) return;
    setIsAllocating(true);
    setAllocMessage(null);
    try {
      await competencyApi.allocateTrainer({
        traineeId: allocTraineeId,
        trainerId: allocTrainerId || null,
        subject: allocSubject,
        overrideReason: allocOverrideReason.trim() || undefined,
      });
      await loadOverview();
      setIsAllocateOpen(false);
      setAllocTraineeId('');
      setAllocTrainerId('');
      setAllocSubject('');
      setAllocOverrideReason('');
    } catch (err: any) {
      setAllocMessage(err?.message || 'Unable to allocate trainer.');
    } finally {
      setIsAllocating(false);
    }
  };

  const subjects = overview?.subjectBreakdown || [];
  const categories = useMemo(
    () => ['All', ...Array.from(new Set(subjects.map((s) => s.category).filter(Boolean)))],
    [subjects],
  );

  const filteredSortedSubjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = subjects.filter((s) => {
      const matchesCat = categoryFilter === 'All' || s.category === categoryFilter;
      const matchesQuery =
        !q ||
        s.subject.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.recommendation.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });

    const gapOrder: Record<string, number> = { Major: 0, Minor: 1, 'Insufficient Data': 2, None: 3 };
    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'subject') cmp = a.subject.localeCompare(b.subject);
      else if (sortBy === 'traineesMapped') cmp = a.traineesMapped - b.traineesMapped;
      else if (sortBy === 'averageLevel') cmp = (a.averageLevel ?? -1) - (b.averageLevel ?? -1);
      else if (sortBy === 'gapStatus') cmp = (gapOrder[a.gapStatus] ?? 9) - (gapOrder[b.gapStatus] ?? 9);
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [subjects, categoryFilter, searchQuery, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredSortedSubjects.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedSubjects = filteredSortedSubjects.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  const toggleSort = (col: typeof sortBy) => {
    if (sortBy === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortBy(col);
      setSortDir('asc');
    }
    setPage(1);
  };

  if (isLoading) {
    return (
      <div className="w-full max-w-full min-w-0 space-y-4 sm:space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
        <TableSkeleton rows={6} cols={6} />
      </div>
    );
  }

  if (error || !overview) {
    return (
      <div className="bg-white rounded-2xl p-8 border border-rose-200 text-center space-y-3">
        <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
        <p className="text-sm font-semibold text-slate-900">{error || 'Competency overview unavailable.'}</p>
        <button
          type="button"
          onClick={() => void loadOverview()}
          className="px-4 py-2 bg-blue-600 text-white text-xs font-semibold rounded-xl cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  const { kpis, organizationalMetrics, gapDistribution } = overview;
  const circumference = 2 * Math.PI * 52; // ~326.73
  const meetsLen = (circumference * gapDistribution.meetsTargetPct) / 100;
  const minorLen = (circumference * gapDistribution.minorGapPct) / 100;
  const majorLen = (circumference * gapDistribution.majorGapPct) / 100;

  return (
    <div className="w-full max-w-full min-w-0 space-y-4 sm:space-y-6">
      {/* Page Heading */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Competency</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Skill gaps, trainer coverage and capacity building progress.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setAllocSubject(subjects[0]?.subject || '');
              setAllocTraineeId(overview.traineesList[0]?.id || '');
              setAllocTrainerId(overview.trainerCapacities[0]?.trainerId || '');
              setAllocMessage(null);
              setIsAllocateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:border-blue-300 text-xs font-semibold text-slate-700 hover:text-blue-700 cursor-pointer shadow-2xs"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Allocate Trainer</span>
          </button>
          <button
            type="button"
            disabled={isRecalculating}
            onClick={() => void handleRecalculate()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer shadow-2xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRecalculating ? 'animate-spin' : ''}`} />
            <span>{isRecalculating ? 'Recalculating...' : 'Recalculate'}</span>
          </button>
        </div>
      </div>

      {/* 4 Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <span className="text-[13px] sm:text-[14px] text-slate-500 font-normal">Organizational Capacity</span>
            <div className="w-[40px] h-[40px] rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <Target className="w-[24px] h-[24px]" />
            </div>
          </div>
          <div className="my-2">
            <div className="text-[32px] sm:text-[36px] font-semibold text-slate-900 tracking-tight leading-none">
              {kpis.organizationalCapacity}%
            </div>
          </div>
          <div className="text-xs text-slate-400 font-normal">
            across {kpis.domainsCovered} competency domains
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <span className="text-[13px] sm:text-[14px] text-slate-500 font-normal">Skill Gaps Open</span>
            <div className="w-[40px] h-[40px] rounded-xl bg-pink-50 text-pink-600 flex items-center justify-center shrink-0">
              <X className="w-[24px] h-[24px]" />
            </div>
          </div>
          <div className="my-2">
            <div className="text-[32px] sm:text-[36px] font-semibold text-slate-900 tracking-tight leading-none">
              {kpis.skillGapsOpen}
            </div>
          </div>
          <div className="text-xs text-slate-400 font-normal">
            {kpis.subjectsOnTarget} domains meet 80% target
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <span className="text-[13px] sm:text-[14px] text-slate-500 font-normal">Subjects With Trainer</span>
            <div className="w-[40px] h-[40px] rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <LayoutGrid className="w-[24px] h-[24px]" />
            </div>
          </div>
          <div className="my-2">
            <div className="text-[32px] sm:text-[36px] font-semibold text-slate-900 tracking-tight leading-none">
              {kpis.subjectsWithTrainer} <span className="text-sm font-normal text-slate-400">/ {kpis.totalSubjectsEvaluated}</span>
            </div>
          </div>
          <div className="text-xs text-slate-400 font-normal">
            {kpis.activeTrainersCount} active trainers in service
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <span className="text-[13px] sm:text-[14px] text-slate-500 font-normal">Trainees Assessed</span>
            <div className="w-[40px] h-[40px] rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
              <Award className="w-[24px] h-[24px]" />
            </div>
          </div>
          <div className="my-2">
            <div className="text-[32px] sm:text-[36px] font-semibold text-slate-900 tracking-tight leading-none">
              {kpis.traineesAssessed}
            </div>
          </div>
          <div className="text-xs text-slate-400 font-normal">
            {kpis.assessedPercentage}% of {kpis.totalEligibleTrainees} eligible · {kpis.insufficientDataTrainees} unassessed
          </div>
        </div>
      </div>

      {/* Organizational Overview Metrics Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
        <div className="bg-white rounded-xl p-3.5 border border-slate-200/80 text-xs">
          <span className="text-slate-400 block">Trainers Evaluated</span>
          <span className="text-base font-bold text-slate-900 mt-0.5 block">
            {organizationalMetrics.totalTrainersEvaluated}
          </span>
          <span className="text-[11px] text-slate-500">Avg Info: {organizationalMetrics.avgTrainerInformationScore}%</span>
        </div>
        <div className="bg-white rounded-xl p-3.5 border border-slate-200/80 text-xs">
          <span className="text-slate-400 block">Trainer Feedback Avg</span>
          <span className="text-base font-bold text-slate-900 mt-0.5 block">
            {organizationalMetrics.avgTrainerFeedbackScore !== null
              ? `${organizationalMetrics.avgTrainerFeedbackScore}%`
              : 'Insufficient'}
          </span>
          <span className="text-[11px] text-slate-500">Coverage: {organizationalMetrics.feedbackCoveragePct}%</span>
        </div>
        <div className="bg-white rounded-xl p-3.5 border border-slate-200/80 text-xs">
          <span className="text-slate-400 block">Active Assignments</span>
          <span className="text-base font-bold text-slate-900 mt-0.5 block">
            {organizationalMetrics.totalActiveAssignments}
          </span>
          <span className="text-[11px] text-slate-500">{organizationalMetrics.traineesAwaitingAllocation} awaiting</span>
        </div>
        <div className="bg-white rounded-xl p-3.5 border border-slate-200/80 text-xs">
          <span className="text-slate-400 block">Capacity Utilization</span>
          <span className="text-base font-bold text-slate-900 mt-0.5 block">
            {organizationalMetrics.trainerCapacityUtilizationPct}%
          </span>
          <span className="text-[11px] text-slate-500">{organizationalMetrics.trainersAtMaxCapacity} at max (20)</span>
        </div>
        <div className="bg-white rounded-xl p-3.5 border border-slate-200/80 text-xs">
          <span className="text-slate-400 block">Trainer Shortages</span>
          <span className="text-base font-bold text-slate-900 mt-0.5 block">
            {organizationalMetrics.subjectsWithTrainerShortage}
          </span>
          <span className="text-[11px] text-slate-500">subjects needing coverage</span>
        </div>
        <div className="bg-white rounded-xl p-3.5 border border-slate-200/80 text-xs">
          <span className="text-slate-400 block">Activity Completion</span>
          <span className="text-base font-bold text-slate-900 mt-0.5 block">
            {organizationalMetrics.learningActivityCompletionRate}%
          </span>
          <span className="text-[11px] text-slate-500">assigned activities</span>
        </div>
      </div>

      {/* Middle Row: Competency by subject + Skill gap donut */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between mb-5">
            <h3 className="font-bold text-slate-900 text-sm">Competency level by subject</h3>
            <div className="flex items-center gap-4 text-xs font-medium text-slate-500">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                Current
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-1.5 h-3 bg-slate-900 rounded-xs" />
                Target
              </span>
            </div>
          </div>

          {subjects.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              No subject competency records available yet.
            </div>
          ) : (
            <div className="space-y-4 text-xs">
              {subjects.slice(0, 8).map((comp) => {
                const isUnmeasured = comp.averageLevel === null;
                const currentScore = comp.averageLevel ?? 0;

                return (
                  <div key={comp.id} className="flex items-center justify-between gap-4">
                    <span className="w-44 font-medium text-slate-700 truncate">{comp.subject}</span>
                    <div className="flex-1 relative h-3 bg-slate-100 rounded-full">
                      {!isUnmeasured && (
                        <div
                          className="h-full bg-blue-600 rounded-full transition-all duration-300"
                          style={{ width: `${Math.min(100, currentScore)}%` }}
                        />
                      )}
                      <div
                        className="absolute top-1/2 -translate-y-1/2 w-0.5 h-4 bg-slate-900 z-10"
                        style={{ left: `${Math.min(100, comp.targetScore)}%` }}
                        title={`Target: ${comp.targetScore}%`}
                      />
                    </div>
                    <span className="w-24 text-right font-semibold text-slate-700 tabular-nums">
                      {isUnmeasured ? 'Insufficient' : `${currentScore}%`}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs flex flex-col justify-between">
          <h3 className="font-bold text-slate-900 text-sm mb-2">Skill gap distribution</h3>

          <div className="my-2 flex items-center justify-center">
            <div className="relative w-36 h-36 flex items-center justify-center">
              <svg className="w-36 h-36 transform -rotate-90">
                <circle
                  cx="72"
                  cy="72"
                  r="52"
                  stroke="#f1f5f9"
                  strokeWidth="12"
                  fill="transparent"
                />
                {meetsLen > 0 && (
                  <circle
                    cx="72"
                    cy="72"
                    r="52"
                    stroke="#2563eb"
                    strokeWidth="12"
                    fill="transparent"
                    strokeDasharray={`${meetsLen} ${circumference}`}
                    strokeDashoffset={0}
                  />
                )}
                {minorLen > 0 && (
                  <circle
                    cx="72"
                    cy="72"
                    r="52"
                    stroke="#f59e0b"
                    strokeWidth="12"
                    fill="transparent"
                    strokeDasharray={`${minorLen} ${circumference}`}
                    strokeDashoffset={-meetsLen}
                  />
                )}
                {majorLen > 0 && (
                  <circle
                    cx="72"
                    cy="72"
                    r="52"
                    stroke="#ef4444"
                    strokeWidth="12"
                    fill="transparent"
                    strokeDasharray={`${majorLen} ${circumference}`}
                    strokeDashoffset={-(meetsLen + minorLen)}
                  />
                )}
              </svg>
              <div className="absolute text-center">
                <span className="text-xl font-bold text-slate-900">{kpis.traineesAssessed}</span>
                <span className="block text-[10px] text-slate-400 font-medium">Assessed</span>
              </div>
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-100 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-600 font-medium flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-blue-600" />
                Meets target
              </span>
              <span className="font-bold text-slate-900">{gapDistribution.meetsTargetPct}%</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600 font-medium flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                Minor gap
              </span>
              <span className="font-bold text-slate-900">{gapDistribution.minorGapPct}%</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600 font-medium flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-rose-500" />
                Major gap
              </span>
              <span className="font-bold text-slate-900">{gapDistribution.majorGapPct}%</span>
            </div>
          </div>
        </div>
      </div>

      {/* Subject Competency Table */}
      <div className="w-full max-w-full min-w-0 bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs overflow-hidden space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search subject, category..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-700"
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c === 'All' ? 'All Categories' : c}
                </option>
              ))}
            </select>
          </div>
        </div>

        <ScrollDrivenTable minWidth="min-w-[780px]">
          <table className="w-full text-left text-xs min-w-[780px]">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400 font-semibold">
                <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[200px]">
                  <button type="button" onClick={() => toggleSort('subject')} className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-700">
                    <span>Subject</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[130px]">Category</th>
                <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[130px]">
                  <button type="button" onClick={() => toggleSort('traineesMapped')} className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-700">
                    <span>Trainees mapped</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[160px]">
                  <button type="button" onClick={() => toggleSort('averageLevel')} className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-700">
                    <span>Avg. level</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[130px]">
                  <button type="button" onClick={() => toggleSort('gapStatus')} className="inline-flex items-center gap-1 cursor-pointer hover:text-slate-700">
                    <span>Gap</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[170px]">Recommendation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedSubjects.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    No matching competency subjects found.
                  </td>
                </tr>
              ) : (
                paginatedSubjects.map((comp) => {
                  const isUnmeasured = comp.averageLevel === null;
                  const score = comp.averageLevel ?? 0;

                  return (
                    <tr key={comp.id} className="hover:bg-slate-50/50">
                      <td className="py-4 px-5 sm:px-6 whitespace-nowrap font-semibold text-slate-900">
                        {comp.subject}
                      </td>
                      <td className="py-4 px-5 sm:px-6 whitespace-nowrap text-slate-700 font-medium">
                        {comp.category}
                      </td>
                      <td className="py-4 px-5 sm:px-6 whitespace-nowrap text-slate-700 font-medium">
                        {comp.traineesMapped}
                      </td>
                      <td className="py-4 px-5 sm:px-6 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <div className="w-16 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            {!isUnmeasured && (
                              <div className="h-full bg-blue-600" style={{ width: `${Math.min(100, score)}%` }} />
                            )}
                          </div>
                          <span className="text-slate-500 font-medium">
                            {isUnmeasured ? 'N/A' : `${score}%`}
                          </span>
                        </div>
                      </td>
                      <td className="py-4 px-5 sm:px-6 whitespace-nowrap">
                        {comp.gapStatus === 'Major' && (
                          <span className="inline-flex items-center gap-1.5 text-rose-700 font-semibold text-[11px] bg-rose-50 px-2 py-0.5 rounded-full">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                            Major
                          </span>
                        )}
                        {comp.gapStatus === 'Minor' && (
                          <span className="inline-flex items-center gap-1.5 text-amber-700 font-semibold text-[11px] bg-amber-50 px-2 py-0.5 rounded-full">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                            Minor
                          </span>
                        )}
                        {comp.gapStatus === 'None' && (
                          <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold text-[11px] bg-emerald-50 px-2 py-0.5 rounded-full">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            None
                          </span>
                        )}
                        {comp.gapStatus === 'Insufficient Data' && (
                          <span className="inline-flex items-center gap-1.5 text-slate-600 font-semibold text-[11px] bg-slate-100 px-2 py-0.5 rounded-full">
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                            Insufficient Data
                          </span>
                        )}
                      </td>
                      <td className="py-4 px-5 sm:px-6 whitespace-nowrap text-slate-700 font-medium">
                        {comp.recommendation}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </ScrollDrivenTable>

        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-2 text-xs text-slate-500">
            <span>
              Page {safePage} of {totalPages} ({filteredSortedSubjects.length} subjects)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg border border-slate-200 disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 rounded-lg border border-slate-200 disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Part 1: Information-Based Trainer Competency (Independent) */}
      <div className="w-full max-w-full min-w-0 bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs overflow-hidden space-y-3">
        <div>
          <h3 className="font-bold text-slate-900 text-sm">Part 1 — Information-Based Trainer Competency</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Independent credential, experience, expertise, and course-category evaluation per trainer and subject
          </p>
        </div>
        <ScrollDrivenTable minWidth="min-w-[880px]">
          <table className="w-full text-left text-xs min-w-[880px]">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400 font-semibold">
                <th className="py-3 px-4 font-medium">Trainer</th>
                <th className="py-3 px-4 font-medium">Subject</th>
                <th className="py-3 px-4 font-medium">Info Score</th>
                <th className="py-3 px-4 font-medium">Suitability to Teach</th>
                <th className="py-3 px-4 font-medium">Supporting Evidence</th>
                <th className="py-3 px-4 font-medium">Missing Information</th>
                <th className="py-3 px-4 font-medium">Last Calculated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(overview.trainerInformationAnalyses || []).length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No trainer information competency records calculated yet.
                  </td>
                </tr>
              ) : (
                (overview.trainerInformationAnalyses || []).slice(0, 15).map((item) => {
                  const evidenceDetails = item.supportingEvidence?.details || [];
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/50">
                      <td className="py-3.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                        {item.trainerName || 'Trainer'}
                      </td>
                      <td className="py-3.5 px-4 text-slate-700 font-medium whitespace-nowrap">
                        {item.subject}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-800 whitespace-nowrap">
                        {Math.round(item.informationScore)}%
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            item.suitableToTeach
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {item.suitableToTeach ? 'Suitable' : 'Not Suitable'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 max-w-[260px] truncate" title={evidenceDetails.join('; ')}>
                        {evidenceDetails.length > 0 ? evidenceDetails.join('; ') : 'None recorded'}
                      </td>
                      <td className="py-3.5 px-4 text-slate-500 max-w-[240px] truncate" title={item.missingInformation.join(', ')}>
                        {item.missingInformation.length > 0 ? item.missingInformation.join(', ') : 'None'}
                      </td>
                      <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap">
                        {new Date(item.calculatedAt).toLocaleDateString()}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </ScrollDrivenTable>
      </div>

      {/* Part 2: Feedback-Based Trainer Performance (Independent) */}
      <div className="w-full max-w-full min-w-0 bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs overflow-hidden space-y-3">
        <div>
          <h3 className="font-bold text-slate-900 text-sm">Part 2 — Feedback-Based Trainer Performance</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Independent trainee feedback ratings, aspect classifications, and comment sentiment per trainer and subject
          </p>
        </div>
        <ScrollDrivenTable minWidth="min-w-[1040px]">
          <table className="w-full text-left text-xs min-w-[1040px]">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400 font-semibold">
                <th className="py-3 px-4 font-medium">Trainer</th>
                <th className="py-3 px-4 font-medium">Subject</th>
                <th className="py-3 px-4 font-medium">Feedback Score</th>
                <th className="py-3 px-4 font-medium">Count</th>
                <th className="py-3 px-4 font-medium">Teaching Clarity</th>
                <th className="py-3 px-4 font-medium">Subject Expl.</th>
                <th className="py-3 px-4 font-medium">Practical Expl.</th>
                <th className="py-3 px-4 font-medium">Doubt Clarif.</th>
                <th className="py-3 px-4 font-medium">Sentiment</th>
                <th className="py-3 px-4 font-medium">Sufficiency</th>
                <th className="py-3 px-4 font-medium">Last Calculated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(overview.trainerFeedbackAnalyses || []).length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-8 text-center text-slate-400">
                    No trainer feedback performance records calculated yet.
                  </td>
                </tr>
              ) : (
                (overview.trainerFeedbackAnalyses || []).slice(0, 15).map((fb) => {
                  const pos = fb.sentimentBreakdown?.positive ?? 0;
                  const neu = fb.sentimentBreakdown?.neutral ?? 0;
                  const neg = fb.sentimentBreakdown?.negative ?? 0;
                  const hasSentiment = fb.dataSufficiency === 'SUFFICIENT' && pos + neu + neg > 0;
                  return (
                    <tr key={fb.id} className="hover:bg-slate-50/50">
                      <td className="py-3.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                        {fb.trainerName || 'Trainer'}
                      </td>
                      <td className="py-3.5 px-4 text-slate-700 font-medium whitespace-nowrap">
                        {fb.subject === 'ALL' ? 'Overall (All Unique)' : fb.subject}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-800 whitespace-nowrap">
                        {fb.feedbackScore !== null ? `${Math.round(fb.feedbackScore)}%` : 'Insufficient Data'}
                      </td>
                      <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">{fb.feedbackCount}</td>
                      <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">{fb.teachingClarityLevel || 'Unavailable'}</td>
                      <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">{fb.subjectExplanationLevel || 'Unavailable'}</td>
                      <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">{fb.practicalExplanationLevel || 'Unavailable'}</td>
                      <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">{fb.doubtClarificationLevel || 'Unavailable'}</td>
                      <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                        {hasSentiment ? `+${pos} / ~${neu} / -${neg}` : 'Unavailable'}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            fb.dataSufficiency === 'SUFFICIENT'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {fb.dataSufficiency === 'SUFFICIENT' ? 'Sufficient' : 'Insufficient Data'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap">
                        {new Date(fb.calculatedAt).toLocaleDateString()}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </ScrollDrivenTable>
      </div>

      {/* Allocate Trainer Modal */}
      {isAllocateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">Allocate Trainer to Trainee</h3>
              <button type="button" onClick={() => setIsAllocateOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {allocMessage && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {allocMessage}
              </div>
            )}
            <form onSubmit={handleAllocateSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Trainee</label>
                <select
                  required
                  value={allocTraineeId}
                  onChange={(e) => setAllocTraineeId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                >
                  <option value="">Select trainee</option>
                  {overview.traineesList.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Subject</label>
                <select
                  required
                  value={allocSubject}
                  onChange={(e) => setAllocSubject(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                >
                  <option value="">Select subject</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.subject}>
                      {s.subject}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Trainer (max 20 active trainees)</label>
                <select
                  value={allocTrainerId}
                  onChange={(e) => setAllocTrainerId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                >
                  <option value="">Keep in Awaiting Allocation</option>
                  {overview.trainerCapacities.map((tc) => (
                    <option key={tc.trainerId} value={tc.trainerId} disabled={tc.availableSeats === 0}>
                      {tc.trainerName} ({tc.activeTraineeCount}/{tc.maxActiveTrainees} assigned)
                    </option>
                  ))}
                </select>
              </div>
              {allocTrainerId && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Override Reason (only if bypassing suitability check)
                  </label>
                  <input
                    type="text"
                    value={allocOverrideReason}
                    onChange={(e) => setAllocOverrideReason(e.target.value)}
                    placeholder="Optional admin override reason"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                  />
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setIsAllocateOpen(false)} className="px-3 py-2 text-slate-600 cursor-pointer">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAllocating}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white font-semibold rounded-xl disabled:opacity-60 cursor-pointer"
                >
                  {isAllocating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isAllocating ? 'Allocating...' : 'Confirm Allocation'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
