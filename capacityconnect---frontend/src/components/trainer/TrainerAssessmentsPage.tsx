import React, { useState, useEffect, useMemo } from 'react';
import {
  Plus,
  Search,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Trash2,
  Eye,
  AlertTriangle,
  Clock,
  CheckCircle2,
  X,
  Loader2,
  Edit3,
  Calendar,
  Send,
  Archive,
  BookOpen,
  Download,
  Sparkles,
  FileQuestion,
  Check,
  RotateCcw,
} from 'lucide-react';
import { useTrainerData } from '../../context/TrainerDataContext';
import {
  AssessmentQuestionItem,
  AssessmentQuestionType,
  AssessmentResultsResponse,
  AssessmentStatusType,
  QuestionBankItem,
  TrainerAssessment,
} from '../../types';
import { trainerApi } from '../../services/trainerApi';
import { useRowActionLoading } from '../../hooks/useRowActionLoading';
import { TableSkeleton } from '../common/Skeleton';

interface TrainerAssessmentsPageProps {
  showToast: (msg: string) => void;
}

const QUESTION_TYPE_LABELS: Record<AssessmentQuestionType, string> = {
  MCQ: 'MCQ (4 Options)',
  TRUE_FALSE: 'True / False',
  SHORT_ANSWER: 'Short Answer',
  DESCRIPTIVE: 'Descriptive',
  MULTI_SELECT: 'Multi-Select',
};

const STATUS_BADGE_STYLES: Record<AssessmentStatusType, { label: string; className: string }> = {
  LIVE: {
    label: 'Live',
    className: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  },
  SCHEDULED: {
    label: 'Scheduled',
    className: 'bg-blue-50 text-blue-700 border border-blue-200',
  },
  DRAFT: {
    label: 'Draft',
    className: 'bg-amber-50 text-amber-700 border border-amber-200',
  },
  COMPLETED: {
    label: 'Completed',
    className: 'bg-slate-100 text-slate-700 border border-slate-200',
  },
  ARCHIVED: {
    label: 'Archived',
    className: 'bg-slate-100 text-slate-500 border border-slate-200',
  },
};

function toLocalDateTimeInput(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function getDefaultFutureDateTime(daysAhead: number): string {
  const d = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  d.setHours(23, 59, 0, 0);
  return toLocalDateTimeInput(d.toISOString());
}

function formatReadableDate(iso?: string | null): string {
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

export const TrainerAssessmentsPage: React.FC<TrainerAssessmentsPageProps> = ({ showToast }) => {
  const {
    assessments,
    selectedAssessmentId,
    setSelectedAssessmentId,
    addAssessment,
    updateAssessment,
    updateAssessmentStatus,
    deleteAssessment,
    courses,
    isLoading,
  } = useTrainerData();
  const { isRowProcessing, executeRowAction } = useRowActionLoading();

  // View state: 'list' | 'results' | 'create'
  const [viewState, setViewState] = useState<'list' | 'results' | 'create'>('list');
  const [filterTab, setFilterTab] = useState<'All' | AssessmentStatusType>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [courseFilter, setCourseFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState('All');

  // Delete modal state
  const [deleteModalAssessment, setDeleteModalAssessment] = useState<TrainerAssessment | null>(null);
  const [deleteConfirmationChecked, setDeleteConfirmationChecked] = useState(false);

  // Results analytics state (real DB data)
  const [resultsData, setResultsData] = useState<AssessmentResultsResponse | null>(null);
  const [isLoadingResults, setIsLoadingResults] = useState(false);
  const [selectedSubmission, setSelectedSubmission] = useState<
    AssessmentResultsResponse['submissions'][number] | null
  >(null);
  const [gradeEdits, setGradeEdits] = useState<
    Record<string, { marksAwarded: number; feedback: string }>
  >({});
  const [isSavingGrade, setIsSavingGrade] = useState(false);

  // Builder (Create / Edit) state
  const [editingAssessmentId, setEditingAssessmentId] = useState<string | null>(null);
  const [asmtTitle, setAsmtTitle] = useState('');
  const [asmtInstructions, setAsmtInstructions] = useState('');
  const [asmtCourseId, setAsmtCourseId] = useState('');
  const [asmtModuleId, setAsmtModuleId] = useState<string>('');
  const [asmtType, setAsmtType] = useState<string>('Quick Quiz');
  const [asmtTimeLimit, setAsmtTimeLimit] = useState<number>(30);
  const [asmtPassMarks, setAsmtPassMarks] = useState<number>(5);
  const [asmtTotalMarks, setAsmtTotalMarks] = useState<number>(10);
  const [asmtMaxAttempts, setAsmtMaxAttempts] = useState<number>(2);
  const [asmtDeadline, setAsmtDeadline] = useState<string>(getDefaultFutureDateTime(14));
  const [asmtScheduledAt, setAsmtScheduledAt] = useState<string>(getDefaultFutureDateTime(2));
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [detectTabSwitching, setDetectTabSwitching] = useState(true);
  const [showAnswersAfterDeadline, setShowAnswersAfterDeadline] = useState(true);

  const [questionsDraft, setQuestionsDraft] = useState<AssessmentQuestionItem[]>([]);
  const [isDirty, setIsDirty] = useState(false);
  const [showUnsavedPrompt, setShowUnsavedPrompt] = useState(false);
  const [submittingAction, setSubmittingAction] = useState<AssessmentStatusType | null>(null);
  const [autoSaveTimestamp, setAutoSaveTimestamp] = useState<string | null>(null);

  // Question editor state (supports add & edit)
  const [editingQuestionIdx, setEditingQuestionIdx] = useState<number | null>(null);
  const [qType, setQType] = useState<AssessmentQuestionType>('MCQ');
  const [qPrompt, setQPrompt] = useState('');
  const [qTopic, setQTopic] = useState('');
  const [qPoints, setQPoints] = useState<number>(5);
  const [qExplanation, setQExplanation] = useState('');
  const [opt0, setOpt0] = useState('');
  const [opt1, setOpt1] = useState('');
  const [opt2, setOpt2] = useState('');
  const [opt3, setOpt3] = useState('');
  const [correctOptIndex, setCorrectOptIndex] = useState<number>(0);
  const [qCorrectAnswerText, setQCorrectAnswerText] = useState('');
  const [questionFormError, setQuestionFormError] = useState<string | null>(null);

  // Reusable Question Bank Modal
  const [isBankOpen, setIsBankOpen] = useState(false);
  const [bankQuestions, setBankQuestions] = useState<QuestionBankItem[]>([]);
  const [isLoadingBank, setIsLoadingBank] = useState(false);
  const [bankSearch, setBankSearch] = useState('');
  const [bankTypeFilter, setBankTypeFilter] = useState('ALL');

  // Preview Modal (for Trainer)
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [previewQIdx, setPreviewQIdx] = useState(0);
  const [previewAnswers, setPreviewAnswers] = useState<Record<number, string | number>>({});
  const [previewSubmitted, setPreviewSubmitted] = useState(false);

  // Sync default courseId once courses load
  useEffect(() => {
    if (!asmtCourseId && courses.length > 0) {
      setAsmtCourseId(courses[0].id);
    }
  }, [courses, asmtCourseId]);

  const selectedCourseObj = useMemo(
    () => courses.find((c) => c.id === asmtCourseId) || courses[0],
    [courses, asmtCourseId],
  );

  const questionsTotalMarks = useMemo(
    () => questionsDraft.reduce((s, q) => s + (Number(q.points) || 0), 0),
    [questionsDraft],
  );

  // Auto-save question draft to localStorage while editing (recovery aid only)
  useEffect(() => {
    if (viewState !== 'create' || !isDirty) return;
    const draftKey = `cc_asmt_draft_${editingAssessmentId || 'new'}`;
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(
          draftKey,
          JSON.stringify({
            asmtTitle,
            asmtInstructions,
            asmtCourseId,
            asmtModuleId,
            asmtType,
            asmtTimeLimit,
            asmtPassMarks,
            asmtTotalMarks,
            asmtMaxAttempts,
            asmtDeadline,
            asmtScheduledAt,
            shuffleQuestions,
            detectTabSwitching,
            showAnswersAfterDeadline,
            questionsDraft,
            savedAt: new Date().toISOString(),
          }),
        );
        setAutoSaveTimestamp(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      } catch {
        // Ignore storage quota errors
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [
    viewState,
    isDirty,
    editingAssessmentId,
    asmtTitle,
    asmtInstructions,
    asmtCourseId,
    asmtModuleId,
    asmtType,
    asmtTimeLimit,
    asmtPassMarks,
    asmtTotalMarks,
    asmtMaxAttempts,
    asmtDeadline,
    asmtScheduledAt,
    shuffleQuestions,
    detectTabSwitching,
    showAnswersAfterDeadline,
    questionsDraft,
  ]);

  const clearLocalDraft = (id: string | null) => {
    try {
      localStorage.removeItem(`cc_asmt_draft_${id || 'new'}`);
    } catch {
      // Ignore
    }
    setAutoSaveTimestamp(null);
  };

  const resetQuestionEditorForm = () => {
    setEditingQuestionIdx(null);
    setQType('MCQ');
    setQPrompt('');
    setQTopic('');
    setQPoints(5);
    setQExplanation('');
    setOpt0('');
    setOpt1('');
    setOpt2('');
    setOpt3('');
    setCorrectOptIndex(0);
    setQCorrectAnswerText('');
    setQuestionFormError(null);
  };

  const openCreateBuilder = () => {
    setEditingAssessmentId(null);
    setAsmtTitle('');
    setAsmtInstructions('');
    setAsmtCourseId(courses[0]?.id || '');
    setAsmtModuleId('');
    setAsmtType('Quick Quiz');
    setAsmtTimeLimit(30);
    setAsmtTotalMarks(10);
    setAsmtPassMarks(6);
    setAsmtMaxAttempts(2);
    setAsmtDeadline(getDefaultFutureDateTime(14));
    setAsmtScheduledAt(getDefaultFutureDateTime(2));
    setShuffleQuestions(false);
    setDetectTabSwitching(true);
    setShowAnswersAfterDeadline(true);
    setQuestionsDraft([]);
    resetQuestionEditorForm();

    // Restore unsaved draft if one exists
    try {
      const savedRaw = localStorage.getItem('cc_asmt_draft_new');
      if (savedRaw) {
        const parsed = JSON.parse(savedRaw);
        if (parsed && (parsed.asmtTitle || (parsed.questionsDraft && parsed.questionsDraft.length > 0))) {
          setAsmtTitle(parsed.asmtTitle || '');
          setAsmtInstructions(parsed.asmtInstructions || '');
          if (parsed.asmtCourseId) setAsmtCourseId(parsed.asmtCourseId);
          setAsmtModuleId(parsed.asmtModuleId || '');
          setAsmtType(parsed.asmtType || 'Quick Quiz');
          setAsmtTimeLimit(parsed.asmtTimeLimit || 30);
          setAsmtTotalMarks(parsed.asmtTotalMarks || 10);
          setAsmtPassMarks(parsed.asmtPassMarks || 6);
          setAsmtMaxAttempts(parsed.asmtMaxAttempts || 2);
          if (parsed.asmtDeadline) setAsmtDeadline(parsed.asmtDeadline);
          if (parsed.asmtScheduledAt) setAsmtScheduledAt(parsed.asmtScheduledAt);
          setShuffleQuestions(Boolean(parsed.shuffleQuestions));
          setDetectTabSwitching(parsed.detectTabSwitching !== false);
          setShowAnswersAfterDeadline(parsed.showAnswersAfterDeadline !== false);
          setQuestionsDraft(parsed.questionsDraft || []);
          setAutoSaveTimestamp('Restored local draft');
          setIsDirty(true);
          setViewState('create');
          return;
        }
      }
    } catch {
      // Ignore malformed draft
    }

    setIsDirty(false);
    setAutoSaveTimestamp(null);
    setViewState('create');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openEditBuilder = (asmt: TrainerAssessment) => {
    setEditingAssessmentId(asmt.id);
    setAsmtTitle(asmt.title);
    setAsmtInstructions(asmt.instructions || '');
    setAsmtCourseId(asmt.courseId || courses[0]?.id || '');
    setAsmtModuleId(asmt.moduleId || '');
    setAsmtType(asmt.type || 'Quick Quiz');
    setAsmtTimeLimit(asmt.timeLimitMinutes || 30);
    setAsmtTotalMarks(asmt.totalMarks || 100);
    setAsmtPassMarks(asmt.passMarks ?? 50);
    setAsmtMaxAttempts(asmt.maxAttempts || 1);
    setAsmtDeadline(toLocalDateTimeInput(asmt.deadline) || getDefaultFutureDateTime(14));
    setAsmtScheduledAt(toLocalDateTimeInput(asmt.scheduledAt) || getDefaultFutureDateTime(2));
    setShuffleQuestions(Boolean(asmt.shuffleQuestions));
    setDetectTabSwitching(asmt.detectTabSwitching !== false);
    setShowAnswersAfterDeadline(Boolean(asmt.showAnswersAfterDeadline));
    setQuestionsDraft(
      (asmt.questions || []).map((q, idx) => ({
        id: q.id || `q-${idx}`,
        prompt: q.prompt,
        type: q.type || 'MCQ',
        options: q.options || [],
        correctIndex: q.correctIndex ?? 0,
        correctAnswerText: q.correctAnswerText || '',
        points: q.points || 5,
        explanation: q.explanation || '',
        topic: q.topic || '',
        isReusable: q.isReusable !== false,
      })),
    );
    resetQuestionEditorForm();
    setIsDirty(false);
    setAutoSaveTimestamp(null);
    setViewState('create');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRequestExitBuilder = () => {
    if (isDirty) {
      setShowUnsavedPrompt(true);
    } else {
      setViewState('list');
    }
  };

  // Filtered list
  const filteredAssessments = useMemo(() => {
    return assessments.filter((a) => {
      if (filterTab !== 'All' && a.status !== filterTab) return false;
      if (courseFilter !== 'All' && a.courseId !== courseFilter) return false;
      if (typeFilter !== 'All' && a.type !== typeFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          a.title.toLowerCase().includes(q) ||
          a.courseTitle.toLowerCase().includes(q) ||
          (a.type || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [assessments, filterTab, courseFilter, typeFilter, searchQuery]);

  // Results fetcher
  const handleOpenResults = async (asmtId: string) => {
    setSelectedAssessmentId(asmtId);
    setViewState('results');
    setIsLoadingResults(true);
    setResultsData(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    try {
      const data = await trainerApi.getAssessmentResults(asmtId);
      setResultsData(data);
    } catch (err: any) {
      showToast(err?.message || 'Failed to load assessment analytics.');
    } finally {
      setIsLoadingResults(false);
    }
  };

  // Delete confirmation
  const handleConfirmDelete = async () => {
    if (!deleteModalAssessment) return;
    const target = deleteModalAssessment;
    try {
      await executeRowAction(target.id, 'delete', async () => {
        await deleteAssessment(target.id);
      });
      showToast(`Assessment "${target.title}" deleted permanently.`);
      setDeleteModalAssessment(null);
      setDeleteConfirmationChecked(false);
    } catch (err: any) {
      showToast(err?.message || `Failed to delete "${target.title}".`);
    }
  };

  // Quick Status Change (Publish / Unpublish / Archive)
  const handleQuickStatusTransition = async (asmt: TrainerAssessment, nextStatus: AssessmentStatusType) => {
    try {
      await executeRowAction(asmt.id, `status-${nextStatus}`, async () => {
        await updateAssessmentStatus(asmt.id, nextStatus);
      });
      const label = STATUS_BADGE_STYLES[nextStatus]?.label || nextStatus;
      showToast(`Assessment "${asmt.title}" moved to ${label}.`);
    } catch (err: any) {
      showToast(err?.message || `Unable to change status to ${nextStatus}.`);
    }
  };

  // Add / Update Question in Bank Draft
  const handleSaveQuestionDraft = () => {
    setQuestionFormError(null);
    if (!qPrompt.trim()) {
      setQuestionFormError('Question prompt is required.');
      return;
    }
    const pts = Number(qPoints);
    if (!Number.isInteger(pts) || pts <= 0) {
      setQuestionFormError('Marks must be a positive whole number (at least 1).');
      return;
    }

    let finalOptions: string[] = [];
    let finalCorrectIdx = correctOptIndex;
    let finalAnswerText = qCorrectAnswerText.trim();

    if (qType === 'MCQ') {
      const trimmed = [opt0.trim(), opt1.trim(), opt2.trim(), opt3.trim()];
      if (trimmed.some((o) => !o)) {
        setQuestionFormError('All 4 MCQ options (A, B, C, D) must be filled in.');
        return;
      }
      finalOptions = trimmed;
      if (finalCorrectIdx < 0 || finalCorrectIdx > 3) finalCorrectIdx = 0;
    } else if (qType === 'TRUE_FALSE') {
      finalOptions = ['True', 'False'];
      finalCorrectIdx = correctOptIndex === 1 ? 1 : 0;
    } else if (qType === 'SHORT_ANSWER') {
      if (!finalAnswerText) {
        setQuestionFormError('Please provide the expected answer key for Short Answer grading.');
        return;
      }
    }

    const newQuestion: AssessmentQuestionItem = {
      id:
        editingQuestionIdx !== null && questionsDraft[editingQuestionIdx]
          ? questionsDraft[editingQuestionIdx].id
          : `qd-${Date.now()}`,
      prompt: qPrompt.trim(),
      type: qType,
      options: finalOptions,
      correctIndex: finalCorrectIdx,
      correctAnswerText: finalAnswerText,
      points: pts,
      explanation: qExplanation.trim(),
      topic: qTopic.trim(),
      isReusable: true,
    };

    setQuestionsDraft((prev) => {
      if (editingQuestionIdx !== null) {
        return prev.map((item, idx) => (idx === editingQuestionIdx ? newQuestion : item));
      }
      return [...prev, newQuestion];
    });

    setIsDirty(true);
    resetQuestionEditorForm();
    showToast(editingQuestionIdx !== null ? 'Question updated.' : 'Question added to assessment.');
  };

  const handleEditQuestion = (idx: number) => {
    const q = questionsDraft[idx];
    if (!q) return;
    setEditingQuestionIdx(idx);
    setQType(q.type || 'MCQ');
    setQPrompt(q.prompt);
    setQTopic(q.topic || '');
    setQPoints(q.points || 5);
    setQExplanation(q.explanation || '');
    setOpt0(q.options[0] || '');
    setOpt1(q.options[1] || '');
    setOpt2(q.options[2] || '');
    setOpt3(q.options[3] || '');
    setCorrectOptIndex(q.correctIndex ?? 0);
    setQCorrectAnswerText(q.correctAnswerText || '');
    setQuestionFormError(null);
  };

  const handleDeleteQuestion = (idx: number) => {
    setQuestionsDraft((prev) => prev.filter((_, i) => i !== idx));
    if (editingQuestionIdx === idx) resetQuestionEditorForm();
    setIsDirty(true);
  };

  const handleMoveQuestion = (idx: number, direction: -1 | 1) => {
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= questionsDraft.length) return;
    setQuestionsDraft((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, moved);
      return copy;
    });
    setIsDirty(true);
  };

  // Load Question Bank Modal
  const handleOpenQuestionBank = async () => {
    setIsBankOpen(true);
    setIsLoadingBank(true);
    try {
      const items = await trainerApi.getQuestionBank({
        type: bankTypeFilter,
        search: bankSearch,
      });
      setBankQuestions(items);
    } catch (err: any) {
      showToast(err?.message || 'Failed to load reusable question bank.');
    } finally {
      setIsLoadingBank(false);
    }
  };

  const handleReuseQuestion = (bq: QuestionBankItem) => {
    const cloned: AssessmentQuestionItem = {
      id: `qd-bank-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      prompt: bq.prompt,
      type: bq.type,
      options: [...bq.options],
      correctIndex: bq.correctIndex,
      correctAnswerText: bq.correctAnswerText || '',
      points: bq.points,
      explanation: bq.explanation || '',
      topic: bq.topic || '',
      isReusable: true,
    };
    setQuestionsDraft((prev) => [...prev, cloned]);
    setIsDirty(true);
    showToast('Added question from bank.');
  };

  // Save / Publish / Schedule Assessment to Backend
  const handleSaveAssessmentSubmit = async (targetStatus: AssessmentStatusType) => {
    if (submittingAction !== null) return;

    if (!asmtTitle.trim()) {
      showToast('Assessment title is required.');
      return;
    }
    if (!asmtCourseId) {
      showToast('Please select an associated course.');
      return;
    }
    if (!Number.isInteger(Number(asmtTimeLimit)) || Number(asmtTimeLimit) <= 0) {
      showToast('Time limit must be at least 1 minute.');
      return;
    }
    if (!Number.isInteger(Number(asmtTotalMarks)) || Number(asmtTotalMarks) <= 0) {
      showToast('Total marks must be a positive integer.');
      return;
    }
    if (Number(asmtPassMarks) < 0 || Number(asmtPassMarks) > Number(asmtTotalMarks)) {
      showToast('Pass marks cannot exceed total marks.');
      return;
    }

    const isPublishing = targetStatus === 'LIVE' || targetStatus === 'SCHEDULED';
    if (isPublishing) {
      if (questionsDraft.length === 0) {
        showToast('Add at least one question before publishing or scheduling.');
        return;
      }
      if (questionsTotalMarks !== Number(asmtTotalMarks)) {
        showToast(
          `Sum of question marks (${questionsTotalMarks}) must equal Total Marks (${asmtTotalMarks}). Use "Sync Total Marks" first.`,
        );
        return;
      }
      if (targetStatus === 'SCHEDULED') {
        if (!asmtScheduledAt || new Date(asmtScheduledAt) <= new Date()) {
          showToast('Scheduled publication date & time must be in the future.');
          return;
        }
      }
      if (asmtDeadline && new Date(asmtDeadline) <= new Date()) {
        showToast('Submission deadline must be in the future.');
        return;
      }
      if (targetStatus === 'SCHEDULED' && asmtDeadline && new Date(asmtDeadline) <= new Date(asmtScheduledAt)) {
        showToast('Submission deadline must be after the scheduled start date.');
        return;
      }
    }

    const payload = {
      title: asmtTitle.trim(),
      instructions: asmtInstructions.trim(),
      courseId: asmtCourseId,
      moduleId: asmtModuleId || null,
      type: asmtType,
      status: targetStatus,
      timeLimitMinutes: Number(asmtTimeLimit),
      totalMarks: Number(asmtTotalMarks),
      passMarks: Number(asmtPassMarks),
      maxAttempts: Number(asmtMaxAttempts) || 1,
      deadline: asmtDeadline ? new Date(asmtDeadline).toISOString() : null,
      scheduledAt:
        targetStatus === 'SCHEDULED' && asmtScheduledAt
          ? new Date(asmtScheduledAt).toISOString()
          : null,
      shuffleQuestions,
      detectTabSwitching,
      showAnswersAfterDeadline,
      questions: questionsDraft.map((q, idx) => ({
        prompt: q.prompt,
        type: q.type,
        points: Number(q.points),
        sequenceNumber: idx + 1,
        explanation: q.explanation || '',
        topic: q.topic || '',
        options: q.options || [],
        correctIndex: q.correctIndex ?? 0,
        correctAnswerText: q.correctAnswerText || '',
        isReusable: q.isReusable !== false,
      })),
    };

    setSubmittingAction(targetStatus);
    try {
      if (editingAssessmentId) {
        await updateAssessment(editingAssessmentId, payload);
        showToast(
          `Assessment "${asmtTitle}" updated (${STATUS_BADGE_STYLES[targetStatus]?.label || targetStatus}).`,
        );
      } else {
        await addAssessment(payload);
        showToast(
          `Assessment "${asmtTitle}" saved (${STATUS_BADGE_STYLES[targetStatus]?.label || targetStatus}).`,
        );
      }
      clearLocalDraft(editingAssessmentId);
      setIsDirty(false);
      setViewState('list');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      showToast(err?.message || 'Failed to save assessment. Your draft is preserved.');
    } finally {
      setSubmittingAction(null);
    }
  };

  // Export CSV from real submissions (with formula-injection neutralization)
  const handleExportResultsCsv = () => {
    if (!resultsData || resultsData.submissions.length === 0) {
      showToast('No trainee submissions available to export.');
      return;
    }
    const escapeCsvField = (val: unknown) => {
      const str = val === null || val === undefined ? '' : String(val);
      const trimmedStart = str.replace(/^[\s\u00A0]+/, '');
      const safe = /^[=+\-@\t\r]/.test(trimmedStart) ? `'${str}` : str;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const headers = ['Trainee Name', 'Email', 'Division', 'Attempt #', 'Score', 'Max Marks', 'Percentage (%)', 'Result', 'Time Taken', 'Grading Status', 'Submitted At'];
    const rows = resultsData.submissions.map((s: any) => [
      s.traineeName,
      s.traineeEmail,
      s.division || 'Not provided',
      s.attemptNumber,
      s.score,
      s.maxScore,
      s.percentage,
      s.passed ? 'Passed' : 'Failed',
      s.timeTakenLabel || (s.timeTakenMins != null ? `${s.timeTakenMins} mins` : 'Not recorded'),
      s.gradingStatus,
      formatReadableDate(s.submittedAt),
    ]);
    const csv = [headers, ...rows].map((r) => r.map(escapeCsvField).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${resultsData.assessment.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_results.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Results CSV downloaded.');
  };

  // Open trainee attempt grading modal
  const handleOpenSubmissionModal = (sub: AssessmentResultsResponse['submissions'][number]) => {
    setSelectedSubmission(sub);
    const initialGrades: Record<string, { marksAwarded: number; feedback: string }> = {};
    sub.answers.forEach((ans) => {
      if (ans.answerId) {
        initialGrades[ans.answerId] = {
          marksAwarded: ans.marksAwarded,
          feedback: ans.feedback || '',
        };
      }
    });
    setGradeEdits(initialGrades);
  };

  const handleSaveManualGrades = async () => {
    if (!selectedSubmission || !resultsData) return;
    const grades = Object.entries(gradeEdits).map(([answerId, val]) => ({
      answerId,
      marksAwarded: Number(val.marksAwarded) || 0,
      feedback: val.feedback,
    }));
    if (grades.length === 0) return;

    setIsSavingGrade(true);
    try {
      await trainerApi.gradeAttempt(selectedSubmission.attemptId, grades);
      const refreshed = await trainerApi.getAssessmentResults(resultsData.assessment.id);
      setResultsData(refreshed);
      setSelectedSubmission(null);
      showToast('Grades updated and saved to database.');
    } catch (err: any) {
      showToast(err?.message || 'Failed to save grades.');
    } finally {
      setIsSavingGrade(false);
    }
  };

  const selectedAssessment =
    assessments.find((a) => a.id === selectedAssessmentId) || assessments[0];

  if (isLoading && viewState === 'list') {
    return (
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <div className="space-y-1.5">
            <div className="h-7 w-40 bg-slate-200/80 rounded-xl animate-pulse" />
            <div className="h-4 w-60 bg-slate-200/80 rounded-xl animate-pulse" />
          </div>
          <div className="h-9 w-36 bg-slate-200/80 rounded-xl animate-pulse" />
        </div>
        <TableSkeleton rows={6} cols={6} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* ================================================================= */}
      {/* VIEW 1: ASSESSMENTS LIST                                          */}
      {/* ================================================================= */}
      {viewState === 'list' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                Assessments & Evaluations
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                Create, schedule, and evaluate course quizzes, assignments, practice tests, and final exams.
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateBuilder}
              className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs sm:text-sm font-semibold transition-colors shadow-xs flex items-center justify-center gap-2 cursor-pointer self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Create assessment</span>
            </button>
          </div>

          {/* Filter Bar */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-100 text-xs">
              {(
                [
                  { id: 'All', label: 'All' },
                  { id: 'LIVE', label: 'Live' },
                  { id: 'SCHEDULED', label: 'Scheduled' },
                  { id: 'DRAFT', label: 'Draft' },
                  { id: 'COMPLETED', label: 'Completed' },
                  { id: 'ARCHIVED', label: 'Archived' },
                ] as const
              ).map((tab) => {
                const count =
                  tab.id === 'All'
                    ? assessments.length
                    : assessments.filter((a) => a.status === tab.id).length;
                const isActive = filterTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterTab(tab.id)}
                    className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1.5 ${
                      isActive
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded ${
                        isActive ? 'bg-slate-800 text-slate-200' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search assessment title, course, or type..."
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:border-blue-600 transition-colors"
                />
              </div>

              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-hidden focus:border-blue-600 cursor-pointer"
              >
                <option value="All">All Types</option>
                <option value="Quick Quiz">Quick Quiz</option>
                <option value="Assignment">Assignment</option>
                <option value="Practice Test">Practice Test</option>
                <option value="Final Evaluation">Final Evaluation</option>
              </select>

              <select
                value={courseFilter}
                onChange={(e) => setCourseFilter(e.target.value)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-hidden focus:border-blue-600 cursor-pointer"
              >
                <option value="All">All Courses</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Empty State or Table */}
          {filteredAssessments.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-12 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <FileQuestion className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">
                {assessments.length === 0 ? 'No assessments created yet' : 'No matching assessments'}
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {assessments.length === 0
                  ? 'Build your first assessment with MCQs, True/False, Short-Answer, or Descriptive questions and publish it directly to your trainees.'
                  : 'Try clearing your search or status/course filters to see available assessments.'}
              </p>
              <div className="pt-2 flex items-center justify-center gap-2">
                {assessments.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setFilterTab('All');
                      setSearchQuery('');
                      setCourseFilter('All');
                      setTypeFilter('All');
                    }}
                    className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    Reset filters
                  </button>
                )}
                <button
                  type="button"
                  onClick={openCreateBuilder}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold cursor-pointer"
                >
                  + Create assessment
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-600 border-collapse min-w-[820px]">
                  <thead className="bg-slate-50/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-200/80">
                    <tr>
                      <th className="py-3 px-4 sm:px-5">Assessment</th>
                      <th className="py-3 px-4">Type & Weight</th>
                      <th className="py-3 px-4">Submissions</th>
                      <th className="py-3 px-4">Pass Rate</th>
                      <th className="py-3 px-4">Deadline</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAssessments.map((asmt) => {
                      const badge = STATUS_BADGE_STYLES[asmt.status] || STATUS_BADGE_STYLES.DRAFT;
                      const isDeleting = isRowProcessing(asmt.id, 'delete');
                      const isUpdatingStatus =
                        isRowProcessing(asmt.id, 'status-LIVE') ||
                        isRowProcessing(asmt.id, 'status-DRAFT') ||
                        isRowProcessing(asmt.id, 'status-ARCHIVED');

                      return (
                        <tr key={asmt.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 px-4 sm:px-5">
                            <div className="font-semibold text-slate-900">{asmt.title}</div>
                            <div className="text-[11px] text-slate-400 mt-0.5 max-w-xs truncate">
                              {asmt.courseTitle}
                              {asmt.moduleTitle ? ` · ${asmt.moduleTitle}` : ''}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <span className="inline-block px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-semibold text-[10px]">
                              {asmt.type}
                            </span>
                            <span className="block text-[10px] text-slate-400 font-mono mt-1">
                              {asmt.questionsCount} Qs · {asmt.totalMarks} marks · {asmt.timeLimitMinutes}m
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900 tabular-nums">
                              {asmt.submissions} / {asmt.totalEnrolled}
                            </div>
                            <div className="w-20 bg-slate-100 h-1.5 rounded-full mt-1 overflow-hidden">
                              <div
                                className="bg-blue-600 h-full rounded-full"
                                style={{ width: `${asmt.submissionRate}%` }}
                              />
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-semibold text-slate-900 tabular-nums">
                              {asmt.submissions > 0 ? `${asmt.passRate}%` : '—'}
                            </span>
                            {asmt.submissions > 0 && (
                              <span className="block text-[10px] text-slate-400">
                                Avg {asmt.avgScore}%
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap text-slate-700 font-mono text-[11px]">
                            {asmt.status === 'SCHEDULED' && asmt.scheduledAt
                              ? `Starts: ${formatReadableDate(asmt.scheduledAt)}`
                              : formatReadableDate(asmt.deadline)}
                          </td>
                          <td className="py-3 px-4">
                            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded ${badge.className}`}>
                              {badge.label}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {asmt.status === 'DRAFT' && (
                                <button
                                  type="button"
                                  disabled={isUpdatingStatus}
                                  onClick={() => handleQuickStatusTransition(asmt, 'LIVE')}
                                  className="px-2 py-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                                  title="Publish Live"
                                >
                                  Publish
                                </button>
                              )}
                              {(asmt.status === 'LIVE' || asmt.status === 'SCHEDULED') && (
                                <button
                                  type="button"
                                  disabled={isUpdatingStatus}
                                  onClick={() => handleQuickStatusTransition(asmt, 'DRAFT')}
                                  className="px-2 py-1 text-[11px] font-semibold text-amber-700 bg-amber-50 hover:bg-amber-100 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                                  title="Unpublish to Draft"
                                >
                                  Unpublish
                                </button>
                              )}
                              {asmt.status === 'COMPLETED' && (
                                <button
                                  type="button"
                                  disabled={isUpdatingStatus}
                                  onClick={() => handleQuickStatusTransition(asmt, 'ARCHIVED')}
                                  className="px-2 py-1 text-[11px] font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                                  title="Archive completed assessment"
                                >
                                  Archive
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => openEditBuilder(asmt)}
                                className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                                title="Edit assessment & question bank"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                onClick={() => handleOpenResults(asmt.id)}
                                className="px-2.5 py-1 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors cursor-pointer flex items-center gap-1"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Results</span>
                              </button>

                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => {
                                  setDeleteModalAssessment(asmt);
                                  setDeleteConfirmationChecked(false);
                                }}
                                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                  isDeleting
                                    ? 'bg-rose-50 text-rose-500 cursor-wait'
                                    : 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                                }`}
                                title={isDeleting ? 'Deleting assessment...' : 'Delete assessment'}
                              >
                                {isDeleting ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-600" />
                                ) : (
                                  <Trash2 className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* VIEW 2: ASSESSMENT RESULTS & ANALYTICS (REAL DB RECORDS)          */}
      {/* ================================================================= */}
      {viewState === 'results' && selectedAssessment && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setViewState('list')}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Assessments</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openEditBuilder(resultsData?.assessment || selectedAssessment)}
                className="px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer flex items-center gap-1.5"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>
              <span
                className={`text-xs px-2.5 py-1 rounded-lg font-semibold ${
                  (STATUS_BADGE_STYLES[(resultsData?.assessment || selectedAssessment).status] || STATUS_BADGE_STYLES.DRAFT).className
                }`}
              >
                {(STATUS_BADGE_STYLES[(resultsData?.assessment || selectedAssessment).status] || STATUS_BADGE_STYLES.DRAFT).label}
              </span>
            </div>
          </div>

          {isLoadingResults ? (
            <TableSkeleton rows={5} cols={5} />
          ) : (
            (() => {
              const asmt = resultsData?.assessment || selectedAssessment;
              const distribution = resultsData?.distribution || [];
              const hardestQuestions = resultsData?.hardestQuestions || [];
              const submissions = resultsData?.submissions || [];
              const maxBandCount = Math.max(1, ...distribution.map((d) => d.count));

              return (
                <>
                  {/* Title Header & 4 Analytics KPI Cards */}
                  <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-2xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <span className="text-xs font-mono font-bold text-blue-700">
                          {asmt.courseTitle}
                        </span>
                        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">
                          {asmt.title} — Results & Analytics
                        </h1>
                        <p className="text-xs text-slate-500 mt-1">
                          Deadline: {formatReadableDate(asmt.deadline)} · Time limit: {asmt.timeLimitMinutes} mins · Pass marks: {asmt.passMarks}/{asmt.totalMarks}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={handleExportResultsCsv}
                        className="px-3.5 py-2 bg-slate-900 text-white rounded-xl text-xs font-semibold hover:bg-slate-800 transition-colors cursor-pointer self-start sm:self-auto flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Export Results CSV</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-5 mt-5 border-t border-slate-100">
                      <div className="p-3 bg-slate-50 rounded-xl">
                        <span className="text-[11px] text-slate-400 block">Total Submissions</span>
                        <span className="text-xl font-bold text-slate-900 tabular-nums">
                          {asmt.submissions} / {asmt.totalEnrolled}
                        </span>
                        <span className="text-[10px] text-emerald-600 block mt-0.5 font-medium">
                          {asmt.submissionRate}% response
                        </span>
                      </div>
                      <div className="p-3 bg-slate-50 rounded-xl">
                        <span className="text-[11px] text-slate-400 block">Pass Rate</span>
                        <span className="text-xl font-bold text-slate-900 tabular-nums">
                          {asmt.submissions > 0 ? `${asmt.passRate}%` : '—'}
                        </span>
                        <span className="text-[10px] text-slate-500 block mt-0.5">
                          Pass threshold: {asmt.passMarks} marks
                        </span>
                      </div>
                      <div className="p-3 bg-slate-50 rounded-xl">
                        <span className="text-[11px] text-slate-400 block">Average Score</span>
                        <span className="text-xl font-bold text-slate-900 tabular-nums">
                          {asmt.submissions > 0 ? `${asmt.avgScore}%` : '—'}
                        </span>
                        <span className="text-[10px] text-slate-500 block mt-0.5">
                          Out of {asmt.totalMarks} marks
                        </span>
                      </div>
                      <div className="p-3 bg-slate-50 rounded-xl">
                        <span className="text-[11px] text-slate-400 block">Avg. Completion Time</span>
                        <span className="text-xl font-bold text-slate-900 tabular-nums">
                          {asmt.submissions > 0 ? `${asmt.avgTimeMins} min` : '—'}
                        </span>
                        <span className="text-[10px] text-slate-500 block mt-0.5">
                          Limit: {asmt.timeLimitMinutes} min
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Score Distribution & Hardest Questions */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs">
                      <h3 className="text-sm font-bold text-slate-900">Score Distribution Histogram</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Categorized across {submissions.length} evaluated submission{submissions.length === 1 ? '' : 's'}
                      </p>

                      {submissions.length === 0 ? (
                        <div className="py-10 text-center text-xs text-slate-400">
                          No submissions yet to compute score bands.
                        </div>
                      ) : (
                        <div className="mt-5 space-y-3">
                          {distribution.map((band) => (
                            <div key={band.range} className="space-y-1 text-xs">
                              <div className="flex items-center justify-between">
                                <span className="font-medium text-slate-700">{band.range}%</span>
                                <span className="font-bold text-slate-900 tabular-nums">
                                  {band.count} ({band.pct}%)
                                </span>
                              </div>
                              <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                                <div
                                  className="bg-blue-600 h-full rounded-full transition-all"
                                  style={{ width: `${Math.round((band.count / maxBandCount) * 100)}%` }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs">
                      <h3 className="text-sm font-bold text-slate-900">Hardest Questions Analysis</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Lowest accuracy rates across trainee responses
                      </p>

                      {hardestQuestions.length === 0 ? (
                        <div className="py-10 text-center text-xs text-slate-400">
                          Question difficulty metrics appear once trainees submit answers.
                        </div>
                      ) : (
                        <div className="mt-4 space-y-3 text-xs">
                          {hardestQuestions.map((hq) => (
                            <div key={hq.questionId} className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                              <div className="flex items-center justify-between gap-2">
                                <span className={`font-bold ${hq.correctPct < 50 ? 'text-rose-600' : 'text-amber-600'}`}>
                                  Q{hq.questionNumber}: {hq.prompt}
                                </span>
                                <span className="font-semibold text-slate-900 tabular-nums shrink-0">
                                  {hq.correctPct}% correct
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 mt-1">
                                Topic: {hq.topic} · {hq.totalResponses} responses
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Submissions Table */}
                  <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
                    <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">Trainee Submissions</h3>
                        <p className="text-xs text-slate-500">
                          Live database attempt records, auto-graded results, and manual answer grading
                        </p>
                      </div>
                      <span className="text-xs text-slate-500 tabular-nums">
                        {submissions.length} record{submissions.length === 1 ? '' : 's'}
                      </span>
                    </div>

                    {submissions.length === 0 ? (
                      <div className="p-10 text-center text-xs text-slate-400">
                        No trainees have submitted this assessment yet.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs text-slate-600 border-collapse min-w-[700px]">
                          <thead className="bg-slate-50/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-200/80">
                            <tr>
                              <th className="py-3 px-4 sm:px-5">Trainee</th>
                              <th className="py-3 px-4">Division</th>
                              <th className="py-3 px-4">Time Spent</th>
                              <th className="py-3 px-4">Score</th>
                              <th className="py-3 px-4">Status</th>
                              <th className="py-3 px-4 text-right">Answer Sheet</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {submissions.map((sub) => (
                              <tr key={sub.attemptId} className="hover:bg-slate-50/70 transition-colors">
                                <td className="py-3 px-4 sm:px-5">
                                  <div className="font-semibold text-slate-900">{sub.traineeName}</div>
                                  <div className="text-[11px] text-slate-400">
                                    {sub.traineeEmail} · Attempt #{sub.attemptNumber}
                                  </div>
                                </td>
                                <td className="py-3 px-4 text-slate-700">{sub.division}</td>
                                <td className="py-3 px-4 font-mono text-[11px] tabular-nums">
                                  {(sub as any).timeTakenLabel || (sub.timeTakenMins != null ? `${sub.timeTakenMins} min` : 'Not recorded')}
                                  {sub.tabSwitchCount > 0 && (
                                    <span className="block text-[10px] text-amber-600">
                                      {sub.tabSwitchCount} tab switch{sub.tabSwitchCount > 1 ? 'es' : ''}
                                    </span>
                                  )}
                                </td>
                                <td className="py-3 px-4">
                                  <span className="font-bold text-slate-900 tabular-nums">
                                    {sub.score} / {sub.maxScore} ({sub.percentage}%)
                                  </span>
                                  {(sub.gradingStatus === 'PENDING_REVIEW' || sub.gradingStatus === 'PENDING') && (
                                    <span className="block text-[10px] text-amber-600 font-semibold">
                                      Needs manual review
                                    </span>
                                  )}
                                  {sub.gradingStatus === 'PARTIALLY_GRADED' && (
                                    <span className="block text-[10px] text-blue-600 font-semibold">
                                      Partially graded
                                    </span>
                                  )}
                                </td>
                                <td className="py-3 px-4">
                                  <span
                                    className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                                      sub.passed
                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                                    }`}
                                  >
                                    {sub.passed ? 'Passed' : 'Failed'}
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-right">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenSubmissionModal(sub)}
                                    className="px-2.5 py-1 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer"
                                  >
                                    {sub.gradingStatus === 'PENDING_REVIEW' || sub.gradingStatus === 'PENDING' || sub.gradingStatus === 'PARTIALLY_GRADED'
                                      ? 'Grade & Review'
                                      : 'View answers'}
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              );
            })()
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* VIEW 3: CREATE / EDIT ASSESSMENT BUILDER                          */}
      {/* ================================================================= */}
      {viewState === 'create' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleRequestExitBuilder}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Assessments</span>
            </button>
            <div className="flex items-center gap-3 text-xs">
              {autoSaveTimestamp && (
                <span className="text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200 font-medium">
                  Draft auto-saved ({autoSaveTimestamp})
                </span>
              )}
              {isDirty && (
                <span className="text-amber-700 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200 font-medium">
                  Unsaved changes
                </span>
              )}
              <span className="text-slate-500 font-semibold">
                {editingAssessmentId ? 'Edit Assessment' : 'New Assessment'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            {/* Left 2 Cols: Details + Settings + Question Bank Editor */}
            <div className="lg:col-span-2 space-y-6">
              {/* Card 1: Assessment Details */}
              <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-slate-900">Assessment Details</h2>
                  <div className="flex flex-wrap gap-1.5">
                    {(['Quick Quiz', 'Assignment', 'Practice Test', 'Final Evaluation'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => {
                          setAsmtType(t);
                          setIsDirty(true);
                        }}
                        className={`px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                          asmtType === t
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Assessment Title <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={asmtTitle}
                    onChange={(e) => {
                      setAsmtTitle(e.target.value);
                      setIsDirty(true);
                    }}
                    placeholder="e.g. Cyclone Track Analysis Mid-Term Evaluation"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 focus:outline-hidden focus:border-blue-600"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Associated Course <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={asmtCourseId}
                      onChange={(e) => {
                        setAsmtCourseId(e.target.value);
                        setAsmtModuleId('');
                        setIsDirty(true);
                      }}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 cursor-pointer"
                    >
                      {courses.length === 0 ? (
                        <option value="">No trainer courses found</option>
                      ) : (
                        courses.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.title}
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Course Module (Optional)
                    </label>
                    <select
                      value={asmtModuleId}
                      onChange={(e) => {
                        setAsmtModuleId(e.target.value);
                        setIsDirty(true);
                      }}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 cursor-pointer"
                    >
                      <option value="">All Course Modules</option>
                      {(selectedCourseObj?.modules || []).map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Candidate Instructions
                  </label>
                  <textarea
                    rows={2}
                    value={asmtInstructions}
                    onChange={(e) => {
                      setAsmtInstructions(e.target.value);
                      setIsDirty(true);
                    }}
                    placeholder="Instructions shown to trainees before starting (e.g. Read all synoptic charts carefully, no external references)..."
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-hidden focus:border-blue-600"
                  />
                </div>
              </div>

              {/* Card 2: Settings & Timing Rules */}
              <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
                <h2 className="text-base font-bold text-slate-900">Settings & Evaluation Rules</h2>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Time Limit (mins)</label>
                    <input
                      type="number"
                      min={1}
                      value={asmtTimeLimit}
                      onChange={(e) => {
                        setAsmtTimeLimit(Math.max(1, Number(e.target.value)));
                        setIsDirty(true);
                      }}
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Max Attempts</label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={asmtMaxAttempts}
                      onChange={(e) => {
                        setAsmtMaxAttempts(Math.max(1, Number(e.target.value)));
                        setIsDirty(true);
                      }}
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Pass Marks</label>
                    <input
                      type="number"
                      min={0}
                      value={asmtPassMarks}
                      onChange={(e) => {
                        setAsmtPassMarks(Math.max(0, Number(e.target.value)));
                        setIsDirty(true);
                      }}
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Total Marks</label>
                    <input
                      type="number"
                      min={1}
                      value={asmtTotalMarks}
                      onChange={(e) => {
                        setAsmtTotalMarks(Math.max(1, Number(e.target.value)));
                        setIsDirty(true);
                      }}
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Submission Deadline
                    </label>
                    <input
                      type="datetime-local"
                      value={asmtDeadline}
                      onChange={(e) => {
                        setAsmtDeadline(e.target.value);
                        setIsDirty(true);
                      }}
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Schedule Publication Time (for Scheduled mode)
                    </label>
                    <input
                      type="datetime-local"
                      value={asmtScheduledAt}
                      onChange={(e) => {
                        setAsmtScheduledAt(e.target.value);
                        setIsDirty(true);
                      }}
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                    />
                  </div>
                </div>

                {/* Security & Display Toggles */}
                <div className="divide-y divide-slate-100 pt-1 text-xs">
                  <label className="py-2.5 flex items-center justify-between cursor-pointer">
                    <div>
                      <span className="font-semibold text-slate-800 block">Shuffle questions</span>
                      <span className="text-[11px] text-slate-400">Different order for each trainee</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={shuffleQuestions}
                      onChange={(e) => {
                        setShuffleQuestions(e.target.checked);
                        setIsDirty(true);
                      }}
                      className="w-4 h-4 rounded text-blue-600 cursor-pointer"
                    />
                  </label>
                  <label className="py-2.5 flex items-center justify-between cursor-pointer">
                    <div>
                      <span className="font-semibold text-slate-800 block">Detect tab switching</span>
                      <span className="text-[11px] text-slate-400">Flag attempts that leave the assessment tab</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={detectTabSwitching}
                      onChange={(e) => {
                        setDetectTabSwitching(e.target.checked);
                        setIsDirty(true);
                      }}
                      className="w-4 h-4 rounded text-blue-600 cursor-pointer"
                    />
                  </label>
                  <label className="py-2.5 flex items-center justify-between cursor-pointer">
                    <div>
                      <span className="font-semibold text-slate-800 block">Show answers after deadline</span>
                      <span className="text-[11px] text-slate-400">Trainees can review correct keys & explanations</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={showAnswersAfterDeadline}
                      onChange={(e) => {
                        setShowAnswersAfterDeadline(e.target.checked);
                        setIsDirty(true);
                      }}
                      className="w-4 h-4 rounded text-blue-600 cursor-pointer"
                    />
                  </label>
                </div>
              </div>

              {/* Card 3: Question Bank Editor */}
              <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Question Bank Editor</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {questionsDraft.length} question{questionsDraft.length === 1 ? '' : 's'} ·{' '}
                      <strong className={questionsTotalMarks === asmtTotalMarks ? 'text-emerald-700' : 'text-amber-600'}>
                        {questionsTotalMarks} total marks
                      </strong>{' '}
                      (Configured: {asmtTotalMarks})
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {questionsDraft.length > 0 && questionsTotalMarks !== asmtTotalMarks && (
                      <button
                        type="button"
                        onClick={() => {
                          setAsmtTotalMarks(questionsTotalMarks);
                          if (asmtPassMarks > questionsTotalMarks) {
                            setAsmtPassMarks(Math.max(1, Math.round(questionsTotalMarks * 0.6)));
                          }
                          setIsDirty(true);
                          showToast(`Total Marks synced to ${questionsTotalMarks}.`);
                        }}
                        className="px-2.5 py-1.5 text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 rounded-xl cursor-pointer"
                      >
                        Sync Total Marks ({questionsTotalMarks})
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleOpenQuestionBank}
                      className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl flex items-center gap-1.5 cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Reuse from Bank</span>
                    </button>
                  </div>
                </div>

                {/* Draft Questions List with Edit, Reorder, Delete */}
                <div className="space-y-3">
                  {questionsDraft.map((q, idx) => (
                    <div
                      key={q.id}
                      className={`p-3.5 rounded-xl border text-xs space-y-2 transition-colors ${
                        editingQuestionIdx === idx
                          ? 'bg-blue-50/40 border-blue-300'
                          : 'bg-slate-50 border-slate-200/80'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 font-bold text-[10px]">
                              Q{idx + 1}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 font-semibold text-[10px]">
                              {QUESTION_TYPE_LABELS[q.type] || q.type}
                            </span>
                            {q.topic && (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-medium">
                                {q.topic}
                              </span>
                            )}
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                              {q.points} mark{q.points === 1 ? '' : 's'}
                            </span>
                          </div>
                          <p className="font-semibold text-slate-900 pt-0.5">{q.prompt}</p>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveQuestion(idx, -1)}
                            className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                            title="Move up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === questionsDraft.length - 1}
                            onClick={() => handleMoveQuestion(idx, 1)}
                            className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                            title="Move down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleEditQuestion(idx)}
                            className="p-1 text-slate-500 hover:text-blue-600 cursor-pointer"
                            title="Edit question"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteQuestion(idx)}
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                            title="Delete question"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {(q.type === 'MCQ' || q.type === 'TRUE_FALSE') && q.options.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pl-1 text-[11px]">
                          {q.options.map((opt, oIdx) => (
                            <div
                              key={oIdx}
                              className={`p-1.5 rounded-md ${
                                oIdx === q.correctIndex
                                  ? 'bg-emerald-100 text-emerald-800 font-medium border border-emerald-300'
                                  : 'bg-white text-slate-600 border border-slate-200/70'
                              }`}
                            >
                              {String.fromCharCode(65 + oIdx)}. {opt}
                            </div>
                          ))}
                        </div>
                      )}

                      {q.type === 'SHORT_ANSWER' && (
                        <div className="text-[11px] bg-emerald-50 text-emerald-800 px-2.5 py-1.5 rounded-md border border-emerald-200">
                          Accepted Answer Key: <strong>{q.correctAnswerText}</strong>
                        </div>
                      )}

                      {q.type === 'DESCRIPTIVE' && (
                        <div className="text-[11px] bg-slate-100 text-slate-700 px-2.5 py-1.5 rounded-md">
                          Descriptive subjective response · Rubric:{' '}
                          <strong>{q.correctAnswerText || 'Manual trainer evaluation'}</strong>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Add / Edit Question Form */}
                <div className="p-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/50 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">
                      {editingQuestionIdx !== null
                        ? `Editing Question ${editingQuestionIdx + 1}`
                        : '+ Add Question'}
                    </span>

                    <div className="flex flex-wrap gap-1">
                      {(['MCQ', 'TRUE_FALSE', 'SHORT_ANSWER', 'DESCRIPTIVE'] as const).map((qt) => (
                        <button
                          key={qt}
                          type="button"
                          onClick={() => {
                            setQType(qt);
                            setQuestionFormError(null);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                            qType === qt
                              ? 'bg-slate-900 text-white'
                              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {QUESTION_TYPE_LABELS[qt]}
                        </button>
                      ))}
                    </div>
                  </div>

                  {questionFormError && (
                    <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                      {questionFormError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                    <div className="sm:col-span-7">
                      <input
                        type="text"
                        value={qPrompt}
                        onChange={(e) => setQPrompt(e.target.value)}
                        placeholder="Enter question prompt..."
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <input
                        type="text"
                        value={qTopic}
                        onChange={(e) => setQTopic(e.target.value)}
                        placeholder="Topic tag (optional)"
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <input
                        type="number"
                        min={1}
                        value={qPoints}
                        onChange={(e) => setQPoints(Math.max(1, Number(e.target.value)))}
                        placeholder="Marks"
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl"
                        title="Question marks"
                      />
                    </div>
                  </div>

                  {qType === 'MCQ' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {[
                        { val: opt0, setter: setOpt0, label: 'Option A', idx: 0 },
                        { val: opt1, setter: setOpt1, label: 'Option B', idx: 1 },
                        { val: opt2, setter: setOpt2, label: 'Option C', idx: 2 },
                        { val: opt3, setter: setOpt3, label: 'Option D', idx: 3 },
                      ].map((optItem) => (
                        <div key={optItem.idx} className="flex items-center gap-1.5">
                          <input
                            type="radio"
                            name="correctOpt"
                            checked={correctOptIndex === optItem.idx}
                            onChange={() => setCorrectOptIndex(optItem.idx)}
                            className="cursor-pointer"
                            title="Mark as correct option"
                          />
                          <input
                            type="text"
                            value={optItem.val}
                            onChange={(e) => optItem.setter(e.target.value)}
                            placeholder={`${optItem.label}...`}
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {qType === 'TRUE_FALSE' && (
                    <div className="flex items-center gap-4 text-xs bg-white p-2.5 rounded-xl border border-slate-200">
                      <span className="font-semibold text-slate-700">Correct Answer:</span>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          name="tfCorrect"
                          checked={correctOptIndex === 0}
                          onChange={() => setCorrectOptIndex(0)}
                        />
                        <span>True</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          name="tfCorrect"
                          checked={correctOptIndex === 1}
                          onChange={() => setCorrectOptIndex(1)}
                        />
                        <span>False</span>
                      </label>
                    </div>
                  )}

                  {qType === 'SHORT_ANSWER' && (
                    <input
                      type="text"
                      value={qCorrectAnswerText}
                      onChange={(e) => setQCorrectAnswerText(e.target.value)}
                      placeholder="Expected answer key (use | for multiple accepted answers, e.g. Eye | Eye wall)"
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl"
                    />
                  )}

                  {qType === 'DESCRIPTIVE' && (
                    <textarea
                      rows={2}
                      value={qCorrectAnswerText}
                      onChange={(e) => setQCorrectAnswerText(e.target.value)}
                      placeholder="Model answer / grading rubric for trainer evaluation (optional)..."
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl"
                    />
                  )}

                  <input
                    type="text"
                    value={qExplanation}
                    onChange={(e) => setQExplanation(e.target.value)}
                    placeholder="Answer explanation shown to trainees after review (optional)..."
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl"
                  />

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSaveQuestionDraft}
                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                    >
                      {editingQuestionIdx !== null ? 'Update Question' : 'Add Question to Assessment'}
                    </button>
                    {editingQuestionIdx !== null && (
                      <button
                        type="button"
                        onClick={resetQuestionEditorForm}
                        className="px-3 py-1.5 text-xs font-semibold text-slate-600 bg-slate-200 hover:bg-slate-300 rounded-lg cursor-pointer"
                      >
                        Cancel Edit
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Right 1 Col: Summary & Publishing */}
            <div className="space-y-4 lg:sticky lg:top-6">
              <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
                <h3 className="text-sm font-bold text-slate-900">Summary & Publishing</h3>

                <div className="space-y-2 text-xs">
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500">Questions</span>
                    <strong className="text-slate-900 tabular-nums">{questionsDraft.length}</strong>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500">Marks Total</span>
                    <strong
                      className={`tabular-nums ${
                        questionsTotalMarks === asmtTotalMarks ? 'text-emerald-700' : 'text-amber-600'
                      }`}
                    >
                      {questionsTotalMarks} / {asmtTotalMarks}
                    </strong>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500">Time Limit</span>
                    <strong className="text-slate-900 tabular-nums">{asmtTimeLimit} mins</strong>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500">Pass Threshold</span>
                    <strong className="text-slate-900 tabular-nums">
                      {asmtPassMarks} / {asmtTotalMarks}
                    </strong>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-500">Course Enrolled</span>
                    <strong className="text-slate-900 tabular-nums">
                      {selectedCourseObj?.enrolled || 0} trainees
                    </strong>
                  </div>
                </div>

                {/* Safe Publishing Validation Checklist */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 space-y-1.5 text-[11px]">
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2
                      className={`w-3.5 h-3.5 ${asmtTitle.trim() ? 'text-emerald-600' : 'text-slate-300'}`}
                    />
                    <span className={asmtTitle.trim() ? 'text-slate-700' : 'text-slate-400'}>
                      Title provided
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2
                      className={`w-3.5 h-3.5 ${questionsDraft.length > 0 ? 'text-emerald-600' : 'text-slate-300'}`}
                    />
                    <span className={questionsDraft.length > 0 ? 'text-slate-700' : 'text-slate-400'}>
                      At least 1 question drafted
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2
                      className={`w-3.5 h-3.5 ${
                        questionsDraft.length > 0 && questionsTotalMarks === asmtTotalMarks
                          ? 'text-emerald-600'
                          : 'text-amber-500'
                      }`}
                    />
                    <span
                      className={
                        questionsDraft.length > 0 && questionsTotalMarks === asmtTotalMarks
                          ? 'text-slate-700'
                          : 'text-amber-700'
                      }
                    >
                      Question marks match Total Marks
                    </span>
                  </div>
                </div>

                <div className="pt-1 space-y-2">
                  <button
                    type="button"
                    disabled={submittingAction !== null}
                    onClick={() => handleSaveAssessmentSubmit('LIVE')}
                    className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors cursor-pointer flex items-center justify-center gap-2"
                  >
                    {submittingAction === 'LIVE' ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Publishing Live...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" />
                        <span>Publish Assessment Live</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={submittingAction !== null}
                    onClick={() => handleSaveAssessmentSubmit('SCHEDULED')}
                    className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors cursor-pointer flex items-center justify-center gap-2"
                  >
                    {submittingAction === 'SCHEDULED' ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Scheduling...</span>
                      </>
                    ) : (
                      <>
                        <Calendar className="w-3.5 h-3.5" />
                        <span>Schedule Publication</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={submittingAction !== null}
                    onClick={() => handleSaveAssessmentSubmit('DRAFT')}
                    className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 text-slate-700 rounded-xl text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2"
                  >
                    {submittingAction === 'DRAFT' ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Saving Draft...</span>
                      </>
                    ) : (
                      <span>Save as Draft</span>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={questionsDraft.length === 0}
                    onClick={() => {
                      setPreviewQIdx(0);
                      setPreviewAnswers({});
                      setPreviewSubmitted(false);
                      setIsPreviewOpen(true);
                    }}
                    className="w-full py-2 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-40 text-slate-700 rounded-xl text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Preview as Trainee</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODALS                                                            */}
      {/* ================================================================= */}

      {/* Delete Confirmation Modal */}
      {deleteModalAssessment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-[calc(100vw-2rem)] sm:max-w-md p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="flex-1">
                <h3 className="text-base font-bold text-slate-900">Delete this assessment?</h3>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                  Are you sure you want to delete{' '}
                  <strong className="text-slate-900">'{deleteModalAssessment.title}'</strong>?{' '}
                  This assessment currently has{' '}
                  <strong className="text-slate-900">
                    {deleteModalAssessment.submissions} trainee submission
                    {deleteModalAssessment.submissions === 1 ? '' : 's'}
                  </strong>
                  . This action is permanent.
                </p>

                <div className="mt-4 pt-3 border-t border-slate-100">
                  <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={deleteConfirmationChecked}
                      onChange={(e) => setDeleteConfirmationChecked(e.target.checked)}
                      className="mt-0.5 rounded text-rose-600 cursor-pointer"
                    />
                    <span>I understand this will permanently delete all questions and attempts.</span>
                  </label>
                </div>

                <div className="mt-5 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteModalAssessment(null);
                      setDeleteConfirmationChecked(false);
                    }}
                    className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!deleteConfirmationChecked || isRowProcessing(deleteModalAssessment.id, 'delete')}
                    onClick={handleConfirmDelete}
                    className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:bg-slate-200 disabled:text-slate-400 rounded-xl shadow-xs cursor-pointer flex items-center gap-1.5"
                  >
                    {isRowProcessing(deleteModalAssessment.id, 'delete') && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    )}
                    <span>Delete assessment</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Unsaved Changes Warning Modal */}
      {showUnsavedPrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-sm p-6 space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">Unsaved assessment edits</h3>
                <p className="text-xs text-slate-500 mt-1">
                  You have unsaved changes in this assessment builder. Do you want to leave and discard them?
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowUnsavedPrompt(false)}
                className="px-3.5 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl cursor-pointer"
              >
                Keep Editing
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowUnsavedPrompt(false);
                  setIsDirty(false);
                  setViewState('list');
                }}
                className="px-3.5 py-2 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded-xl cursor-pointer"
              >
                Leave Builder
              </button>
            </div>
          </div>
        </div>
      )}

      {/* View & Grade Trainee Submission Modal */}
      {selectedSubmission && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-[calc(100vw-2rem)] sm:max-w-2xl max-h-[88vh] overflow-y-auto p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Submission Review: {selectedSubmission.traineeName}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedSubmission.division} · Score:{' '}
                  <strong className="text-slate-900">
                    {selectedSubmission.score} / {selectedSubmission.maxScore} ({selectedSubmission.percentage}%)
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSubmission(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              {selectedSubmission.answers.map((ans) => {
                const editState = ans.answerId ? gradeEdits[ans.answerId] : undefined;
                return (
                  <div
                    key={ans.questionId}
                    className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 text-xs space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-semibold text-slate-900">
                        Q{ans.questionNumber}: {ans.prompt}
                      </span>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded font-bold shrink-0 ${
                          ans.isCorrect ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {ans.marksAwarded} / {ans.points} pts
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-600 space-y-1">
                      <div>
                        Trainee Response:{' '}
                        <strong className={ans.isCorrect ? 'text-emerald-700' : 'text-slate-900'}>
                          {ans.chosen}
                        </strong>
                      </div>
                      <div className="text-emerald-700">Expected / Key: {ans.correct}</div>
                    </div>

                    {ans.answerId && editState && (ans.type === 'DESCRIPTIVE' || ans.type === 'SHORT_ANSWER') && (
                      <div className="pt-2 border-t border-slate-200/70 grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
                        <div className="sm:col-span-1">
                          <label className="text-[10px] text-slate-500 block">Award Marks (0-{ans.points})</label>
                          <input
                            type="number"
                            min={0}
                            max={ans.points}
                            step={0.5}
                            value={editState.marksAwarded}
                            onChange={(e) =>
                              setGradeEdits((prev) => ({
                                ...prev,
                                [ans.answerId!]: {
                                  ...prev[ans.answerId!],
                                  marksAwarded: Math.min(ans.points, Math.max(0, Number(e.target.value))),
                                },
                              }))
                            }
                            className="w-full px-2 py-1 text-xs bg-white border border-slate-200 rounded-lg"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label className="text-[10px] text-slate-500 block">Trainer Feedback</label>
                          <input
                            type="text"
                            value={editState.feedback}
                            onChange={(e) =>
                              setGradeEdits((prev) => ({
                                ...prev,
                                [ans.answerId!]: {
                                  ...prev[ans.answerId!],
                                  feedback: e.target.value,
                                },
                              }))
                            }
                            placeholder="Optional grading remarks..."
                            className="w-full px-2.5 py-1 text-xs bg-white border border-slate-200 rounded-lg"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedSubmission(null)}
                className="px-4 py-2 text-xs font-semibold bg-slate-100 text-slate-700 rounded-xl hover:bg-slate-200 cursor-pointer"
              >
                Close
              </button>
              {selectedSubmission.answers.some((a) => a.type === 'DESCRIPTIVE' || a.type === 'SHORT_ANSWER') && (
                <button
                  type="button"
                  disabled={isSavingGrade}
                  onClick={handleSaveManualGrades}
                  className="px-4 py-2 text-xs font-semibold bg-blue-600 text-white rounded-xl hover:bg-blue-700 cursor-pointer flex items-center gap-1.5"
                >
                  {isSavingGrade && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Grades</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Reusable Question Bank Modal */}
      {isBankOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Reusable Question Bank</h3>
                <p className="text-xs text-slate-500">
                  Import validated questions from your other assessments
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsBankOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={bankSearch}
                onChange={(e) => setBankSearch(e.target.value)}
                placeholder="Search question prompt or topic..."
                className="flex-1 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
              />
              <select
                value={bankTypeFilter}
                onChange={(e) => setBankTypeFilter(e.target.value)}
                className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
              >
                <option value="ALL">All Question Types</option>
                <option value="MCQ">MCQ</option>
                <option value="TRUE_FALSE">True / False</option>
                <option value="SHORT_ANSWER">Short Answer</option>
                <option value="DESCRIPTIVE">Descriptive</option>
              </select>
              <button
                type="button"
                onClick={handleOpenQuestionBank}
                className="px-3.5 py-2 text-xs font-semibold bg-slate-900 text-white rounded-xl cursor-pointer"
              >
                Search
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {isLoadingBank ? (
                <div className="py-10 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading reusable questions...</span>
                </div>
              ) : bankQuestions.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  No matching questions found in the bank yet.
                </div>
              ) : (
                bankQuestions.map((bq) => (
                  <div
                    key={bq.id}
                    className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 font-semibold text-[10px]">
                          {QUESTION_TYPE_LABELS[bq.type] || bq.type}
                        </span>
                        <span className="text-[10px] font-mono text-slate-500">{bq.points} pts</span>
                        {bq.sourceCourseTitle && (
                          <span className="text-[10px] text-slate-400 truncate max-w-[200px]">
                            · {bq.sourceCourseTitle}
                          </span>
                        )}
                      </div>
                      <p className="font-semibold text-slate-900">{bq.prompt}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleReuseQuestion(bq)}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[11px] font-semibold shrink-0 cursor-pointer"
                    >
                      + Insert
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Trainee Assessment Preview Modal (Trainer Side) */}
      {isPreviewOpen && questionsDraft.length > 0 && (
        <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between">
              <div>
                <span className="text-[10px] uppercase tracking-wider text-blue-300 font-bold">
                  Trainee Exam Preview (Simulation)
                </span>
                <h3 className="text-sm font-bold">{asmtTitle || 'Untitled Assessment'}</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsPreviewOpen(false)}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Close Preview
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {asmtInstructions && (
                <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-900">
                  <strong>Instructions:</strong> {asmtInstructions}
                </div>
              )}

              {(() => {
                const pq = questionsDraft[previewQIdx] || questionsDraft[0];
                return (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="font-bold uppercase">
                        Question {previewQIdx + 1} of {questionsDraft.length} ({QUESTION_TYPE_LABELS[pq.type]})
                      </span>
                      <span className="font-mono font-semibold text-slate-700">{pq.points} marks</span>
                    </div>
                    <h4 className="text-base font-bold text-slate-900">{pq.prompt}</h4>

                    {(pq.type === 'MCQ' || pq.type === 'TRUE_FALSE') && (
                      <div className="space-y-2">
                        {pq.options.map((opt, oIdx) => {
                          const selected = previewAnswers[previewQIdx] === oIdx;
                          return (
                            <button
                              key={oIdx}
                              type="button"
                              onClick={() =>
                                setPreviewAnswers((prev) => ({ ...prev, [previewQIdx]: oIdx }))
                              }
                              className={`w-full p-3 rounded-xl border text-left text-xs font-medium flex items-center gap-3 cursor-pointer ${
                                selected
                                  ? 'border-blue-600 bg-blue-50 text-blue-900'
                                  : 'border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              <span
                                className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                                  selected ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300'
                                }`}
                              >
                                {selected && <Check className="w-2.5 h-2.5" />}
                              </span>
                              <span>{opt}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {(pq.type === 'SHORT_ANSWER' || pq.type === 'DESCRIPTIVE') && (
                      <textarea
                        rows={pq.type === 'DESCRIPTIVE' ? 4 : 2}
                        value={(previewAnswers[previewQIdx] as string) || ''}
                        onChange={(e) =>
                          setPreviewAnswers((prev) => ({ ...prev, [previewQIdx]: e.target.value }))
                        }
                        placeholder="Type trainee response here..."
                        className="w-full p-3 text-xs border border-slate-200 rounded-xl"
                      />
                    )}
                  </div>
                );
              })()}

              {previewSubmitted && (
                <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900">
                  Preview Simulation Complete — Auto-gradable questions checked against key.
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={previewQIdx === 0}
                  onClick={() => setPreviewQIdx((p) => Math.max(0, p - 1))}
                  className="px-3.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={previewQIdx === questionsDraft.length - 1}
                  onClick={() => setPreviewQIdx((p) => Math.min(questionsDraft.length - 1, p + 1))}
                  className="px-3.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
              <button
                type="button"
                onClick={() => setPreviewSubmitted(true)}
                className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold cursor-pointer"
              >
                Simulate Submit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
