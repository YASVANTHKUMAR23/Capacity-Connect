import React, { useState } from 'react';
import { useTraineeData } from '../../context/TraineeDataContext';
import { TraineeAssessmentItem, TraineeTab } from '../../types';
import { FileCheck, Clock, Award, X, Play, Info } from 'lucide-react';
import { TableSkeleton } from '../common/Skeleton';

interface TraineeAssessmentsPageProps {
  onSelectTab: (tab: TraineeTab) => void;
  onStartAssessment: (assessmentId: string) => void;
  showToast: (msg: string) => void;
}

function formatTraineeDate(iso?: string | null): string {
  if (!iso) return 'Rolling';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const TraineeAssessmentsPage: React.FC<TraineeAssessmentsPageProps> = ({
  onSelectTab,
  onStartAssessment,
  showToast,
}) => {
  const { assessments, isLoading, setSelectedResultAssessmentId } = useTraineeData();
  const [activeFilter, setActiveFilter] = useState<'All' | 'Upcoming' | 'Live' | 'Completed'>('All');
  const [detailAssessment, setDetailAssessment] = useState<TraineeAssessmentItem | null>(null);

  const filteredAssessments = assessments.filter((a) => {
    if (activeFilter === 'All') return true;
    return a.status === activeFilter;
  });

  if (isLoading) {
    return (
      <div className="space-y-6 max-w-7xl mx-auto">
        <div className="flex justify-between items-center">
          <div className="space-y-1.5">
            <div className="h-7 w-40 bg-slate-200/80 rounded-xl animate-pulse" />
            <div className="h-4 w-60 bg-slate-200/80 rounded-xl animate-pulse" />
          </div>
          <div className="h-9 w-32 bg-slate-200/80 rounded-xl animate-pulse" />
        </div>
        <TableSkeleton rows={6} cols={6} />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#1c2333] tracking-tight">
          Assessments
        </h1>
        <p className="text-xs sm:text-sm text-[#5b6478] mt-1">
          Course-linked quizzes, assignments, practice tests, and evaluations
        </p>
      </div>

      {/* Filter Tabs matching 11-assessments */}
      <div className="flex items-center gap-2 flex-wrap">
        {(['All', 'Live', 'Upcoming', 'Completed'] as const).map((tab) => {
          const count =
            tab === 'All'
              ? assessments.length
              : assessments.filter((a) => a.status === tab).length;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveFilter(tab)}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                activeFilter === tab
                  ? 'bg-[#1f5eff] text-white shadow-xs'
                  : 'bg-white text-[#5b6478] hover:bg-slate-50 border border-[#e6e9f2]'
              }`}
            >
              {tab} {count}
            </button>
          );
        })}
      </div>

      {/* Table Card */}
      <div className="p-5 sm:p-6 rounded-[14px] bg-white border border-[#e6e9f2] shadow-2xs">
        {filteredAssessments.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <FileCheck className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-[#1c2333]">
              No assessments in "{activeFilter}"
            </p>
            <p className="text-xs text-[#5b6478]">
              Published assessments from your enrolled courses will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm min-w-[720px]">
              <thead>
                <tr className="text-[#5b6478] border-b border-slate-100 font-medium text-xs">
                  <th className="pb-3.5 font-medium">Assessment</th>
                  <th className="pb-3.5 font-medium">Course</th>
                  <th className="pb-3.5 font-medium">Format & Marks</th>
                  <th className="pb-3.5 font-medium">Deadline</th>
                  <th className="pb-3.5 font-medium">Attempts</th>
                  <th className="pb-3.5 font-medium">Status</th>
                  <th className="pb-3.5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAssessments.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-4 pr-4">
                      <div className="font-bold text-[#1c2333]">{a.title}</div>
                      <button
                        type="button"
                        onClick={() => setDetailAssessment(a)}
                        className="text-[11px] text-[#1f5eff] hover:underline flex items-center gap-1 mt-0.5 cursor-pointer"
                      >
                        <Info className="w-3 h-3" />
                        <span>Instructions & rules</span>
                      </button>
                    </td>

                    <td className="py-4 px-3 text-[#5b6478] text-xs">{a.courseTitle}</td>

                    <td className="py-4 px-3 text-xs">
                      <span className="font-semibold text-[#1c2333] block">
                        {a.type || 'Assessment'} · {a.timeLimitMinutes} min
                      </span>
                      <span className="text-[11px] text-[#5b6478]">
                        {a.questionsCount || 0} Qs · Pass {a.passMark ?? 0}/{a.totalMarks ?? 100}
                      </span>
                    </td>

                    <td className="py-4 px-3 text-[#1c2333] text-xs font-medium whitespace-nowrap">
                      {a.status === 'Upcoming' && a.scheduledAt
                        ? `Opens ${formatTraineeDate(a.scheduledAt)}`
                        : formatTraineeDate(a.deadline)}
                    </td>

                    <td className="py-4 px-3 text-[#5b6478] text-xs">
                      {a.attemptsUsed} of {a.maxAttempts}
                      {a.score !== undefined && (
                        <span className="block text-[11px] font-bold text-[#15803d]">
                          Latest: {a.score}%
                        </span>
                      )}
                    </td>

                    <td className="py-4 px-3">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-semibold ${
                          a.status === 'Live'
                            ? 'bg-[#e7f7ee] text-[#15803d]'
                            : a.status === 'Upcoming'
                            ? 'bg-[#e8efff] text-[#1d4ed8]'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {a.status}
                      </span>
                    </td>

                    <td className="py-4 pl-3 text-right space-x-3 whitespace-nowrap">
                      {a.attemptsUsed > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedResultAssessmentId(a.id);
                            onSelectTab('assessment-result');
                          }}
                          className="font-bold text-[#1f5eff] hover:underline cursor-pointer text-xs"
                        >
                          Result
                        </button>
                      )}
                      {a.canAttempt ? (
                        <button
                          type="button"
                          onClick={() => setDetailAssessment(a)}
                          className="px-3 py-1.5 rounded-lg bg-[#1f5eff] hover:bg-blue-700 text-white font-semibold cursor-pointer text-xs"
                        >
                          {a.attemptsUsed > 0 ? 'Retake' : 'Start'}
                        </button>
                      ) : a.status === 'Upcoming' ? (
                        <button
                          type="button"
                          onClick={() => setDetailAssessment(a)}
                          className="font-bold text-[#5b6478] hover:text-[#1c2333] cursor-pointer text-xs"
                        >
                          Details
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-[#5b6478]">
          <span>
            Showing 1-{filteredAssessments.length} of {filteredAssessments.length}
          </span>
        </div>
      </div>

      {/* Assessment Instructions & Launch Modal */}
      {detailAssessment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-[#e6e9f2] p-6 space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#1f5eff]">
                  {detailAssessment.courseTitle}
                </span>
                <h3 className="text-lg font-bold text-[#1c2333] mt-0.5">{detailAssessment.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailAssessment(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[#5b6478] block text-[11px]">Duration</span>
                <strong className="text-[#1c2333] flex items-center gap-1 mt-0.5">
                  <Clock className="w-3.5 h-3.5 text-[#1f5eff]" />
                  {detailAssessment.timeLimitMinutes} mins
                </strong>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[#5b6478] block text-[11px]">Passing Score</span>
                <strong className="text-[#1c2333] flex items-center gap-1 mt-0.5">
                  <Award className="w-3.5 h-3.5 text-emerald-600" />
                  {detailAssessment.passMark ?? 0} / {detailAssessment.totalMarks ?? 100}
                </strong>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[#5b6478] block text-[11px]">Attempts</span>
                <strong className="text-[#1c2333] mt-0.5 block">
                  {detailAssessment.attemptsUsed} / {detailAssessment.maxAttempts} used
                </strong>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-100 text-xs text-slate-700 space-y-1">
              <strong className="text-[#1c2333] block">Instructions</strong>
              <p>
                {detailAssessment.instructions ||
                  'Answer all questions carefully before submitting. Objective MCQs & True/False questions are evaluated automatically upon submission.'}
              </p>
              <p className="text-[11px] text-[#5b6478] pt-1">
                Deadline: <strong>{formatTraineeDate(detailAssessment.deadline)}</strong>
              </p>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDetailAssessment(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Close
              </button>
              {detailAssessment.canAttempt ? (
                <button
                  type="button"
                  onClick={() => {
                    const id = detailAssessment.id;
                    setDetailAssessment(null);
                    onStartAssessment(id);
                  }}
                  className="px-5 py-2 rounded-xl bg-[#1f5eff] hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{detailAssessment.attemptsUsed > 0 ? 'Retake Assessment' : 'Begin Assessment'}</span>
                </button>
              ) : (
                <span className="text-xs font-medium text-amber-700 bg-amber-50 px-3 py-1.5 rounded-lg">
                  {detailAssessment.status === 'Upcoming'
                    ? `Opens ${formatTraineeDate(detailAssessment.scheduledAt)}`
                    : 'No attempts remaining'}
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
