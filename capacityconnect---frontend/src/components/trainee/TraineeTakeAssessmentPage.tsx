import React, { useState, useEffect, useRef } from 'react';
import { useTraineeData } from '../../context/TraineeDataContext';
import { traineeApi, TraineeAttemptPaper } from '../../services/traineeApi';
import {
  Clock,
  Flag,
  ShieldAlert,
  Loader2,
  AlertTriangle,
  ArrowLeft,
} from 'lucide-react';

interface TraineeTakeAssessmentPageProps {
  assessmentId: string;
  onFinishTest: () => void;
  onCancel?: () => void;
  showToast: (msg: string) => void;
}

export const TraineeTakeAssessmentPage: React.FC<TraineeTakeAssessmentPageProps> = ({
  assessmentId,
  onFinishTest,
  onCancel,
  showToast,
}) => {
  const { setSelectedResultAssessmentId, refreshTraineeData } = useTraineeData();

  const [paper, setPaper] = useState<TraineeAttemptPaper | null>(null);
  const [isLoadingPaper, setIsLoadingPaper] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [currentQIndex, setCurrentQIndex] = useState(0);
  // Map questionId -> { selectedOptionId?, textAnswer? }
  const [answers, setAnswers] = useState<
    Record<string, { selectedOptionId?: string; textAnswer?: string }>
  >({});
  const [flagged, setFlagged] = useState<Record<number, boolean>>({});
  const [secondsLeft, setSecondsLeft] = useState(1800);
  const [totalDurationSec, setTotalDurationSec] = useState(1800);
  const [tabSwitchWarnings, setTabSwitchWarnings] = useState(0);
  const [showConfirmSubmit, setShowConfirmSubmit] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [warningToast, setWarningToast] = useState<string | null>(null);
  const hasAutoSubmittedRef = useRef(false);

  // Fetch real assessment paper from DB
  useEffect(() => {
    let mounted = true;
    const load = async () => {
      setIsLoadingPaper(true);
      setLoadError(null);
      try {
        const data = await traineeApi.getAssessmentForAttempt(assessmentId);
        if (!mounted) return;
        setPaper(data);
        const durSecs = Math.max(60, (data.timeLimitMinutes || 30) * 60);
        setSecondsLeft(durSecs);
        setTotalDurationSec(durSecs);
      } catch (err: any) {
        if (!mounted) return;
        setLoadError(err?.message || 'Unable to load this assessment.');
      } finally {
        if (mounted) setIsLoadingPaper(false);
      }
    };
    load();
    return () => {
      mounted = false;
    };
  }, [assessmentId]);

  const handleSubmitTest = async () => {
    if (!paper || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const timeTakenSec = Math.max(1, totalDurationSec - secondsLeft);
      const formattedAnswers = paper.questions.map((q) => {
        const entry = answers[q.id];
        return {
          questionId: q.id,
          selectedOptionId: entry?.selectedOptionId || null,
          textAnswer: entry?.textAnswer || null,
        };
      });

      await traineeApi.submitAssessment(paper.id, {
        answers: formattedAnswers,
        timeTakenSec,
        tabSwitchCount: tabSwitchWarnings,
      });

      setSelectedResultAssessmentId(paper.id);
      await refreshTraineeData();
      showToast('Assessment submitted and evaluated successfully!');
      onFinishTest();
    } catch (err: any) {
      showToast(err?.message || 'Failed to submit assessment. Please retry.');
      setShowConfirmSubmit(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Countdown timer
  useEffect(() => {
    if (!paper || isLoadingPaper || loadError) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          if (!hasAutoSubmittedRef.current) {
            hasAutoSubmittedRef.current = true;
            handleSubmitTest();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [paper, isLoadingPaper, loadError]);

  // Tab switch monitoring
  useEffect(() => {
    if (!paper?.detectTabSwitching) return;
    const handleVisibilityChange = () => {
      if (document.hidden) {
        setTabSwitchWarnings((prev) => prev + 1);
        setWarningToast('Tab switch detected! Assessment focus changes are logged.');
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [paper?.detectTabSwitching]);

  const handleCopyPaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    setWarningToast('Copying question content is disabled during the examination.');
  };

  const formatTimer = (totalSecs: number) => {
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  if (isLoadingPaper) {
    return (
      <div className="min-h-screen bg-[#f4f6fb] flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl border border-[#e6e9f2] p-8 text-center space-y-3 max-w-sm w-full">
          <Loader2 className="w-7 h-7 text-[#1f5eff] animate-spin mx-auto" />
          <h2 className="text-sm font-bold text-[#1c2333]">Loading Assessment...</h2>
          <p className="text-xs text-[#5b6478]">Fetching questions and starting your timed session.</p>
        </div>
      </div>
    );
  }

  if (loadError || !paper || paper.questions.length === 0) {
    return (
      <div className="min-h-screen bg-[#f4f6fb] flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl border border-[#e6e9f2] p-8 text-center space-y-4 max-w-md w-full">
          <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto" />
          <h2 className="text-base font-bold text-[#1c2333]">Cannot Start Assessment</h2>
          <p className="text-xs text-[#5b6478]">
            {loadError || 'This assessment currently has no published questions.'}
          </p>
          <button
            type="button"
            onClick={() => (onCancel ? onCancel() : onFinishTest())}
            className="px-4 py-2 rounded-xl bg-[#1f5eff] text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Assessments</span>
          </button>
        </div>
      </div>
    );
  }

  const totalQuestions = paper.questions.length;
  const currentQ = paper.questions[currentQIndex] || paper.questions[0];
  const currentAnswer = answers[currentQ.id] || {};

  const answeredCount = paper.questions.filter((q) => {
    const a = answers[q.id];
    return Boolean(a?.selectedOptionId || a?.textAnswer?.trim());
  }).length;
  const notVisitedCount = totalQuestions - answeredCount;

  const toggleFlag = () => {
    setFlagged((prev) => ({ ...prev, [currentQIndex]: !prev[currentQIndex] }));
    showToast(flagged[currentQIndex] ? 'Flag removed' : 'Question flagged for review');
  };

  return (
    <div
      onCopy={handleCopyPaste}
      onCut={handleCopyPaste}
      className="min-h-screen bg-[#f4f6fb] text-[#1c2333] select-none font-sans antialiased flex flex-col justify-between"
    >
      {/* Top Header */}
      <header className="bg-white border-b border-[#e6e9f2] px-6 py-4 sticky top-0 z-20 shadow-2xs">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-base sm:text-lg font-bold text-[#1c2333]">{paper.title}</h1>
            <p className="text-xs text-[#5b6478] mt-0.5">
              {paper.courseTitle} · Question {currentQIndex + 1} of {totalQuestions}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="px-3.5 py-1.5 rounded-full bg-[#fff1e0] text-[#b45309] font-bold text-xs sm:text-sm flex items-center gap-1.5 border border-amber-200 shadow-2xs">
              <Clock className="w-4 h-4 text-[#b45309]" />
              <span>{formatTimer(secondsLeft)} left</span>
            </div>

            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="h-9 px-3 rounded-xl bg-white border border-[#e6e9f2] text-xs font-semibold text-[#5b6478] hover:text-[#1c2333] cursor-pointer"
              >
                Exit
              </button>
            )}
          </div>
        </div>
      </header>

      {(tabSwitchWarnings > 0 || warningToast) && (
        <div className="bg-[#fde8ea] border-b border-[#b91c1c]/20 px-6 py-2.5 text-xs text-[#b91c1c] font-semibold flex items-center justify-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>
            {warningToast ||
              `Notice: ${tabSwitchWarnings} tab focus switch(es) recorded. Examination session is audited.`}
          </span>
        </div>
      )}

      {/* Main Content */}
      <main className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 flex-1 w-full">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Question Card */}
          <div className="lg:col-span-2 p-6 sm:p-8 rounded-[14px] bg-white border border-[#e6e9f2] shadow-2xs flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between text-[11px] font-bold tracking-wider text-[#5b6478] uppercase">
                <span>
                  QUESTION {currentQIndex + 1} · {currentQ.type.replace('_', ' ')}
                </span>
                <span className="font-mono text-[#1f5eff]">{currentQ.points} marks</span>
              </div>

              <h2 className="text-base sm:text-lg font-bold text-[#1c2333] leading-snug">
                {currentQ.prompt}
              </h2>

              {/* MCQ / TRUE_FALSE */}
              {(currentQ.type === 'MCQ' ||
                currentQ.type === 'TRUE_FALSE' ||
                currentQ.type === 'MULTI_SELECT') && (
                <div className="space-y-3 pt-2">
                  {currentQ.options.map((opt) => {
                    const isSelected = currentAnswer.selectedOptionId === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setAnswers((prev) => ({
                            ...prev,
                            [currentQ.id]: { selectedOptionId: opt.id },
                          }))
                        }
                        className={`w-full p-4 rounded-xl text-left text-xs sm:text-sm font-medium transition-all flex items-center gap-3.5 cursor-pointer border ${
                          isSelected
                            ? 'border-[#1f5eff] bg-[#e8efff]/30 text-[#1c2333] shadow-xs'
                            : 'border-[#e6e9f2] hover:border-slate-300 text-slate-800 bg-white'
                        }`}
                      >
                        <span
                          className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                            isSelected ? 'border-[#1f5eff] bg-white' : 'border-slate-300'
                          }`}
                        >
                          {isSelected && <span className="w-2.5 h-2.5 rounded-full bg-[#1f5eff]" />}
                        </span>
                        <span>{opt.text}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* SHORT_ANSWER */}
              {currentQ.type === 'SHORT_ANSWER' && (
                <div className="pt-2">
                  <label className="block text-xs font-semibold text-[#5b6478] mb-1.5">
                    Your Short Answer
                  </label>
                  <input
                    type="text"
                    value={currentAnswer.textAnswer || ''}
                    onChange={(e) =>
                      setAnswers((prev) => ({
                        ...prev,
                        [currentQ.id]: { textAnswer: e.target.value },
                      }))
                    }
                    placeholder="Type a concise answer..."
                    className="w-full px-4 py-3 rounded-xl border border-[#e6e9f2] text-sm focus:outline-hidden focus:border-[#1f5eff] select-text"
                  />
                </div>
              )}

              {/* DESCRIPTIVE */}
              {currentQ.type === 'DESCRIPTIVE' && (
                <div className="pt-2">
                  <label className="block text-xs font-semibold text-[#5b6478] mb-1.5">
                    Your Detailed Response
                  </label>
                  <textarea
                    rows={6}
                    value={currentAnswer.textAnswer || ''}
                    onChange={(e) =>
                      setAnswers((prev) => ({
                        ...prev,
                        [currentQ.id]: { textAnswer: e.target.value },
                      }))
                    }
                    placeholder="Write your comprehensive response here..."
                    className="w-full px-4 py-3 rounded-xl border border-[#e6e9f2] text-sm focus:outline-hidden focus:border-[#1f5eff] select-text"
                  />
                </div>
              )}
            </div>

            <div className="pt-6 border-t border-slate-100 flex items-center justify-between">
              <button
                type="button"
                onClick={toggleFlag}
                className={`h-10 px-4 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                  flagged[currentQIndex]
                    ? 'border-amber-400 bg-amber-50 text-amber-700'
                    : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <Flag className="w-3.5 h-3.5" />
                <span>{flagged[currentQIndex] ? 'Flagged' : 'Flag for review'}</span>
              </button>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={currentQIndex === 0}
                  onClick={() => setCurrentQIndex((prev) => Math.max(0, prev - 1))}
                  className="h-10 px-4 rounded-xl border border-slate-200 hover:bg-slate-50 disabled:opacity-40 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={currentQIndex === totalQuestions - 1}
                  onClick={() => setCurrentQIndex((prev) => Math.min(totalQuestions - 1, prev + 1))}
                  className="h-10 px-5 rounded-xl bg-[#1f5eff] hover:bg-blue-600 disabled:opacity-40 text-white text-xs font-semibold transition-colors cursor-pointer shadow-xs"
                >
                  Next
                </button>
              </div>
            </div>
          </div>

          {/* Right Question Navigator */}
          <div className="p-6 rounded-[14px] bg-white border border-[#e6e9f2] shadow-2xs space-y-5">
            <div>
              <h3 className="text-sm font-bold text-[#1c2333]">Question navigator</h3>
            </div>

            <div className="grid grid-cols-5 gap-2.5">
              {paper.questions.map((q, i) => {
                const a = answers[q.id];
                const isAnswered = Boolean(a?.selectedOptionId || a?.textAnswer?.trim());
                const isCurrent = i === currentQIndex;
                const isFlagged = flagged[i];

                let btnStyle =
                  'bg-white border border-[#e6e9f2] text-slate-700 hover:border-slate-300';

                if (isCurrent) {
                  btnStyle = 'bg-[#1f5eff] text-white font-bold shadow-xs border-blue-600';
                } else if (isAnswered) {
                  btnStyle = 'bg-[#e7f7ee] text-[#15803d] font-bold border-emerald-200';
                }

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentQIndex(i)}
                    className={`h-10 rounded-xl text-xs font-semibold flex items-center justify-center transition-all cursor-pointer relative ${btnStyle}`}
                  >
                    <span>{i + 1}</span>
                    {isFlagged && (
                      <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-amber-500" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="text-[11px] text-[#5b6478] pt-2 border-t border-slate-100 flex items-center justify-between">
              <span>Answered {answeredCount}</span>
              <span>·</span>
              <span>Current {currentQIndex + 1}</span>
              <span>·</span>
              <span>Unanswered {notVisitedCount}</span>
            </div>

            <div className="pt-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setShowConfirmSubmit(true)}
                className="w-full py-3 bg-[#1f5eff] hover:bg-blue-600 disabled:opacity-60 text-white rounded-xl font-semibold text-xs sm:text-sm transition-all shadow-xs cursor-pointer"
              >
                Submit test
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* Confirmation Modal */}
      {showConfirmSubmit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6">
            <h3 className="text-base font-bold text-[#1c2333]">Submit examination?</h3>
            <p className="text-xs text-[#5b6478] mt-2 leading-relaxed">
              You have answered{' '}
              <strong className="text-slate-900">
                {answeredCount} of {totalQuestions}
              </strong>{' '}
              questions. Once submitted, your score will be computed and your attempt recorded.
            </p>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setShowConfirmSubmit(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Keep reviewing
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleSubmitTest}
                className="px-5 py-2 rounded-xl bg-[#1f5eff] hover:bg-blue-600 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer shadow-xs flex items-center gap-1.5"
              >
                {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isSubmitting ? 'Submitting...' : 'Confirm & submit'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
