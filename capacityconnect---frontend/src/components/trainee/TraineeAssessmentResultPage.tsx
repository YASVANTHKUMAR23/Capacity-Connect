import React, { useEffect, useState } from 'react';
import { TraineeTab } from '../../types';
import { useTraineeData } from '../../context/TraineeDataContext';
import { traineeApi, TraineeAssessmentResultDetail } from '../../services/traineeApi';
import { Loader2, AlertCircle } from 'lucide-react';

interface TraineeAssessmentResultPageProps {
  assessmentId?: string;
  onSelectTab: (tab: TraineeTab) => void;
  showToast: (msg: string) => void;
}

export const TraineeAssessmentResultPage: React.FC<TraineeAssessmentResultPageProps> = ({
  assessmentId,
  onSelectTab,
  showToast,
}) => {
  const { selectedResultAssessmentId, assessments } = useTraineeData();
  const targetId =
    selectedResultAssessmentId ||
    assessmentId ||
    assessments.find((a) => a.attemptsUsed > 0)?.id;

  const [result, setResult] = useState<TraineeAssessmentResultDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    const loadResult = async () => {
      if (!targetId) {
        setIsLoading(false);
        setErrorMsg('No completed assessment selected.');
        return;
      }
      setIsLoading(true);
      setErrorMsg(null);
      try {
        const data = await traineeApi.getAssessmentResult(targetId);
        if (mounted) setResult(data);
      } catch (err: any) {
        if (mounted) setErrorMsg(err?.message || 'Unable to load assessment results.');
      } finally {
        if (mounted) setIsLoading(false);
      }
    };
    loadResult();
    return () => {
      mounted = false;
    };
  }, [targetId]);

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto py-16 text-center space-y-3">
        <Loader2 className="w-7 h-7 text-[#1f5eff] animate-spin mx-auto" />
        <p className="text-xs text-[#5b6478]">Loading evaluation report...</p>
      </div>
    );
  }

  if (errorMsg || !result) {
    return (
      <div className="max-w-7xl mx-auto py-12">
        <div className="bg-white rounded-[14px] border border-[#e6e9f2] p-8 text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-amber-500 mx-auto" />
          <h2 className="text-base font-bold text-[#1c2333]">Result Unavailable</h2>
          <p className="text-xs text-[#5b6478]">{errorMsg || 'Attempt record not found.'}</p>
          <button
            type="button"
            onClick={() => onSelectTab('assessments')}
            className="h-10 px-4 rounded-xl bg-[#1f5eff] text-white text-xs font-semibold cursor-pointer"
          >
            Back to assessments
          </button>
        </div>
      </div>
    );
  }

  const submittedDateStr = new Date(result.submittedAt).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const diffAvg = result.percentage - result.classAvgScore;
  const isPendingReview =
    result.gradingStatus === 'PENDING_REVIEW' ||
    result.gradingStatus === 'PARTIALLY_GRADED' ||
    result.passed === null;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {isPendingReview && (
        <div className="p-4 rounded-[14px] bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm flex items-center gap-3">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            This attempt includes descriptive questions awaiting trainer evaluation. Objective questions are scored, and your final result will update once review is complete.
          </span>
        </div>
      )}
      {/* Title & Back button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#1c2333] tracking-tight">
            {result.title}
          </h1>
          <p className="text-xs sm:text-sm text-[#5b6478] mt-0.5">
            {result.courseTitle} · Attempt #{result.attemptNumber} · submitted {submittedDateStr}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onSelectTab('assessments')}
          className="h-10 px-4 rounded-xl bg-white border border-[#e6e9f2] text-xs font-semibold text-[#1c2333] hover:bg-slate-50 transition-colors cursor-pointer shadow-2xs"
        >
          Back to assessments
        </button>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-[14px] bg-white border border-[#e6e9f2] shadow-2xs">
          <span className="text-xs font-medium text-[#5b6478] block">Score</span>
          <span className="text-2xl sm:text-3xl font-bold text-[#1c2333] mt-1 block">
            {result.percentage}%
          </span>
          <span className="text-xs text-[#5b6478] mt-1 block">
            {result.score} / {result.maxScore} marks ({result.correctCount} of {result.totalQuestions} correct)
          </span>
        </div>

        <div className="p-5 rounded-[14px] bg-white border border-[#e6e9f2] shadow-2xs">
          <span className="text-xs font-medium text-[#5b6478] block">Result</span>
          <span className="text-2xl sm:text-3xl font-bold text-[#1c2333] mt-1 block">
            {isPendingReview || result.passed === null
              ? 'Pending'
              : result.passed
              ? 'Pass'
              : 'Fail'}
          </span>
          <span
            className={`text-xs font-semibold mt-1 block ${
              isPendingReview || result.passed === null
                ? 'text-amber-600'
                : result.passed
                ? 'text-[#15803d]'
                : 'text-[#b91c1c]'
            }`}
          >
            {isPendingReview || result.passed === null
              ? 'Descriptive review pending'
              : `Pass mark ${result.passMarks} (${result.passPercentage}%)`}
          </span>
        </div>

        <div className="p-5 rounded-[14px] bg-white border border-[#e6e9f2] shadow-2xs">
          <span className="text-xs font-medium text-[#5b6478] block">Time taken</span>
          <span className="text-2xl sm:text-3xl font-bold text-[#1c2333] mt-1 block">
            {result.timeTakenLabel ||
              (result.timeTakenMinutes != null ? `${result.timeTakenMinutes} min` : 'Not recorded')}
          </span>
          <span className="text-xs text-[#5b6478] mt-1 block">of {result.timeLimitMinutes} min</span>
        </div>

        <div className="p-5 rounded-[14px] bg-white border border-[#e6e9f2] shadow-2xs">
          <span className="text-xs font-medium text-[#5b6478] block">Class average</span>
          <span className="text-2xl sm:text-3xl font-bold text-[#1c2333] mt-1 block">
            {result.classAvgScore}%
          </span>
          <span
            className={`text-xs font-semibold mt-1 block ${
              diffAvg >= 0 ? 'text-[#15803d]' : 'text-[#b45309]'
            }`}
          >
            {diffAvg >= 0 ? `↗ ${diffAvg}% above average` : `↘ ${Math.abs(diffAvg)}% below average`}
          </span>
        </div>
      </div>

      {/* Two Column Layout: Answer Review & Weak Topics */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 p-6 rounded-[14px] bg-white border border-[#e6e9f2] shadow-2xs space-y-4">
          <div>
            <h3 className="text-sm font-bold text-[#1c2333]">Answer review</h3>
            <p className="text-xs text-[#5b6478] mt-0.5">
              Incorrect answers first {!result.canRevealAnswers && '· Answer keys hidden until deadline'}
            </p>
          </div>

          <div className="divide-y divide-slate-100 text-xs sm:text-sm">
            {result.answerReview.map((item) => (
              <div key={item.questionId} className="py-3.5 flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <p className="font-bold text-[#1c2333]">
                    Q{item.questionNumber} · {item.prompt}
                  </p>
                  <p className="text-xs text-[#5b6478]">
                    Your answer: <span className="font-medium text-slate-800">{item.yourAnswer}</span>
                  </p>
                  {result.canRevealAnswers && !item.isCorrect && item.correctAnswer && (
                    <p className="text-xs text-[#15803d] font-medium">
                      Correct answer: {item.correctAnswer}
                    </p>
                  )}
                  {item.explanation && result.canRevealAnswers && (
                    <p className="text-[11px] text-slate-500">{item.explanation}</p>
                  )}
                  {item.feedback && (
                    <p className="text-[11px] text-blue-700">Trainer feedback: {item.feedback}</p>
                  )}
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-semibold shrink-0 ${
                    item.pendingReview || (item.type === 'DESCRIPTIVE' && isPendingReview)
                      ? 'bg-amber-50 text-amber-700'
                      : item.isCorrect
                      ? 'bg-[#e7f7ee] text-[#15803d]'
                      : 'bg-[#fde8ea] text-[#b91c1c]'
                  }`}
                >
                  {item.pendingReview || (item.type === 'DESCRIPTIVE' && isPendingReview)
                    ? 'Pending'
                    : item.isCorrect
                    ? `Correct (+${item.marksAwarded})`
                    : 'Wrong'}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div>
          <div className="p-6 rounded-[14px] bg-white border border-[#e6e9f2] shadow-2xs space-y-4">
            <div>
              <h3 className="text-sm font-bold text-[#1c2333]">Weak topics</h3>
              <p className="text-xs text-[#5b6478] mt-0.5">Where you lost marks</p>
            </div>

            {result.weakTopics.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#e7f7ee] text-[#15803d] text-xs font-semibold">
                Excellent work! No weak topics identified on this attempt.
              </div>
            ) : (
              <div className="space-y-3 pt-1">
                {result.weakTopics.map((wt) => (
                  <div
                    key={wt.topic}
                    className="p-3.5 rounded-xl border border-[#e6e9f2] flex items-center justify-between"
                  >
                    <span className="text-xs font-bold text-[#1c2333]">{wt.topic}</span>
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#fff1e0] text-[#b45309]">
                      {wt.wrongCount} wrong
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-2">
              <button
                type="button"
                onClick={() => {
                  onSelectTab('my-competency');
                  showToast('Reviewing updated competency map');
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 transition-colors text-center cursor-pointer"
              >
                View competency impact
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
