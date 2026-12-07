import React, { useState, useEffect } from 'react';
import {
  Users,
  Search,
  Filter,
  ArrowLeft,
  Mail,
  Send,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  BookOpen,
  Award,
  ChevronRight,
  X,
  FileText,
  Activity,
  Plus,
} from 'lucide-react';
import { useTrainerData } from '../../context/TrainerDataContext';
import { trainerApi } from '../../services/trainerApi';
import { AssignedTraineeItem, competencyApi, TrainerCompetencyOverview } from '../../services/competencyApi';
import { TrainerTrainee } from '../../types';
import { TableSkeleton } from '../common/Skeleton';

interface TrainerTraineesPageProps {
  showToast: (msg: string) => void;
}

export const TrainerTraineesPage: React.FC<TrainerTraineesPageProps> = ({ showToast }) => {
  const {
    trainees,
    selectedTraineeId,
    setSelectedTraineeId,
    sendReminder,
    courses,
    isLoading,
  } = useTrainerData();

  // View state: 'list' | 'detail'
  const [viewState, setViewState] = useState<'list' | 'detail'>('list');
  const [filterTab, setFilterTab] = useState<'All' | 'On Track' | 'Needs Attention' | 'Completed' | 'Inactive'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [divisionFilter, setDivisionFilter] = useState('All');
  const [courseFilter, setCourseFilter] = useState('All');
  const [sortBy, setSortBy] = useState<'name' | 'progress' | 'lastActive'>('name');
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [isLoadingNotes, setIsLoadingNotes] = useState(false);
  const [noteCourseId, setNoteCourseId] = useState('');

  // Allocated trainees & learning activity state
  const [rosterSection, setRosterSection] = useState<'enrollments' | 'allocated'>('allocated');
  const [allocatedTrainees, setAllocatedTrainees] = useState<AssignedTraineeItem[]>([]);
  const [trainerOverview, setTrainerOverview] = useState<TrainerCompetencyOverview | null>(null);
  const [selectedAllocated, setSelectedAllocated] = useState<AssignedTraineeItem | null>(null);
  const [libraryItems, setLibraryItems] = useState<any[]>([]);
  const [isActivityModalOpen, setIsActivityModalOpen] = useState(false);
  const [activityTitle, setActivityTitle] = useState('');
  const [activityDesc, setActivityDesc] = useState('');
  const [activityCourseId, setActivityCourseId] = useState('');
  const [activityMaterialId, setActivityMaterialId] = useState('');
  const [activityDueDate, setActivityDueDate] = useState('');
  const [isAssigningActivity, setIsAssigningActivity] = useState(false);

  const loadAllocatedData = async () => {
    try {
      const [assigned, ov, lib] = await Promise.all([
        competencyApi.getTrainerAssignedTrainees(),
        competencyApi.getTrainerOverview(),
        trainerApi.getLibrary().catch(() => ({ items: [] })),
      ]);
      setAllocatedTrainees(assigned);
      setTrainerOverview(ov);
      setLibraryItems(Array.isArray(lib) ? lib : Array.isArray((lib as any)?.items) ? (lib as any).items : []);
      if (selectedAllocated) {
        const refreshed = assigned.find((a) => a.assignmentId === selectedAllocated.assignmentId);
        if (refreshed) setSelectedAllocated(refreshed);
      }
    } catch {
      // ignore non-fatal background load errors
    }
  };

  useEffect(() => {
    void loadAllocatedData();
  }, []);

  const handleAssignActivitySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAllocated || !activityTitle.trim() || isAssigningActivity) return;
    setIsAssigningActivity(true);
    try {
      await competencyApi.assignLearningActivity({
        traineeId: selectedAllocated.traineeId,
        title: activityTitle.trim(),
        description: activityDesc.trim() || undefined,
        courseId: activityCourseId || undefined,
        materialId: activityMaterialId || undefined,
        dueDate: activityDueDate || undefined,
      });
      showToast(`Assigned learning activity to ${selectedAllocated.traineeName}.`);
      setActivityTitle('');
      setActivityDesc('');
      setActivityCourseId('');
      setActivityMaterialId('');
      setActivityDueDate('');
      setIsActivityModalOpen(false);
      await loadAllocatedData();
    } catch (err: any) {
      showToast(err?.message || 'Unable to assign learning activity.');
    } finally {
      setIsAssigningActivity(false);
    }
  };

  // Individual reminder modal state
  const [reminderTargetTrainee, setReminderTargetTrainee] = useState<any | null>(null);
  const [isReminderModalOpen, setIsReminderModalOpen] = useState(false);
  const [isSendingReminder, setIsSendingReminder] = useState(false);
  const [reminderSubject, setReminderSubject] = useState('Action Required: Course & Assessment Reminder');
  const [reminderMessage, setReminderMessage] = useState(
    'Dear Forecaster,\n\nPlease review your pending course modules and upcoming assessments.'
  );
  const [channelEmail, setChannelEmail] = useState(true);
  const [channelInApp, setChannelInApp] = useState(true);

  // Intervention note on detail page
  const [trainerNoteText, setTrainerNoteText] = useState('');
  const [interventionNotes, setInterventionNotes] = useState<
    { id: string; date: string; author: string; note: string; courseTitle?: string | null }[]
  >([]);

  const activeTrainee = trainees.find((t) => t.id === selectedTraineeId) || trainees[0];

  useEffect(() => {
    setPage(1);
  }, [filterTab, divisionFilter, courseFilter, searchQuery, sortBy]);

  useEffect(() => {
    let cancelled = false;
    if (viewState !== 'detail' || !activeTrainee?.id) {
      setInterventionNotes([]);
      setNoteCourseId('');
      return;
    }
    const availableEnrollments = activeTrainee.enrollments || [];
    if (courseFilter !== 'All' && availableEnrollments.some((e) => e.courseId === courseFilter)) {
      setNoteCourseId(courseFilter);
    } else if (availableEnrollments.length === 1) {
      setNoteCourseId(availableEnrollments[0].courseId);
    } else {
      setNoteCourseId('');
    }
    setIsLoadingNotes(true);
    trainerApi
      .getTraineeNotes(activeTrainee.id)
      .then((notes) => {
        if (!cancelled) setInterventionNotes(notes);
      })
      .catch(() => {
        if (!cancelled) setInterventionNotes([]);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingNotes(false);
      });
    return () => {
      cancelled = true;
    };
  }, [viewState, activeTrainee?.id]);

  const normalizeStatus = (s: string) => {
    const lower = (s || '').toLowerCase();
    if (lower === 'completed') return 'Completed';
    if (lower === 'needs attention' || lower === 'at-risk') return 'Needs Attention';
    if (lower === 'inactive') return 'Inactive';
    return 'On Track';
  };

  // Filtering & sorting
  const filteredTrainees = trainees
    .filter((t) => {
      if (filterTab !== 'All' && normalizeStatus(t.status) !== filterTab) return false;
      if (divisionFilter !== 'All' && (t.division || '') !== divisionFilter) return false;
      if (courseFilter !== 'All') {
        const hasCourse =
          t.enrollments?.some((e) => e.courseId === courseFilter) || t.enrolledCourseId === courseFilter;
        if (!hasCourse) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          t.name.toLowerCase().includes(q) ||
          t.email.toLowerCase().includes(q) ||
          (t.division || '').toLowerCase().includes(q)
        );
      }
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'progress') return (b.courseProgress ?? 0) - (a.courseProgress ?? 0);
      if (sortBy === 'lastActive') return String(b.lastActive || '').localeCompare(String(a.lastActive || ''));
      return a.name.localeCompare(b.name);
    });

  const totalPages = Math.max(1, Math.ceil(filteredTrainees.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedTrainees = filteredTrainees.slice((safePage - 1) * pageSize, safePage * pageSize);

  const handleOpenDetail = (id: string) => {
    setSelectedTraineeId(id);
    setViewState('detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSendReminderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reminderTargetTrainee || isSendingReminder) return;

    if (!channelEmail && !channelInApp) {
      showToast('Select at least one delivery channel (Email or Portal alert).');
      return;
    }

    setIsSendingReminder(true);
    try {
      const res = await sendReminder([reminderTargetTrainee.id], reminderSubject, reminderMessage, {
        email: channelEmail,
        inApp: channelInApp,
      });
      if (res.status === 'SENT') {
        showToast(`Reminder sent successfully to ${reminderTargetTrainee.name}.`);
      } else if (res.status === 'PARTIAL') {
        const details = [
          res.channels.email.attempted ? `Email: ${res.channels.email.message}` : null,
          res.channels.inApp.attempted ? `In-App: ${res.channels.inApp.message}` : null,
        ]
          .filter(Boolean)
          .join(' | ');
        showToast(`Reminder partially delivered (${details}).`);
      } else {
        const details = [
          res.channels.email.attempted ? `Email: ${res.channels.email.message}` : null,
          res.channels.inApp.attempted ? `In-App: ${res.channels.inApp.message}` : null,
        ]
          .filter(Boolean)
          .join(' | ');
        showToast(`Reminder could not be delivered (${details}).`);
      }
      setIsReminderModalOpen(false);
      setReminderTargetTrainee(null);
    } catch (err: any) {
      showToast(err?.message || 'Failed to send reminder.');
    } finally {
      setIsSendingReminder(false);
    }
  };

  const handleExportCsv = async () => {
    try {
      const blob = await trainerApi.exportTraineesCsv({
        search: searchQuery,
        courseId: courseFilter,
        status: filterTab,
        division: divisionFilter,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `trainees-enrollments-${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast(`Exported matching trainee enrollment records to CSV.`);
    } catch (err: any) {
      showToast(err?.message || 'Failed to export trainee roster CSV.');
    }
  };

  const handleAddInterventionNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trainerNoteText.trim() || !activeTrainee?.id || isSavingNote) return;

    const targetCourseId = noteCourseId;
    if (!targetCourseId) {
      showToast('Please select a course enrollment for this intervention note.');
      return;
    }

    setIsSavingNote(true);
    try {
      const saved = await trainerApi.addTraineeNote(
        activeTrainee.id,
        trainerNoteText.trim(),
        targetCourseId,
      );
      setInterventionNotes((prev) => [saved, ...prev]);
      showToast('Intervention note saved to trainee record.');
      setTrainerNoteText('');
    } catch (err: any) {
      showToast(err?.message || 'Failed to save intervention note.');
    } finally {
      setIsSavingNote(false);
    }
  };

  if (isLoading && viewState === 'list') {
    return (
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <div className="space-y-1.5">
            <div className="h-7 w-40 bg-slate-200/80 rounded-xl animate-pulse" />
            <div className="h-4 w-60 bg-slate-200/80 rounded-xl animate-pulse" />
          </div>
          <div className="h-9 w-32 bg-slate-200/80 rounded-xl animate-pulse" />
        </div>
        <TableSkeleton rows={6} cols={5} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* VIEW: TRAINEES LIST (t12-trainees) */}
      {viewState === 'list' && (
        <div className="space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                Trainees
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                Monitor learning progress, assessment scores, and dispatch targeted interventions.
              </p>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              <div className="bg-slate-100 p-1 rounded-xl flex text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setRosterSection('allocated')}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                    rosterSection === 'allocated'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Allocated Trainees ({allocatedTrainees.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRosterSection('enrollments')}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                    rosterSection === 'enrollments'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Course Roster ({trainees.length})
                </button>
              </div>
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={filteredTrainees.length === 0}
                className="px-3.5 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs sm:text-sm font-semibold transition-colors shadow-2xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Export CSV</span>
              </button>
            </div>
          </div>

          {rosterSection === 'allocated' && (
            <div className="space-y-4">
              {trainerOverview && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
                    <span className="text-slate-500 block">Assigned Trainees</span>
                    <span className="text-xl font-bold text-slate-900 mt-0.5 block">
                      {trainerOverview.totalAssignedTrainees} / {trainerOverview.maxActiveTrainees}
                    </span>
                  </div>
                  <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
                    <span className="text-slate-500 block">Available Capacity</span>
                    <span className="text-xl font-bold text-emerald-700 mt-0.5 block">
                      {trainerOverview.availableCapacity} seats
                    </span>
                  </div>
                  <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
                    <span className="text-slate-500 block">Activities Pending</span>
                    <span className="text-xl font-bold text-amber-700 mt-0.5 block">
                      {trainerOverview.learningActivitiesPending}
                    </span>
                  </div>
                  <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
                    <span className="text-slate-500 block">Activities Completed</span>
                    <span className="text-xl font-bold text-blue-700 mt-0.5 block">
                      {trainerOverview.learningActivitiesCompleted}
                    </span>
                  </div>
                </div>
              )}

              {allocatedTrainees.length === 0 ? (
                <div className="bg-white p-10 rounded-2xl border border-slate-200/90 text-center text-xs text-slate-500">
                  No trainees are currently allocated to you via competency matching.
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <div className="lg:col-span-7 space-y-3">
                    {allocatedTrainees.map((item) => (
                      <div
                        key={item.assignmentId}
                        onClick={() => setSelectedAllocated(item)}
                        className={`p-4 rounded-2xl bg-white border transition-all cursor-pointer ${
                          selectedAllocated?.assignmentId === item.assignmentId
                            ? 'border-blue-500 ring-2 ring-blue-100'
                            : 'border-slate-200/90 hover:border-blue-300'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h3 className="text-sm font-bold text-slate-900">{item.traineeName}</h3>
                            <p className="text-xs text-slate-500">
                              {item.designation} · {item.division}
                            </p>
                          </div>
                          <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-100">
                            {item.assignedSubject}
                          </span>
                        </div>
                        <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                          <div className="p-2 rounded-lg bg-slate-50">
                            <span className="text-slate-400 block text-[10px]">Competency</span>
                            <span className="font-bold text-slate-800">
                              {item.competencyScore !== null ? `${Math.round(item.competencyScore)}%` : item.knowledgeLevel}
                            </span>
                          </div>
                          <div className="p-2 rounded-lg bg-slate-50">
                            <span className="text-slate-400 block text-[10px]">Progress</span>
                            <span className="font-bold text-slate-800">{item.learningProgress}%</span>
                          </div>
                          <div className="p-2 rounded-lg bg-slate-50">
                            <span className="text-slate-400 block text-[10px]">Activities</span>
                            <span className="font-bold text-slate-800">{item.activities.length}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="lg:col-span-5">
                    {selectedAllocated ? (
                      <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4 text-xs">
                        <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
                          <div>
                            <h3 className="text-base font-bold text-slate-900">{selectedAllocated.traineeName}</h3>
                            <p className="text-slate-500">{selectedAllocated.email}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setIsActivityModalOpen(true)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Assign Activity</span>
                          </button>
                        </div>

                        <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-100 space-y-1">
                          <span className="text-[10.5px] font-bold uppercase tracking-wider text-blue-800 block">
                            Why This Trainee Was Allocated to You
                          </span>
                          <p className="text-slate-700 leading-relaxed">{selectedAllocated.allocationReason}</p>
                        </div>

                        <div>
                          <h4 className="font-bold text-slate-900 mb-1.5">Current Learning Gaps</h4>
                          {selectedAllocated.learningGaps.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                              {selectedAllocated.learningGaps.map((g, idx) => (
                                <span key={idx} className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-medium">
                                  {g}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <p className="text-slate-500">No open competency gaps recorded.</p>
                          )}
                        </div>

                        <div>
                          <h4 className="font-bold text-slate-900 mb-1.5">Assigned Learning Activities</h4>
                          {selectedAllocated.activities.length === 0 ? (
                            <p className="text-slate-400">No activities assigned yet.</p>
                          ) : (
                            <div className="space-y-2">
                              {selectedAllocated.activities.map((act) => (
                                <div key={act.id} className="p-2.5 rounded-xl border border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2">
                                  <div>
                                    <p className="font-semibold text-slate-800">{act.title}</p>
                                    {act.dueDate && (
                                      <p className="text-[11px] text-slate-500">
                                        Due: {new Date(act.dueDate).toLocaleDateString()}
                                      </p>
                                    )}
                                  </div>
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                      act.status === 'COMPLETED'
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : 'bg-amber-100 text-amber-800'
                                    }`}
                                  >
                                    {act.status}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="bg-white p-8 rounded-2xl border border-slate-200/90 text-center text-xs text-slate-400">
                        Select an allocated trainee to view allocation rationale and assign learning activities.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {rosterSection === 'enrollments' && (
          <>

      {/* Filter Bar */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
            {/* Tabs with live database counts */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-100 text-xs">
              {[
                { id: 'All', label: 'All Trainees', count: trainees.length },
                { id: 'On Track', label: 'On Track', count: trainees.filter((t) => normalizeStatus(t.status) === 'On Track').length },
                { id: 'Needs Attention', label: 'Needs Attention', count: trainees.filter((t) => normalizeStatus(t.status) === 'Needs Attention').length },
                { id: 'Completed', label: 'Completed', count: trainees.filter((t) => normalizeStatus(t.status) === 'Completed').length },
                { id: 'Inactive', label: 'Inactive', count: trainees.filter((t) => normalizeStatus(t.status) === 'Inactive').length },
              ].map((tab) => {
                const isActive = filterTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterTab(tab.id as any)}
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
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Search & Select dropdowns */}
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search trainee by name, email, or division..."
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:border-blue-600 transition-colors"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={divisionFilter}
                  onChange={(e) => setDivisionFilter(e.target.value)}
                  aria-label="Filter by division"
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-hidden focus:border-blue-600 cursor-pointer"
                >
                  <option value="All">All Divisions</option>
                  {Array.from(new Set(trainees.map((t) => t.division).filter(Boolean)))
                    .sort()
                    .map((div) => (
                      <option key={div} value={div}>
                        {div}
                      </option>
                    ))}
                </select>

                <select
                  value={courseFilter}
                  onChange={(e) => setCourseFilter(e.target.value)}
                  aria-label="Filter by course"
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-hidden focus:border-blue-600 cursor-pointer"
                >
                  <option value="All">All Courses</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>

                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  aria-label="Sort trainees"
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-hidden focus:border-blue-600 cursor-pointer"
                >
                  <option value="name">Sort: Name (A–Z)</option>
                  <option value="progress">Sort: Highest Progress</option>
                  <option value="lastActive">Sort: Recently Active</option>
                </select>
              </div>
            </div>
          </div>

          {/* Table Container (Horizontal scroll for responsiveness) */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-600 border-collapse min-w-[750px]">
                <thead className="bg-slate-50/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-200/80">
                  <tr>
                    <th className="py-3 px-3 sm:px-4">Trainee</th>
                    <th className="py-3 px-3">Enrolled Course</th>
                    <th className="py-3 px-3">Course Progress</th>
                    <th className="py-3 px-3">Avg. Score</th>
                    <th className="py-3 px-3">Last Active</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedTrainees.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 px-4 text-center text-xs text-slate-500">
                        {trainees.length === 0
                          ? 'No trainees are currently enrolled in your courses.'
                          : 'No trainees match your current search or filter criteria.'}
                      </td>
                    </tr>
                  ) : (
                  paginatedTrainees.map((trainee) => {
                    const allEnrollments = trainee.enrollments || [];
                    const matchedEnrollment =
                      courseFilter !== 'All'
                        ? allEnrollments.find((e) => e.courseId === courseFilter)
                        : null;
                    const displayedCourseTitle = matchedEnrollment
                      ? matchedEnrollment.courseTitle || 'Course'
                      : allEnrollments.length > 0
                      ? allEnrollments.map((e) => e.courseTitle || 'Course').join(', ')
                      : trainee.enrolledCourseTitle || 'No active enrollment';
                    const extraCoursesCount =
                      courseFilter === 'All' && allEnrollments.length > 1 ? allEnrollments.length : 0;
                    const displayedProgress = matchedEnrollment
                      ? matchedEnrollment.progress
                      : allEnrollments.length > 0
                      ? Math.round(allEnrollments.reduce((sum, e) => sum + e.progress, 0) / allEnrollments.length)
                      : trainee.courseProgress ?? 0;
                    const normalizedStatus = normalizeStatus(trainee.status);
                    return (
                      <tr
                        key={trainee.id}
                        className="hover:bg-slate-50/70 transition-colors"
                      >
                        <td className="py-3 px-3 sm:px-4">
                          <div className="flex items-center gap-2.5">
                            <div
                              className={`w-8 h-8 rounded-xl ${trainee.avatarBg} flex items-center justify-center font-bold text-xs shrink-0`}
                            >
                              {trainee.initials}
                            </div>
                            <div>
                              <span className="font-semibold text-slate-900 block leading-tight">
                                {trainee.name}
                              </span>
                              <span className="text-[11px] text-slate-400 block mt-0.5">
                                {trainee.division || 'Not provided'}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 max-w-[210px]">
                          <div className="flex items-center gap-1.5">
                            <span className="font-medium text-slate-800 truncate block">
                              {displayedCourseTitle}
                            </span>
                            {extraCoursesCount > 0 && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0">
                                {extraCoursesCount} courses
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2">
                            <div className="w-16 bg-slate-100 h-1.5 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  displayedProgress >= 70
                                    ? 'bg-emerald-500'
                                    : displayedProgress >= 40
                                    ? 'bg-blue-600'
                                    : 'bg-amber-500'
                                }`}
                                style={{ width: `${displayedProgress}%` }}
                              />
                            </div>
                            <span className="font-bold text-slate-900 tabular-nums text-[11px]">
                              {displayedProgress}%
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          {trainee.avgScore !== null && trainee.avgScore !== undefined ? (
                            <span className="font-bold text-slate-900 tabular-nums">
                              {trainee.avgScore}%
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400">No attempts</span>
                          )}
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                          {trainee.lastActive || 'Not provided'}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                              normalizedStatus === 'On Track' || normalizedStatus === 'Completed'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : normalizedStatus === 'Needs Attention'
                                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {normalizedStatus}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setReminderTargetTrainee(trainee);
                                setIsReminderModalOpen(true);
                              }}
                              className="px-2 py-1 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors cursor-pointer"
                            >
                              Remind
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenDetail(trainee.id)}
                              className="px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                            >
                              Detail
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                  )}
                </tbody>
              </table>
            </div>
            {filteredTrainees.length > pageSize && (
              <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
                <span>
                  Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filteredTrainees.length)} of{' '}
                  {filteredTrainees.length} trainees
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                  >
                    Previous
                  </button>
                  <span className="font-mono text-[11px]">
                    Page {safePage} of {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
          </>
          )}
        </div>
      )}

      {/* VIEW: TRAINEE DETAIL (t14-trainee-detail) */}
      {viewState === 'detail' && activeTrainee && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setViewState('list')}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Trainees Roster</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setReminderTargetTrainee(activeTrainee);
                setIsReminderModalOpen(true);
              }}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send direct reminder</span>
            </button>
          </div>

          {/* Profile Header */}
          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-2xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div
                  className={`w-14 h-14 rounded-2xl ${activeTrainee.avatarBg} flex items-center justify-center font-bold text-xl shadow-xs`}
                >
                  {activeTrainee.initials}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="text-xl font-bold text-slate-900">{activeTrainee.name}</h1>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                        activeTrainee.status === 'On track'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      {activeTrainee.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    {[activeTrainee.designation, activeTrainee.division].filter(Boolean).join(' · ') || 'Not provided'}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">{activeTrainee.email}</p>
                </div>
              </div>

              {/* Top 4 KPI Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-slate-50 p-3 rounded-xl border border-slate-200/80">
                <div>
                  <span className="text-[10px] text-slate-400 block">Overall Progress</span>
                  <span className="text-base font-bold text-slate-900 tabular-nums">
                    {activeTrainee.courseProgress}%
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Avg. Score</span>
                  <span className="text-base font-bold text-slate-900 tabular-nums">
                    {activeTrainee.avgScore !== null && activeTrainee.avgScore !== undefined
                      ? `${activeTrainee.avgScore}%`
                      : 'No attempts'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Assessments</span>
                  <span className="text-base font-bold text-slate-900 tabular-nums">
                    {activeTrainee.attemptsCount ?? 0} attempts
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Last Active</span>
                  <span className="text-xs font-mono font-medium text-slate-700 block mt-0.5">
                    {activeTrainee.lastActive || 'Not provided'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 2 Column Details: Left (Skill Gaps & Timeline), Right (Attempts history & notes) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left: Skill Gaps & Weak Areas (t14) */}
            <div className="space-y-6">
              <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs">
                <h3 className="text-sm font-bold text-slate-900">Skill Gaps & Diagnostic Breakdown</h3>
                <p className="text-xs text-slate-500 mt-0.5">Competency scores evaluated across module quizzes</p>

                <div className="mt-4 space-y-3.5">
                  {(!activeTrainee.skillGaps || activeTrainee.skillGaps.length === 0) ? (
                    <p className="text-xs text-slate-400">No skill-gap diagnostic data available yet.</p>
                  ) : (
                  activeTrainee.skillGaps.map((gap) => (
                    <div key={gap.skill} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-slate-700">{gap.skill}</span>
                        <span
                          className={`font-bold tabular-nums ${
                            gap.score >= 70 ? 'text-emerald-600' : 'text-amber-600'
                          }`}
                        >
                          {gap.score}%
                        </span>
                      </div>
                      <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            gap.score >= 70 ? 'bg-emerald-500' : 'bg-amber-500'
                          }`}
                          style={{ width: `${gap.score}%` }}
                        />
                      </div>
                    </div>
                  ))
                  )}
                </div>
              </div>

              {/* Enrolled Courses Card */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-3">
                <h3 className="text-sm font-bold text-slate-900">Active Course Enrollments</h3>
                {(activeTrainee.enrollments && activeTrainee.enrollments.length > 0
                  ? activeTrainee.enrollments
                  : activeTrainee.enrolledCourseTitle
                  ? [
                      {
                        courseId: activeTrainee.enrolledCourseId,
                        courseTitle: activeTrainee.enrolledCourseTitle,
                        status: activeTrainee.status,
                        progress: activeTrainee.courseProgress ?? 0,
                        enrolledDate: activeTrainee.enrolledDate || '',
                      },
                    ]
                  : []
                ).length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">No active course enrollments.</p>
                ) : (
                  (activeTrainee.enrollments && activeTrainee.enrollments.length > 0
                    ? activeTrainee.enrollments
                    : [
                        {
                          courseId: activeTrainee.enrolledCourseId,
                          courseTitle: activeTrainee.enrolledCourseTitle,
                          status: activeTrainee.status,
                          progress: activeTrainee.courseProgress ?? 0,
                          enrolledDate: activeTrainee.enrolledDate || '',
                        },
                      ]
                  ).map((enr) => (
                    <div key={enr.courseId} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 block">{enr.courseTitle || 'Course'}</span>
                        {enr.enrolledDate && (
                          <span className="text-[10px] text-slate-400 font-mono">Enrolled {enr.enrolledDate}</span>
                        )}
                      </div>
                      <div className="mt-2 flex items-center justify-between text-slate-500">
                        <span>Syllabus Completed</span>
                        <span className="font-bold text-slate-800 tabular-nums">{enr.progress}%</span>
                      </div>
                      <div className="w-full bg-slate-200 h-1.5 rounded-full mt-1.5 overflow-hidden">
                        <div className="bg-blue-600 h-full rounded-full" style={{ width: `${enr.progress}%` }} />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Right: Assessment Attempt History & Notes */}
            <div className="space-y-6">
              {/* Attempts Table */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs">
                <h3 className="text-sm font-bold text-slate-900">Assessment History</h3>
                <div className="mt-3 divide-y divide-slate-100">
                  {(!activeTrainee.attempts || activeTrainee.attempts.length === 0) ? (
                    <p className="text-xs text-slate-500 py-3">No assessment attempts recorded yet.</p>
                  ) : (
                  activeTrainee.attempts.map((att, i) => (
                    <div key={i} className="py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <span className="font-semibold text-slate-900 block">{att.assessmentTitle}</span>
                        <span className="text-[10px] text-slate-400 font-mono">{att.date}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold tabular-nums text-slate-800">{att.score}%</span>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                            att.status === 'Passed'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {att.status}
                        </span>
                      </div>
                    </div>
                  ))
                  )}
                </div>
              </div>

              {/* Trainer Notes & Intervention Log */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
                <h3 className="text-sm font-bold text-slate-900">Trainer Intervention Log</h3>

                <form onSubmit={handleAddInterventionNote} className="space-y-2">
                  <select
                    value={noteCourseId}
                    onChange={(e) => setNoteCourseId(e.target.value)}
                    aria-label="Select course for intervention note"
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-hidden focus:border-blue-600 cursor-pointer"
                  >
                    <option value="">Select course enrollment...</option>
                    {(activeTrainee.enrollments || []).map((enr) => (
                      <option key={enr.courseId} value={enr.courseId}>
                        {enr.courseTitle || 'Course'}
                      </option>
                    ))}
                  </select>
                  <textarea
                    rows={3}
                    value={trainerNoteText}
                    onChange={(e) => setTrainerNoteText(e.target.value)}
                    placeholder="Log a mentoring note, guidance provided, or retake recommendation..."
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-hidden focus:border-blue-600 resize-none"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={!trainerNoteText.trim() || isSavingNote}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 rounded-xl transition-colors cursor-pointer"
                    >
                      {isSavingNote ? 'Saving...' : 'Record Note'}
                    </button>
                  </div>
                </form>

                <div className="space-y-3 pt-2 border-t border-slate-100">
                  {isLoadingNotes ? (
                    <p className="text-xs text-slate-400 py-2">Loading intervention notes...</p>
                  ) : interventionNotes.length === 0 ? (
                    <p className="text-xs text-slate-400 py-2">No intervention notes recorded yet.</p>
                  ) : (
                    interventionNotes.map((n) => (
                    <div key={n.id} className="p-3 rounded-xl bg-slate-50 text-xs space-y-1">
                      <div className="flex items-center justify-between text-slate-500 text-[10px]">
                        <span className="font-semibold text-slate-700">{n.author}</span>
                        <span className="font-mono">{n.date}</span>
                      </div>
                      <p className="text-slate-700 leading-relaxed text-[11px]">{n.note}</p>
                    </div>
                  ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SEND REMINDER POPUP MODAL (t13-reminder-popup) - Bounded Responsive Sizing */}
      {isReminderModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-[calc(100vw-2rem)] sm:max-w-md max-h-[85vh] sm:max-h-[90vh] overflow-y-auto p-4 sm:p-6 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Send Trainee Reminder</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  To: <strong className="text-slate-800">{reminderTargetTrainee?.name || 'Trainee'}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsReminderModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSendReminderSubmit} className="mt-4 space-y-3.5">
              {/* Recipient summary */}
              {reminderTargetTrainee && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Recipient</label>
                  <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200/80 text-xs">
                    <span className="font-semibold text-slate-800">{reminderTargetTrainee.name}</span>
                    <span className="text-slate-500 ml-2">({reminderTargetTrainee.email})</span>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Subject</label>
                <input
                  type="text"
                  required
                  value={reminderSubject}
                  onChange={(e) => setReminderSubject(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-hidden focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Message</label>
                <textarea
                  rows={4}
                  required
                  value={reminderMessage}
                  onChange={(e) => setReminderMessage(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-hidden focus:border-blue-600 resize-none"
                />
              </div>

              <div className="space-y-2 pt-1">
                <label className="text-xs font-semibold text-slate-700 block">Delivery Channels</label>
                <div className="flex items-center gap-4 text-xs">
                  <label className="flex items-center gap-2 text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={channelEmail}
                      onChange={(e) => setChannelEmail(e.target.checked)}
                      className="rounded text-blue-600 focus:ring-0 cursor-pointer"
                    />
                    <span>Email notification</span>
                  </label>
                  <label className="flex items-center gap-2 text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={channelInApp}
                      onChange={(e) => setChannelInApp(e.target.checked)}
                      className="rounded text-blue-600 focus:ring-0 cursor-pointer"
                    />
                    <span>Portal push alert</span>
                  </label>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsReminderModalOpen(false)}
                  className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSendingReminder}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-xl shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isSendingReminder ? 'Sending...' : 'Send reminder'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Learning Activity Modal */}
      {isActivityModalOpen && selectedAllocated && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                Assign Learning Activity to {selectedAllocated.traineeName}
              </h3>
              <button
                type="button"
                onClick={() => setIsActivityModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAssignActivitySubmit} className="space-y-3.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Activity Title *</label>
                <input
                  type="text"
                  required
                  value={activityTitle}
                  onChange={(e) => setActivityTitle(e.target.value)}
                  placeholder="e.g. Complete Doppler Radar Reflection Case Study"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Recommend Course (Optional)</label>
                <select
                  value={activityCourseId}
                  onChange={(e) => setActivityCourseId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                >
                  <option value="">None</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Recommend Library Material (Optional)</label>
                <select
                  value={activityMaterialId}
                  onChange={(e) => setActivityMaterialId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                >
                  <option value="">None</option>
                  {libraryItems.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Due Date (Optional)</label>
                <input
                  type="date"
                  value={activityDueDate}
                  onChange={(e) => setActivityDueDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Instructions / Notes</label>
                <textarea
                  rows={2}
                  value={activityDesc}
                  onChange={(e) => setActivityDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsActivityModalOpen(false)}
                  className="px-3 py-2 text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAssigningActivity}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold rounded-xl cursor-pointer"
                >
                  {isAssigningActivity ? 'Assigning...' : 'Assign Activity'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
