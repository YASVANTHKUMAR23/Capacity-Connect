import React, { useState } from 'react';
import {
  BookOpen,
  Plus,
  Search,
  Filter,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Users,
  Star,
  ChevronDown,
  ChevronRight,
  MoreVertical,
  PlayCircle,
  FileText,
  Presentation,
  HelpCircle,
  Upload,
  X,
  Layers,
  Sparkles,
  RefreshCw,
  Archive,
} from 'lucide-react';
import { useTrainerData } from '../../context/TrainerDataContext';
import { TrainerCourse, TrainerCourseModule } from '../../types';
import { TrainerCreateCourseWizard } from './TrainerCreateCourseWizard';
import { CourseCatalogSkeleton } from '../common/Skeleton';

interface TrainerCoursesPageProps {
  showToast: (msg: string) => void;
}

export const TrainerCoursesPage: React.FC<TrainerCoursesPageProps> = ({ showToast }) => {
  const {
    courses,
    selectedCourseId,
    setSelectedCourseId,
    addCourse,
    updateCourse,
    addModuleToCourse,
    trainees,
    isLoading,
    coursesError,
    refreshAllData,
  } = useTrainerData();

  // View state: 'list' | 'detail' | 'create'
  const [viewState, setViewState] = useState<'list' | 'detail' | 'create'>('list');
  const [courseToEdit, setCourseToEdit] = useState<TrainerCourse | null>(null);
  const [filterTab, setFilterTab] = useState<'All' | 'Active' | 'Draft' | 'Inactive' | 'Archived'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [levelFilter, setLevelFilter] = useState<'All' | 'Beginner' | 'Intermediate' | 'Advanced'>('All');
  const [sortBy, setSortBy] = useState<'updated' | 'title' | 'enrolled' | 'completion'>('updated');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSavingModule, setIsSavingModule] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [confirmArchiveCourse, setConfirmArchiveCourse] = useState<TrainerCourse | null>(null);
  const [brokenThumbIds, setBrokenThumbIds] = useState<Record<string, boolean>>({});

  // Add module modal state (t17-add-module-popup)
  const [isAddModuleOpen, setIsAddModuleOpen] = useState(false);
  const [moduleTitle, setModuleTitle] = useState('');
  const [moduleDesc, setModuleDesc] = useState('');
  const [moduleDuration, setModuleDuration] = useState('8 hrs');
  const [lessonsDraft, setLessonsDraft] = useState<
    { id: string; title: string; type: 'video' | 'document' | 'presentation' | 'quiz'; duration: string }[]
  >([]);
  const [newLessonTitle, setNewLessonTitle] = useState('');
  const [newLessonType, setNewLessonType] = useState<'video' | 'document' | 'presentation' | 'quiz'>('video');
  const [newLessonDuration, setNewLessonDuration] = useState('30 mins');
  const [requirePrerequisite, setRequirePrerequisite] = useState(true);

  // Filtered & sorted courses
  const filteredCourses = courses
    .filter((c) => {
      if (filterTab !== 'All' && c.status !== filterTab) return false;
      if (categoryFilter !== 'All' && c.category !== categoryFilter) return false;
      if (levelFilter !== 'All' && String(c.level).toLowerCase() !== levelFilter.toLowerCase()) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          c.title.toLowerCase().includes(q) ||
          c.code.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q) ||
          (c.description || '').toLowerCase().includes(q)
        );
      }
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'enrolled') return (b.enrolled || 0) - (a.enrolled || 0);
      if (sortBy === 'completion') return (b.completionRate || 0) - (a.completionRate || 0);
      return String(b.lastUpdated || '').localeCompare(String(a.lastUpdated || ''));
    });

  const hasActiveFilters =
    filterTab !== 'All' || categoryFilter !== 'All' || levelFilter !== 'All' || searchQuery.trim().length > 0;

  const handleClearFilters = () => {
    setFilterTab('All');
    setCategoryFilter('All');
    setLevelFilter('All');
    setSearchQuery('');
  };

  const handleRefreshCourses = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      await refreshAllData();
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleCourseStatusChange = async (
    course: TrainerCourse,
    nextStatus: 'Active' | 'Draft' | 'Inactive' | 'Archived',
  ) => {
    if (isUpdatingStatus) return;
    setIsUpdatingStatus(true);
    try {
      await updateCourse(course.id, { status: nextStatus });
      showToast(`Course "${course.title}" updated to ${nextStatus}.`);
      setConfirmArchiveCourse(null);
    } catch (err: any) {
      showToast(err?.message || 'Failed to update course status.');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const selectedCourse = courses.find((c) => c.id === selectedCourseId) || courses[0];

  const handleOpenDetail = (courseId: string) => {
    setSelectedCourseId(courseId);
    setViewState('detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAddLessonToDraft = () => {
    if (!newLessonTitle.trim()) return;
    setLessonsDraft((prev) => [
      ...prev,
      {
        id: `l-${Date.now()}`,
        title: newLessonTitle,
        type: newLessonType,
        duration: newLessonDuration,
      },
    ]);
    setNewLessonTitle('');
  };

  const handleSaveModule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moduleTitle.trim() || !selectedCourse || isSavingModule) return;

    setIsSavingModule(true);
    try {
      await addModuleToCourse(selectedCourse.id, {
        title: moduleTitle.trim(),
        description: moduleDesc.trim(),
        duration: moduleDuration,
        status: 'Published',
        lessons: lessonsDraft,
      });
      showToast(`Module "${moduleTitle.trim()}" added to ${selectedCourse.title}.`);
      setIsAddModuleOpen(false);
      setModuleTitle('');
      setModuleDesc('');
      setLessonsDraft([]);
    } catch (err: any) {
      showToast(err?.message || 'Failed to add module.');
    } finally {
      setIsSavingModule(false);
    }
  };

  if (isLoading && viewState === 'list') {
    return <CourseCatalogSkeleton count={6} />;
  }

  return (
    <div className="space-y-6">
      {/* VIEW: COURSE LIST (t03-my-courses) */}
      {viewState === 'list' && (
        <div className="space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                My Courses
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                Manage your teaching curriculums, modules, and enrolled trainee batches.
              </p>
            </div>
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={handleRefreshCourses}
                disabled={isRefreshing}
                className="px-3 py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold transition-colors shadow-2xs flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                title="Refresh courses"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">{isRefreshing ? 'Refreshing...' : 'Refresh'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCourseToEdit(null);
                  setViewState('create');
                }}
                className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs sm:text-sm font-semibold transition-colors shadow-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create course</span>
              </button>
            </div>
          </div>

          {/* Error Banner */}
          {coursesError && (
            <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-center justify-between gap-4">
              <p className="text-xs font-medium text-red-700">{coursesError}</p>
              <button
                type="button"
                onClick={() => refreshAllData()}
                className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 transition-colors cursor-pointer shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          {/* Filter Tabs + Search & Filters */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
            {/* Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-100 text-xs">
              {(['All', 'Active', 'Draft', 'Inactive', 'Archived'] as const).map((tab) => {
                const count =
                  tab === 'All'
                    ? courses.length
                    : courses.filter((c) => c.status === tab).length;
                const isActive = filterTab === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setFilterTab(tab)}
                    className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1.5 ${
                      isActive
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    <span>{tab}</span>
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

            {/* Search and Category Filter */}
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by course title, code (e.g. MET-402)..."
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:border-blue-600 transition-colors"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  aria-label="Filter by category"
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-hidden focus:border-blue-600 cursor-pointer"
                >
                  <option value="All">All Categories</option>
                  {Array.from(new Set(courses.map((c) => c.category).filter(Boolean)))
                    .sort()
                    .map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                </select>
                <select
                  value={levelFilter}
                  onChange={(e) => setLevelFilter(e.target.value as any)}
                  aria-label="Filter by level"
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-hidden focus:border-blue-600 cursor-pointer"
                >
                  <option value="All">All Levels</option>
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Advanced">Advanced</option>
                </select>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  aria-label="Sort courses"
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-hidden focus:border-blue-600 cursor-pointer"
                >
                  <option value="updated">Sort: Recently Updated</option>
                  <option value="title">Sort: Title (A–Z)</option>
                  <option value="enrolled">Sort: Most Enrolled</option>
                  <option value="completion">Sort: Highest Completion</option>
                </select>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="px-3 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
                  >
                    Clear filters
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Courses Grid / Cards (Responsive for mobile & tablet) */}
          {filteredCourses.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-10 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <BookOpen className="w-6 h-6" />
              </div>
              {courses.length === 0 ? (
                <>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900">No courses yet</h3>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Create your first course to start building modules, lessons, and assessments for trainees.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setCourseToEdit(null);
                      setViewState('create');
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create course</span>
                  </button>
                </>
              ) : (
                <>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900">No matching courses</h3>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    No courses match your current search or filter criteria.
                  </p>
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <span>Clear filters</span>
                  </button>
                </>
              )}
            </div>
          ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredCourses.map((course) => (
              <div
                key={course.id}
                className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 sm:p-5 flex flex-col justify-between hover:border-slate-300 transition-all hover:shadow-xs group"
              >
                <div>
                  {/* Course Thumbnail (16:9) */}
                  <div className="mb-3.5 aspect-video w-full rounded-xl overflow-hidden bg-slate-100 border border-slate-200/70 flex items-center justify-center">
                    {(course.thumbnailUrl || (course as any).imageUrl) && !brokenThumbIds[course.id] ? (
                      <img
                        src={course.thumbnailUrl || (course as any).imageUrl}
                        alt={course.title}
                        onError={() => setBrokenThumbIds((prev) => ({ ...prev, [course.id]: true }))}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center text-slate-400 text-xs gap-1">
                        <BookOpen className="w-6 h-6 text-slate-300" />
                        <span>No thumbnail</span>
                      </div>
                    )}
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                          {course.code}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                            course.status === 'Active'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : course.status === 'Draft'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {course.status}
                        </span>
                        {course.category && (
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-100">
                            {course.category}
                          </span>
                        )}
                        {course.level && (
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                            {course.level}
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm sm:text-base font-bold text-slate-900 mt-2 group-hover:text-blue-600 transition-colors">
                        {course.title}
                      </h3>
                      <p className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                        {course.description}
                      </p>
                    </div>
                  </div>

                  {/* Course stats strip */}
                  <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-3 gap-2.5 text-center">
                    <div className="p-3 rounded-xl bg-slate-50/90 border border-slate-100">
                      <span className="text-[11px] font-medium text-slate-500 block mb-0.5">Enrolled</span>
                      <span className="text-base font-bold text-slate-900 tabular-nums">{course.enrolled ?? 0}</span>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50/90 border border-slate-100">
                      <span className="text-[11px] font-medium text-slate-500 block mb-0.5">Completed</span>
                      <span className="text-base font-bold text-slate-900 tabular-nums">
                        {course.completed ?? 0}
                        <span className="text-[11px] font-medium text-slate-500 ml-1">
                          ({course.completionRate ?? 0}%)
                        </span>
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50/90 border border-slate-100">
                      <span className="text-[11px] font-medium text-slate-500 block mb-0.5">Rating</span>
                      <span className="text-sm font-bold text-slate-900 flex items-center justify-center gap-1 min-h-[24px]">
                        {course.rating && course.rating > 0 ? (
                          <>
                            <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                            <span>{course.rating}</span>
                          </>
                        ) : (
                          <span className="text-xs font-semibold text-slate-400">No ratings</span>
                        )}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Footer action buttons */}
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-400">
                    {course.modulesCount} modules · {course.duration}
                  </span>
                  <div className="flex items-center gap-2">
                    {(course.status === 'Draft' || course.completionRate < 100) && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setCourseToEdit(course);
                          setViewState('create');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="px-3 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200/90 rounded-xl transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
                        title="Resume editing in course creation wizard"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                        <span>{course.status === 'Draft' ? 'Edit Draft' : 'Edit in Creator'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleOpenDetail(course.id)}
                      className="px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl transition-colors cursor-pointer flex items-center gap-1"
                    >
                      <span>Manage curriculum</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
          )}
        </div>
      )}

      {/* VIEW: COURSE DETAIL & MODULES (t04-course-detail) */}
      {viewState === 'detail' && selectedCourse && (
        <div className="space-y-6 animate-in fade-in duration-200">
          {/* Breadcrumb / Back */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setViewState('list')}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to My Courses</span>
            </button>
            <div className="flex flex-wrap items-center gap-2">
              {selectedCourse.status !== 'Active' && (
                <button
                  type="button"
                  disabled={isUpdatingStatus}
                  onClick={() => handleCourseStatusChange(selectedCourse, 'Active')}
                  className="px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors cursor-pointer flex items-center gap-1 disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{isUpdatingStatus ? 'Updating...' : 'Publish'}</span>
                </button>
              )}
              {selectedCourse.status !== 'Draft' && (
                <button
                  type="button"
                  disabled={isUpdatingStatus}
                  onClick={() => handleCourseStatusChange(selectedCourse, 'Draft')}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                >
                  <span>Move to Draft</span>
                </button>
              )}
              {selectedCourse.status !== 'Archived' && (
                <button
                  type="button"
                  disabled={isUpdatingStatus}
                  onClick={() => setConfirmArchiveCourse(selectedCourse)}
                  className="px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-colors cursor-pointer flex items-center gap-1 disabled:opacity-50"
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>Archive</span>
                </button>
              )}
              {(selectedCourse.status === 'Draft' || selectedCourse.completionRate < 100) && (
                <button
                  type="button"
                  onClick={() => {
                    setCourseToEdit(selectedCourse);
                    setViewState('create');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="px-3 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200/90 rounded-xl transition-colors shadow-2xs cursor-pointer flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                  <span>Edit in Course Creator</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsAddModuleOpen(true)}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors shadow-xs cursor-pointer flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add module</span>
              </button>
            </div>
          </div>

          {/* Course Banner Header */}
          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                    {selectedCourse.code}
                  </span>
                  <span className="text-xs px-2 py-0.5 rounded font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    {selectedCourse.status}
                  </span>
                  <span className="text-xs text-slate-500 font-medium">
                    · {selectedCourse.category}
                  </span>
                </div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-2 tracking-tight">
                  {selectedCourse.title}
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-3xl leading-relaxed">
                  {selectedCourse.description}
                </p>
              </div>

              {/* Quick stats badge */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-center shrink-0 min-w-[130px]">
                <span className="text-[11px] text-slate-500 block">Enrolled Trainees</span>
                <span className="text-xl font-bold text-slate-900 tabular-nums">
                  {selectedCourse.enrolled}
                </span>
                <span className="text-[10px] text-emerald-600 block mt-0.5 font-medium">
                  {selectedCourse.completed} certified
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-4 sm:gap-6 text-xs text-slate-500">
              <span>Duration: <strong className="text-slate-800">{selectedCourse.duration}</strong></span>
              <span>Level: <strong className="text-slate-800">{selectedCourse.level}</strong></span>
              <span>Last updated: <strong className="text-slate-800">{selectedCourse.lastUpdated}</strong></span>
              <span>Rating: <strong className="text-slate-800">{selectedCourse.rating > 0 ? `${selectedCourse.rating} / 5.0` : '—'}</strong></span>
            </div>
          </div>

          {/* Curriculum Split: Modules (Left) & Completion Donut / Enrolled Trainees (Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left 2 Cols: Modules list */}
            <div className="lg:col-span-2 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Course Curriculum & Modules</h2>
                  <p className="text-xs text-slate-500">Structured lessons, readings, and knowledge checks</p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAddModuleOpen(true)}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add new module</span>
                </button>
              </div>

              {selectedCourse.modules.map((mod, idx) => (
                <div
                  key={mod.id}
                  className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden"
                >
                  <div className="p-4 sm:p-5 bg-slate-50/70 border-b border-slate-100 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="w-7 h-7 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                        {idx + 1}
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">{mod.title}</h3>
                        {mod.description && (
                          <p className="text-xs text-slate-500 mt-0.5">{mod.description}</p>
                        )}
                      </div>
                    </div>
                    <span className="text-xs text-slate-500 shrink-0 tabular-nums">{mod.duration}</span>
                  </div>

                  {/* Lessons in module */}
                  <div className="p-3 sm:p-4 divide-y divide-slate-100">
                    {mod.lessons.map((lesson) => (
                      <div
                        key={lesson.id}
                        className="py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/80 px-2 rounded-lg transition-colors text-xs"
                      >
                        <div className="flex items-center gap-2.5">
                          {lesson.type === 'video' && <PlayCircle className="w-4 h-4 text-blue-600 shrink-0" />}
                          {lesson.type === 'document' && <FileText className="w-4 h-4 text-emerald-600 shrink-0" />}
                          {lesson.type === 'presentation' && <Presentation className="w-4 h-4 text-purple-600 shrink-0" />}
                          {lesson.type === 'quiz' && <HelpCircle className="w-4 h-4 text-amber-600 shrink-0" />}
                          <span className="font-medium text-slate-800">{lesson.title}</span>
                        </div>
                        <div className="flex items-center gap-3 shrink-0 text-slate-500">
                          {lesson.completedCount && (
                            <span className="text-[11px] text-slate-400 hidden sm:inline tabular-nums">
                              {lesson.completedCount} completed
                            </span>
                          )}
                          <span className="tabular-nums font-mono text-[11px]">{lesson.duration}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Right 1 Col: Donut Completion & Enrolled Trainees */}
            {(() => {
              const totalEnrolled = selectedCourse.enrolled ?? 0;
              const dist = selectedCourse.enrollmentDistribution ?? {
                completed: selectedCourse.completed ?? 0,
                inProgress: Math.max(0, totalEnrolled - (selectedCourse.completed ?? 0)),
                notStarted: 0,
              };
              const completedPct = totalEnrolled > 0 ? Math.round((dist.completed / totalEnrolled) * 100) : 0;
              const inProgressPct = totalEnrolled > 0 ? Math.round((dist.inProgress / totalEnrolled) * 100) : 0;
              const notStartedPct = totalEnrolled > 0 ? Math.max(0, 100 - completedPct - inProgressPct) : 0;

              const courseTrainees = trainees
                .map((t) => {
                  const match = t.enrollments?.find((e) => e.courseId === selectedCourse.id);
                  if (!match && t.enrolledCourseId !== selectedCourse.id) return null;
                  return {
                    ...t,
                    specificProgress: match ? match.progress : t.courseProgress,
                  };
                })
                .filter(Boolean) as (typeof trainees[number] & { specificProgress: number })[];

              return (
                <div className="space-y-6">
                  {/* Donut Card */}
                  <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
                    <h3 className="text-sm font-bold text-slate-900">Trainee Progress Breakdown</h3>

                    {totalEnrolled === 0 ? (
                      <div className="py-8 text-center text-xs text-slate-500">
                        No trainees enrolled in this course yet.
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center justify-center py-2">
                          <div className="relative w-36 h-36 flex items-center justify-center">
                            <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                              <circle
                                cx="18"
                                cy="18"
                                r="15.915"
                                fill="transparent"
                                stroke="#f1f5f9"
                                strokeWidth="3.5"
                              />
                              {completedPct > 0 && (
                                <circle
                                  cx="18"
                                  cy="18"
                                  r="15.915"
                                  fill="transparent"
                                  stroke="#10b981"
                                  strokeWidth="3.5"
                                  strokeDasharray={`${completedPct}, 100`}
                                  strokeDashoffset="0"
                                />
                              )}
                              {inProgressPct > 0 && (
                                <circle
                                  cx="18"
                                  cy="18"
                                  r="15.915"
                                  fill="transparent"
                                  stroke="#3b82f6"
                                  strokeWidth="3.5"
                                  strokeDasharray={`${inProgressPct}, 100`}
                                  strokeDashoffset={`${-completedPct}`}
                                />
                              )}
                              {notStartedPct > 0 && (
                                <circle
                                  cx="18"
                                  cy="18"
                                  r="15.915"
                                  fill="transparent"
                                  stroke="#cbd5e1"
                                  strokeWidth="3.5"
                                  strokeDasharray={`${notStartedPct}, 100`}
                                  strokeDashoffset={`${-(completedPct + inProgressPct)}`}
                                />
                              )}
                            </svg>
                            <div className="absolute text-center">
                              <span className="text-2xl font-bold text-slate-900 tabular-nums">
                                {completedPct}%
                              </span>
                              <span className="text-[10px] text-slate-500 block">Completed</span>
                            </div>
                          </div>
                        </div>

                        <div className="space-y-2 text-xs pt-2 border-t border-slate-100">
                          <div className="flex items-center justify-between">
                            <span className="flex items-center gap-1.5 text-slate-600">
                              <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
                              Completed ({dist.completed})
                            </span>
                            <span className="font-bold text-slate-900 tabular-nums">{completedPct}%</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="flex items-center gap-1.5 text-slate-600">
                              <span className="w-2.5 h-2.5 rounded-xs bg-blue-500" />
                              In Progress ({dist.inProgress})
                            </span>
                            <span className="font-bold text-slate-900 tabular-nums">{inProgressPct}%</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="flex items-center gap-1.5 text-slate-600">
                              <span className="w-2.5 h-2.5 rounded-xs bg-slate-300" />
                              Not Started ({dist.notStarted})
                            </span>
                            <span className="font-bold text-slate-900 tabular-nums">{notStartedPct}%</span>
                          </div>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Course-specific Enrolled Trainees List */}
                  <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                      <h3 className="text-sm font-bold text-slate-900">Enrolled Trainees</h3>
                      <span className="text-xs text-slate-500 tabular-nums">{courseTrainees.length} forecasters</span>
                    </div>

                    {courseTrainees.length === 0 ? (
                      <p className="text-xs text-slate-500 py-4 text-center">
                        No trainees are currently enrolled in this course.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {courseTrainees.map((t) => (
                          <div key={t.id} className="py-2.5 flex items-center justify-between text-xs">
                            <div className="flex items-center gap-2">
                              <div
                                className={`w-7 h-7 rounded-lg ${t.avatarBg} flex items-center justify-center font-bold text-[10px]`}
                              >
                                {t.initials}
                              </div>
                              <div>
                                <p className="font-semibold text-slate-900">{t.name}</p>
                                <p className="text-[10px] text-slate-500">
                                  {(t.division || 'Not provided').split(',')[1] || t.division || 'Not provided'}
                                </p>
                              </div>
                            </div>
                            <span className="font-mono text-slate-700 tabular-nums">{t.specificProgress}%</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* VIEW: CREATE COURSE - REDESIGNED 3-STEP COURSE CREATION WIZARD (image_19f552a6.png) */}
      {viewState === 'create' && (
        <TrainerCreateCourseWizard
          initialCourse={courseToEdit}
          onCancel={() => {
            setCourseToEdit(null);
            setViewState('list');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onCourseCreated={async (newCourse) => {
            const created = await addCourse(newCourse);
            return created;
          }}
          onCourseUpdated={async (updatedCourse) => {
            const updated = await updateCourse(updatedCourse.id, updatedCourse);
            return updated;
          }}
          onPublishComplete={(status) => {
            setCourseToEdit(null);
            setFilterTab(status === 'Draft' ? 'Draft' : 'All');
            setViewState('list');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          showToast={showToast}
        />
      )}

      {/* ADD MODULE POPUP MODAL (t17-add-module-popup) */}
      {isAddModuleOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-[calc(100vw-2rem)] sm:max-w-md max-h-[85vh] sm:max-h-[90vh] overflow-y-auto p-4 sm:p-6 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Add New Module</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Append curriculum unit to <strong className="text-slate-800">{selectedCourse?.title}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModuleOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveModule} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Module Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={moduleTitle}
                  onChange={(e) => setModuleTitle(e.target.value)}
                  placeholder="e.g. Module 5: Storm Surge Modeling & Coastal Inundation"
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-hidden focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={moduleDesc}
                  onChange={(e) => setModuleDesc(e.target.value)}
                  placeholder="Objectives and operational focus..."
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-hidden focus:border-blue-600 resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Duration</label>
                <input
                  type="text"
                  value={moduleDuration}
                  onChange={(e) => setModuleDuration(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-hidden focus:border-blue-600"
                />
              </div>

              {/* Lessons draft builder */}
              <div className="pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-700">Lessons in this module</span>
                  <span className="text-[11px] text-slate-400">{lessonsDraft.length} lessons</span>
                </div>

                <div className="space-y-1.5 mb-3 max-h-32 overflow-y-auto">
                  {lessonsDraft.map((ls, i) => (
                    <div
                      key={ls.id}
                      className="flex items-center justify-between p-2 rounded-lg bg-slate-50 text-xs"
                    >
                      <span className="truncate max-w-[220px] font-medium text-slate-800">
                        {i + 1}. {ls.title} ({ls.type})
                      </span>
                      <span className="text-[10px] text-slate-400 tabular-nums">{ls.duration}</span>
                    </div>
                  ))}
                </div>

                {/* Quick Add lesson row */}
                <div className="space-y-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200/80">
                  <input
                    type="text"
                    value={newLessonTitle}
                    onChange={(e) => setNewLessonTitle(e.target.value)}
                    placeholder="New lesson title..."
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-hidden"
                  />
                  <div className="flex items-center gap-2">
                    <select
                      value={newLessonType}
                      onChange={(e) => setNewLessonType(e.target.value as any)}
                      className="text-xs px-2 py-1 bg-white border border-slate-200 rounded-lg cursor-pointer"
                    >
                      <option value="video">Video</option>
                      <option value="document">Document</option>
                      <option value="presentation">Presentation</option>
                      <option value="quiz">Quiz</option>
                    </select>
                    <input
                      type="text"
                      value={newLessonDuration}
                      onChange={(e) => setNewLessonDuration(e.target.value)}
                      placeholder="e.g. 30 mins"
                      className="w-24 px-2 py-1 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={handleAddLessonToDraft}
                      className="px-2.5 py-1 text-xs font-semibold text-blue-700 bg-blue-100/70 hover:bg-blue-100 rounded-lg cursor-pointer ml-auto"
                    >
                      + Add
                    </button>
                  </div>
                </div>
              </div>

              {/* Prerequisite toggle */}
              <div className="flex items-center justify-between pt-2">
                <label className="text-xs text-slate-700 font-medium">Require previous module completion</label>
                <input
                  type="checkbox"
                  checked={requirePrerequisite}
                  onChange={(e) => setRequirePrerequisite(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-0 cursor-pointer"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddModuleOpen(false)}
                  className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingModule}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                >
                  {isSavingModule ? 'Saving...' : 'Save Module'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Archive Confirmation Modal */}
      {confirmArchiveCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white w-full max-w-md rounded-2xl p-6 shadow-xl border border-slate-200 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Archive course?</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Archiving <span className="font-semibold text-slate-900">{confirmArchiveCourse.title}</span> removes it from active catalog enrollment while preserving existing trainee progress and records.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isUpdatingStatus}
                onClick={() => setConfirmArchiveCourse(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isUpdatingStatus}
                onClick={() => handleCourseStatusChange(confirmArchiveCourse, 'Archived')}
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition-colors cursor-pointer disabled:opacity-60"
              >
                {isUpdatingStatus ? 'Archiving...' : 'Confirm Archive'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
