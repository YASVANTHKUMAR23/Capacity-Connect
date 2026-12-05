import React, { useState, useEffect, useRef } from 'react';
import { useTraineeData } from '../../context/TraineeDataContext';
import { TraineeTab } from '../../types';
import { traineeApi, TraineeCourseDetails } from '../../services/traineeApi';
import { HeroVideoDialog } from '../magicui/hero-video-dialog';
import {
  ArrowLeft,
  Bookmark,
  Bell,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Check,
  CheckCircle2,
  Lock,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize2,
  Settings,
  Subtitles,
  FileText,
  FileSpreadsheet,
  Presentation,
  ExternalLink,
  Download,
  Video,
  FileArchive,
  Save,
  MessageSquare,
  Send,
  X,
  Sparkles,
  BookOpen,
  Eye,
  Radio,
  Tv,
  FolderGit2,
} from 'lucide-react';

interface TraineeCoursePlayerPageProps {
  onSelectTab: (tab: TraineeTab) => void;
  showToast: (msg: string) => void;
}

interface LessonItem {
  id: string;
  title: string;
  duration: number; // in minutes
  type: 'video' | 'text';
  contentUrl?: string | null;
  completed?: boolean;
  positionSec?: number;
  videoTime?: string;
  readingBadge?: string;
  description: string;
  takeaways: string[];
  hasSatelliteBox?: boolean;
  satelliteName?: string;
  satelliteDesc?: string;
  satelliteImage?: string;
  hasSstMap?: boolean;
  contentSections?: {
    heading: string;
    text: string;
    bullets?: string[];
    image?: string;
    caption?: string;
  }[];
  materials: {
    id: string;
    type: 'PDF' | 'PPT' | 'XLS' | 'link' | 'video' | 'ZIP';
    name: string;
    sizeOrDuration: string;
  }[];
}

interface ModuleItem {
  code: string;
  title: string;
  completedCount: number;
  lessons: LessonItem[];
}

interface CourseCurriculum {
  id: string;
  title: string;
  modules: ModuleItem[];
}

export const TraineeCoursePlayerPage: React.FC<TraineeCoursePlayerPageProps> = ({
  onSelectTab,
  showToast,
}) => {
  const {
    courses,
    profile,
    selectedCourseId,
    setSelectedCourseId,
    savedCourseIds,
    toggleSaveCourse,
    notifications,
    refreshTraineeData,
  } = useTraineeData();

  const currentCourse = courses.find((c) => c.id === selectedCourseId);
  const [courseDetails, setCourseDetails] = useState<TraineeCourseDetails | null>(null);
  const [courseLoadError, setCourseLoadError] = useState('');

  useEffect(() => {
    let active = true;
    setCourseDetails(null);
    setCourseLoadError('');
    if (!currentCourse?.enrolled) return () => { active = false; };
    traineeApi.getCourseDetails(currentCourse.id).then((details) => {
      if (active) setCourseDetails(details);
    }).catch((error) => {
      if (active) setCourseLoadError(error?.message || 'Unable to load course content.');
    });
    return () => { active = false; };
  }, [currentCourse?.id, currentCourse?.enrolled]);

  const curriculum: CourseCurriculum = {
    id: courseDetails?.id || '',
    title: courseDetails?.title || '',
    modules: (courseDetails?.modules || []).map((module) => ({
      code: `M${module.sequenceNumber}`,
      title: module.title,
      completedCount: module.lessons.filter((lesson) => lesson.completed).length,
      lessons: module.lessons.map((lesson) => ({
        id: lesson.id,
        title: lesson.title,
        duration: lesson.durationMinutes,
        type: (lesson.type.toUpperCase() === 'VIDEO' ? 'video' : 'text') as 'video' | 'text',
        contentUrl: lesson.contentUrl,
        completed: lesson.completed,
        positionSec: lesson.positionSec ?? 0,
        description: lesson.description || '',
        takeaways: [],
        materials: (courseDetails?.materials || [])
          .filter((material) =>
            material.lessonId
              ? material.lessonId === lesson.id
              : !material.moduleId || material.moduleId === module.id,
          )
          .map((material) => ({
          id: material.id,
          type: (material.fileFormat.toUpperCase().includes('PPT') ? 'PPT' : material.fileFormat.toUpperCase().includes('XLS') ? 'XLS' : 'PDF') as 'PDF' | 'PPT' | 'XLS',
          name: material.title,
          sizeOrDuration: material.fileSize,
        })),
      })),
    })),
  };

  // Active module & lesson indices
  const [activeModuleIdx, setActiveModuleIdx] = useState<number>(0);
  const [activeLessonIdx, setActiveLessonIdx] = useState<number>(0);

  // Player controls state
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<string>('1x');
  const [useYouTubeIframe, setUseYouTubeIframe] = useState<boolean>(false);

  // Resource panel state: 'materials' | 'notes' | 'discussion'
  const [resourceTab, setResourceTab] = useState<'materials' | 'notes' | 'discussion'>('materials');
  const [isResourceCollapsed, setIsResourceCollapsed] = useState<boolean>(false);
  const [isModuleSidebarCollapsed, setIsModuleSidebarCollapsed] = useState<boolean>(false);

  // Notes state for this course/lesson
  const [userNotes, setUserNotes] = useState<string>('');
  const [isSavingNotes, setIsSavingNotes] = useState(false);
  const [isLoadingNotes, setIsLoadingNotes] = useState(false);

  // Discussion comments
  const [comments, setComments] = useState<
    {
      id: string;
      author: string;
      role: string;
      time: string;
      updatedAt?: string;
      edited?: boolean;
      text: string;
      isOwner?: boolean;
    }[]
  >([]);
  const [newCommentText, setNewCommentText] = useState('');
  const [isPostingComment, setIsPostingComment] = useState(false);
  const [isLoadingComments, setIsLoadingComments] = useState(false);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentText, setEditingCommentText] = useState('');
  const [isUpdatingComment, setIsUpdatingComment] = useState(false);
  const [isUpdatingProgress, setIsUpdatingProgress] = useState(false);
  const videoPositionSaveTimerRef = useRef<number | null>(null);
  const lastSavedVideoSecRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (videoPositionSaveTimerRef.current) {
        window.clearTimeout(videoPositionSaveTimerRef.current);
      }
    };
  }, []);

  const currentModule = curriculum.modules[activeModuleIdx];
  const currentLesson = currentModule?.lessons[activeLessonIdx];

  useEffect(() => {
    let cancelled = false;
    if (!currentLesson?.id) {
      setUserNotes('');
      setComments([]);
      return;
    }
    setIsLoadingNotes(true);
    setIsLoadingComments(true);
    traineeApi
      .getLessonNote(currentLesson.id)
      .then((res) => {
        if (!cancelled) setUserNotes(res.content || '');
      })
      .catch(() => {
        if (!cancelled) setUserNotes('');
      })
      .finally(() => {
        if (!cancelled) setIsLoadingNotes(false);
      });

    traineeApi
      .getLessonDiscussions(currentLesson.id)
      .then((list) => {
        if (!cancelled) setComments(list);
      })
      .catch(() => {
        if (!cancelled) setComments([]);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingComments(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentLesson?.id]);

  // Calculate overall course progress percentage
  const totalLessons = curriculum.modules.reduce((sum, m) => sum + m.lessons.length, 0);
  const currentProgress = currentCourse?.progress ?? 0;

  const isSaved = currentCourse ? savedCourseIds.includes(currentCourse.id) : false;

  const handleDownloadMaterial = async (material: LessonItem['materials'][number]) => {
    try {
      const blob = await traineeApi.downloadLibraryItem(material.id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = material.name;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (error: any) {
      showToast(error?.message || 'Unable to download this resource.');
    }
  };

  if (!currentCourse || !currentCourse.enrolled) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4 text-center">
        <BookOpen className="h-10 w-10 text-slate-400" />
        <h2 className="text-xl font-semibold text-slate-900">Enrolled course required</h2>
        <p className="max-w-md text-sm text-slate-600">Choose one of your enrolled courses to view its published lessons.</p>
        <button onClick={() => onSelectTab('my-courses')} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">View my courses</button>
      </div>
    );
  }

  if (!courseDetails) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4 text-center">
        <BookOpen className="h-10 w-10 text-slate-400" />
        <h2 className="text-xl font-semibold text-slate-900">{courseLoadError ? 'Course content unavailable' : 'Loading course content…'}</h2>
        {courseLoadError && <p className="max-w-md text-sm text-red-600">{courseLoadError}</p>}
      </div>
    );
  }

  if (!currentModule || !currentLesson) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4 text-center">
        <BookOpen className="h-10 w-10 text-slate-400" />
        <h2 className="text-xl font-semibold text-slate-900">No lessons published yet</h2>
        <p className="max-w-md text-sm text-slate-600">The course trainer has not published any lessons for this course.</p>
      </div>
    );
  }

  // Handle lesson navigation
  const handleSelectLesson = (mIdx: number, lIdx: number) => {
    setActiveModuleIdx(mIdx);
    setActiveLessonIdx(lIdx);
    setIsPlaying(false);
  };

  const markLessonCompleted = async (lessonId: string, isCompleted: boolean) => {
    if (isUpdatingProgress) return false;
    setIsUpdatingProgress(true);
    try {
      await traineeApi.updateLessonProgress(lessonId, { isCompleted });
      setCourseDetails((prev) =>
        prev
          ? {
              ...prev,
              modules: prev.modules.map((m) => ({
                ...m,
                lessons: m.lessons.map((l) => (l.id === lessonId ? { ...l, completed: isCompleted } : l)),
              })),
            }
          : prev,
      );
      await refreshTraineeData();
      return true;
    } catch (error: any) {
      showToast(error?.message || 'Unable to save lesson progress.');
      return false;
    } finally {
      setIsUpdatingProgress(false);
    }
  };

  const handleVideoPositionPersist = (lessonId: string, positionSec: number, immediate = false) => {
    const rounded = Math.max(0, Math.floor(positionSec));
    if (!immediate && Math.abs(rounded - lastSavedVideoSecRef.current) < 10) return;
    if (videoPositionSaveTimerRef.current) {
      window.clearTimeout(videoPositionSaveTimerRef.current);
    }
    const saveNow = async () => {
      try {
        lastSavedVideoSecRef.current = rounded;
        await traineeApi.updateLessonProgress(lessonId, { positionSec: rounded });
      } catch {
        // Non-blocking background sync
      }
    };
    if (immediate) {
      void saveNow();
    } else {
      videoPositionSaveTimerRef.current = window.setTimeout(() => void saveNow(), 1500);
    }
  };

  const handleNextLesson = async () => {
    if (!currentLesson.completed) {
      const saved = await markLessonCompleted(currentLesson.id, true);
      if (!saved) return;
    }
    if (activeLessonIdx < currentModule.lessons.length - 1) {
      setActiveLessonIdx(activeLessonIdx + 1);
      setIsPlaying(false);
    } else if (activeModuleIdx < curriculum.modules.length - 1) {
      setActiveModuleIdx(activeModuleIdx + 1);
      setActiveLessonIdx(0);
      setIsPlaying(false);
    } else {
      // Course completed
      showToast('🎉 Congratulations! You have completed all course lessons.');
      onSelectTab('my-courses');
    }
  };

  const handlePrevLesson = () => {
    if (activeLessonIdx > 0) {
      setActiveLessonIdx(activeLessonIdx - 1);
      setIsPlaying(false);
    } else if (activeModuleIdx > 0) {
      const prevMod = curriculum.modules[activeModuleIdx - 1];
      setActiveModuleIdx(activeModuleIdx - 1);
      setActiveLessonIdx(prevMod.lessons.length - 1);
      setIsPlaying(false);
    }
  };

  const isFirstLesson = activeModuleIdx === 0 && activeLessonIdx === 0;
  const isLastLesson =
    activeModuleIdx === curriculum.modules.length - 1 &&
    activeLessonIdx === currentModule.lessons.length - 1;

  const handleSaveNotes = async () => {
    if (!currentLesson?.id || isSavingNotes) return;
    setIsSavingNotes(true);
    try {
      await traineeApi.saveLessonNote(currentLesson.id, userNotes);
      showToast('Notes saved to your account.');
    } catch (error: any) {
      showToast(error?.message || 'Unable to save notes.');
    } finally {
      setIsSavingNotes(false);
    }
  };

  const handleDeleteNotes = async () => {
    if (!currentLesson?.id || isSavingNotes) return;
    setIsSavingNotes(true);
    try {
      await traineeApi.deleteLessonNote(currentLesson.id);
      setUserNotes('');
      showToast('Lesson notes cleared.');
    } catch (error: any) {
      showToast(error?.message || 'Unable to delete notes.');
    } finally {
      setIsSavingNotes(false);
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommentText.trim() || !currentLesson?.id || isPostingComment) return;
    setIsPostingComment(true);
    try {
      const created = await traineeApi.postLessonDiscussion(currentLesson.id, newCommentText.trim());
      setComments((prev) => [created, ...prev]);
      setNewCommentText('');
      showToast('Your comment was posted to the lesson discussion.');
    } catch (error: any) {
      showToast(error?.message || 'Unable to post comment.');
    } finally {
      setIsPostingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      await traineeApi.deleteLessonDiscussion(commentId);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      showToast('Comment removed.');
    } catch (error: any) {
      showToast(error?.message || 'Unable to delete comment.');
    }
  };

  const handleSaveEditComment = async (commentId: string) => {
    if (!editingCommentText.trim() || isUpdatingComment) return;
    setIsUpdatingComment(true);
    try {
      const updated = await traineeApi.updateLessonDiscussion(commentId, editingCommentText.trim());
      setComments((prev) => prev.map((c) => (c.id === commentId ? updated : c)));
      setEditingCommentId(null);
      setEditingCommentText('');
      showToast('Comment updated.');
    } catch (error: any) {
      showToast(error?.message || 'Unable to update comment.');
    } finally {
      setIsUpdatingComment(false);
    }
  };

  return (
    <div className="space-y-4 max-w-[1600px] mx-auto min-w-0">
      {/* ======================================================== */}
      {/* 1. TOP HEADER & BREADCRUMB BAR (Matches image_ee9f16cc.png) */}
      {/* ======================================================== */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-[#e6e9f2]">
        <div>
          {/* Breadcrumb matching mockup */}
          <div className="flex items-center gap-1.5 text-xs text-[#5b6478] mb-1">
            <button
              type="button"
              onClick={() => onSelectTab('my-courses')}
              className="hover:text-[#1f5eff] font-semibold flex items-center gap-1 cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#1f5eff]" />
              <span>My courses</span>
            </button>
            <span>›</span>
            <span className="truncate max-w-xs sm:max-w-md font-medium text-slate-700">
              {currentCourse.title}
            </span>
          </div>

          <h1 className="text-xl sm:text-2xl font-bold text-[#1c2333] tracking-tight">
            {currentCourse.title}
          </h1>
          <p className="text-xs text-[#5b6478] mt-0.5 font-medium">
            {currentModule.code} · {currentModule.title}
          </p>
        </div>

        {/* Right user & progress cluster matching mockup */}
        <div className="flex items-center gap-3.5 sm:gap-4 shrink-0 flex-wrap">
          {/* Bookmark Button */}
          <button
            type="button"
            onClick={() => {
              toggleSaveCourse(currentCourse.id);
              showToast(isSaved ? 'Course removed from bookmarks.' : 'Course saved to bookmarks.');
            }}
            className={`p-2 rounded-xl border transition-colors cursor-pointer ${
              isSaved
                ? 'bg-blue-50 border-blue-200 text-[#1f5eff]'
                : 'bg-white border-[#e6e9f2] text-slate-400 hover:text-slate-700'
            }`}
            title="Bookmark Course"
          >
            <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-[#1f5eff]' : ''}`} />
          </button>

          {/* Quick Access to Course Library files */}
          <button
            type="button"
            onClick={() => {
              setSelectedCourseId(currentCourse.id);
              onSelectTab('library');
            }}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold border border-blue-200 transition-colors cursor-pointer"
            title="Open Course Library files"
          >
            <FolderGit2 className="w-3.5 h-3.5" />
            <span>Course Library</span>
          </button>

          {/* Course Overall Progress Indicator */}
          <div className="flex items-center gap-2 pl-3 border-l border-slate-200">
            <span className="text-xs font-bold text-[#1c2333]">
              {currentProgress}% Complete
            </span>
            <div className="w-24 sm:w-28 h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-2 bg-[#1f5eff] rounded-full transition-all duration-300"
                style={{ width: `${currentProgress}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* ======================================================== */}
      {/* 2. THREE-COLUMN PLAYER GRID (Matches image_ee9f16cc.png)   */}
      {/* ======================================================== */}
      <div
        className={`grid gap-4 items-start ${
          isModuleSidebarCollapsed && isResourceCollapsed
            ? 'grid-cols-1'
            : isModuleSidebarCollapsed && !isResourceCollapsed
            ? 'grid-cols-1 lg:grid-cols-[1fr_310px]'
            : !isModuleSidebarCollapsed && isResourceCollapsed
            ? 'grid-cols-1 lg:grid-cols-[280px_1fr]'
            : 'grid-cols-1 lg:grid-cols-[280px_1fr_310px]'
        }`}
      >
        {/* ======================================================== */}
        {/* COL 1: COURSE CONTENT SIDEBAR (Horizontal when collapsed) */}
        {/* ======================================================== */}
        {isModuleSidebarCollapsed ? (
          <aside className="col-span-full w-full bg-white rounded-2xl border border-[#e6e9f2] shadow-2xs p-2.5 sm:px-4 sm:py-2.5 flex flex-row items-center justify-between gap-3 overflow-x-auto no-scrollbar transition-all">
            <div className="flex flex-row items-center gap-2.5 overflow-x-auto no-scrollbar min-w-0 flex-1">
              {/* Expand Button */}
              <button
                type="button"
                onClick={() => setIsModuleSidebarCollapsed(false)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 text-[#1f5eff] hover:bg-blue-100 font-bold text-xs transition-colors cursor-pointer shrink-0"
                title="Expand course modules"
                aria-label="Expand course modules"
              >
                <ChevronRight className="w-4 h-4" />
                <span>Modules</span>
                <span className="text-[10px] text-blue-600/70 font-semibold hidden sm:inline">
                  ({curriculum.modules.length})
                </span>
              </button>

              <div className="w-px h-6 bg-slate-200 shrink-0" />

              {/* Horizontal Module Pills */}
              <div className="flex flex-row items-center gap-2 overflow-x-auto no-scrollbar py-0.5 min-w-0">
                {curriculum.modules.map((mod, mIdx) => {
                  const isModActive = mIdx === activeModuleIdx;
                  const isModCompleted = mod.completedCount === mod.lessons.length;
                  return (
                    <button
                      key={mod.code}
                      type="button"
                      onClick={() => {
                        handleSelectLesson(mIdx, 0);
                      }}
                      title={`${mod.code}: ${mod.title} (${mod.completedCount}/${mod.lessons.length} lessons completed)`}
                      className={`h-8 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shrink-0 whitespace-nowrap ${
                        isModActive
                          ? 'bg-[#1f5eff] text-white shadow-xs'
                          : isModCompleted
                          ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
                          : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200/80'
                      }`}
                    >
                      <span className="font-extrabold">{mod.code}</span>
                      <span className="font-medium text-[11px] truncate max-w-[120px] sm:max-w-[180px]">
                        {mod.title}
                      </span>
                      {isModCompleted ? (
                        <Check className={`w-3 h-3 ${isModActive ? 'text-white' : 'text-emerald-600'}`} />
                      ) : (
                        <span className="text-[10px] font-semibold opacity-75">
                          {mod.completedCount}/{mod.lessons.length}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick status on right */}
            <div className="hidden md:flex items-center gap-2 shrink-0 text-xs text-[#5b6478] pl-2 border-l border-slate-200">
              <span className="text-[11px] font-semibold text-slate-500">
                Active: <strong className="text-slate-800">{currentModule.code}</strong>
              </span>
              <button
                type="button"
                onClick={() => setIsModuleSidebarCollapsed(false)}
                className="text-[11px] font-bold text-[#1f5eff] hover:underline cursor-pointer"
              >
                View syllabus
              </button>
            </div>
          </aside>
        ) : (
          <aside className="bg-white rounded-2xl border border-[#e6e9f2] shadow-2xs p-3.5 sm:p-4 space-y-3">
            <div className="flex items-center justify-between pb-1 border-b border-slate-100">
              <div>
                <h2 className="text-sm font-bold text-[#1c2333]">Course content</h2>
                <p className="text-[11px] text-[#5b6478] mt-0.5">
                  {curriculum.modules.length} Modules · {totalLessons} Lessons
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModuleSidebarCollapsed(true)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                title="Close course modules sidebar"
                aria-label="Close course modules sidebar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

          {/* Accordion list */}
          <div className="space-y-2">
            {curriculum.modules.map((mod, mIdx) => {
              const isModActive = mIdx === activeModuleIdx;
              const isModCompleted = mod.completedCount === mod.lessons.length;

              return (
                <div
                  key={mod.code}
                  className="rounded-xl border border-slate-200/80 overflow-hidden"
                >
                  {/* Module header button */}
                  <button
                    type="button"
                    onClick={() => {
                      if (mIdx !== activeModuleIdx) {
                        handleSelectLesson(mIdx, 0);
                      }
                    }}
                    className={`w-full px-3 py-2.5 flex items-center justify-between text-left text-xs font-bold transition-colors cursor-pointer ${
                      isModActive
                        ? 'bg-[#1f5eff] text-white'
                        : 'bg-white hover:bg-slate-50 text-[#1c2333]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[10.5px] font-bold ${
                          isModActive
                            ? 'bg-white text-[#1f5eff]'
                            : 'bg-blue-50 text-[#1f5eff]'
                        }`}
                      >
                        {mod.code}
                      </span>
                      <span className="truncate">{mod.title}</span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 ml-2">
                      <span
                        className={`text-[11px] font-semibold ${
                          isModActive ? 'text-white/90' : 'text-[#5b6478]'
                        }`}
                      >
                        {isModCompleted ? (
                          <span className="flex items-center gap-0.5 text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-md text-[10px]">
                            <Check className="w-3 h-3" />
                            {mod.completedCount}/{mod.lessons.length}
                          </span>
                        ) : (
                          `${mod.completedCount}/${mod.lessons.length}`
                        )}
                      </span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform duration-200 ${
                          isModActive ? 'rotate-180 text-white' : 'text-slate-400'
                        }`}
                      />
                    </div>
                  </button>

                  {/* Lessons list inside this module */}
                  {isModActive && (
                    <div className="bg-slate-50/70 p-1.5 space-y-1 border-t border-slate-100">
                      {mod.lessons.map((lesson, lIdx) => {
                        const isLessonActive = lIdx === activeLessonIdx;
                        const isLessonDone = lIdx < mod.completedCount;
                        const isLessonLocked = lIdx > mod.completedCount && !isLessonActive;

                        return (
                          <button
                            key={lesson.id}
                            type="button"
                            onClick={() => handleSelectLesson(mIdx, lIdx)}
                            className={`w-full px-2.5 py-2 rounded-lg flex items-center justify-between text-left text-xs transition-colors cursor-pointer ${
                              isLessonActive
                                ? 'bg-blue-100/80 text-[#1f5eff] font-bold shadow-2xs'
                                : 'text-slate-700 hover:bg-white hover:text-slate-900'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0 pr-2">
                              {/* State circle icon matching mockup */}
                              <span
                                className={`w-4 h-4 rounded-full grid place-items-center text-[10px] shrink-0 font-bold ${
                                  isLessonDone
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : isLessonActive
                                    ? 'bg-[#1f5eff] text-white'
                                    : isLessonLocked
                                    ? 'bg-slate-200 text-slate-500'
                                    : 'bg-blue-50 text-blue-600'
                                }`}
                              >
                                {isLessonDone ? (
                                  <Check className="w-2.5 h-2.5" />
                                ) : isLessonActive ? (
                                  <Play className="w-2 h-2 fill-white" />
                                ) : isLessonLocked ? (
                                  <Lock className="w-2.5 h-2.5" />
                                ) : (
                                  '•'
                                )}
                              </span>

                              <span className="truncate">
                                {mIdx + 1}.{lIdx + 1} {lesson.title}
                              </span>
                            </div>

                            <span className="text-[10px] font-medium text-slate-400 shrink-0">
                              {lesson.duration} min
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </aside>
      )}

        {/* ======================================================== */}
        {/* COL 2: MAIN LESSON STAGE (Center) */}
        {/* ======================================================== */}
        <section className="bg-white rounded-2xl border border-[#e6e9f2] shadow-2xs p-4 sm:p-6 space-y-4 min-w-0">
          {/* A. If Video Lesson: Video Player with Magic UI HeroVideoDialog */}
          {currentLesson.type === 'video' ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs pb-1">
                <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse" />
                  IMD Learning Media · {currentLesson.title}
                </span>

                <span className="text-slate-500 text-[11px] font-semibold flex items-center gap-1">
                  <Tv className="w-3.5 h-3.5 text-blue-600" />
                  <span>Duration: {currentLesson.duration} min</span>
                </span>
              </div>

              {/* Video player supporting direct media playback position persistence + embed dialog */}
              <div className="w-full rounded-2xl overflow-hidden bg-black shadow-md border border-slate-800">
                {currentLesson.contentUrl &&
                /\.(mp4|webm|ogg)(\?.*)?$/i.test(currentLesson.contentUrl) ? (
                  <video
                    key={currentLesson.id}
                    src={currentLesson.contentUrl}
                    controls
                    className="w-full aspect-video bg-black"
                    onLoadedMetadata={(e) => {
                      if (currentLesson.positionSec && currentLesson.positionSec > 0) {
                        e.currentTarget.currentTime = currentLesson.positionSec;
                      }
                      lastSavedVideoSecRef.current = currentLesson.positionSec || 0;
                    }}
                    onTimeUpdate={(e) =>
                      handleVideoPositionPersist(currentLesson.id, e.currentTarget.currentTime, false)
                    }
                    onPause={(e) =>
                      handleVideoPositionPersist(currentLesson.id, e.currentTarget.currentTime, true)
                    }
                    onEnded={() => {
                      if (!currentLesson.completed) {
                        void markLessonCompleted(currentLesson.id, true);
                      }
                    }}
                  />
                ) : currentLesson.contentUrl ? (
                  <HeroVideoDialog
                    className="w-full"
                    animationStyle="from-center"
                    videoSrc={currentLesson.contentUrl}
                    thumbnailSrc="https://images.unsplash.com/photo-1527482797697-8795b05a13fe?w=1200&auto=format&fit=crop&q=80"
                    thumbnailAlt={currentLesson.title}
                  />
                ) : (
                  <div className="aspect-video flex items-center justify-center text-xs text-slate-300 bg-slate-900">
                    No video source attached to this lesson.
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* B. If Text Lesson: Rich formatted view matching image_c48c9581.png */
            <div className="space-y-4">
              {/* Header Badges matching image_c48c9581.png */}
              <div className="flex items-center gap-2 flex-wrap text-xs">
                <span className="px-2.5 py-1 rounded-md bg-blue-50 text-[#1f5eff] font-bold text-[11px] flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5" />
                  Text Lesson
                </span>
                <span className="text-[#5b6478] text-[11px] flex items-center gap-1">
                  <span>·</span>
                  <span>{currentLesson.duration} min read</span>
                </span>
                <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 font-semibold text-[11px] flex items-center gap-1">
                  <Eye className="w-3.5 h-3.5 text-slate-500" />
                  Reading
                </span>
              </div>

              {/* Title & Description */}
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-[#1c2333] tracking-tight">
                  {currentLesson.title}
                </h2>
                <p className="text-xs sm:text-sm text-[#5b6478] leading-relaxed mt-2">
                  {currentLesson.description}
                </p>
              </div>

              {/* Dynamic Content Sections */}
              {currentLesson.contentSections?.map((sec, idx) => (
                <div
                  key={idx}
                  className="space-y-2.5 pt-2 border-t border-slate-100 text-xs text-slate-700"
                >
                  <h3 className="text-sm font-bold text-[#1c2333]">{sec.heading}</h3>
                  <p className="leading-relaxed">{sec.text}</p>
                  {sec.bullets && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                      <ul className="space-y-1.5 list-disc pl-5 text-slate-600">
                        {sec.bullets.map((b, bIdx) => (
                          <li key={bIdx}>{b}</li>
                        ))}
                      </ul>
                      {sec.image && (
                        <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-900 shadow-2xs">
                          <img
                            src={sec.image}
                            alt={sec.caption || 'Meteorology visual'}
                            className="w-full h-32 object-cover"
                          />
                          {sec.caption && (
                            <div className="p-1.5 bg-slate-950 text-[10px] text-slate-300 text-center font-mono">
                              {sec.caption}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}

              {/* SST Map Callout if lesson has SST */}
              {currentLesson.hasSstMap && (
                <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/50 space-y-2 text-xs">
                  <h4 className="font-bold text-slate-900">
                    Sea Surface Temperature (SST) & Heat Content
                  </h4>
                  <p className="text-slate-600 leading-relaxed">
                    Ocean Heat Content (OHC &gt; 50 kJ/cm²) coupled with positive SST anomalies over 28°C provides explosive energy for cyclogenesis in the central Bay of Bengal.
                  </p>
                  <div className="rounded-xl overflow-hidden border border-slate-300 max-h-48 bg-slate-950">
                    <img
                      src="https://images.unsplash.com/photo-1507499739999-097706ad8914?w=800&auto=format&fit=crop&q=80"
                      alt="SST Heat Anomaly Map"
                      className="w-full h-44 object-cover"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Lesson Title & Description (for video lessons) */}
          {currentLesson.type === 'video' && (
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-[#1c2333] tracking-tight">
                {currentLesson.title}
              </h2>
              <p className="text-xs sm:text-sm text-[#5b6478] leading-relaxed mt-1">
                {currentLesson.description}
              </p>
            </div>
          )}

          {/* Key Takeaways Card matching image_ee9f16cc.png */}
          <div className="p-4 sm:p-5 rounded-2xl bg-[#eef4ff] border border-[#dfebff] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex-1 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#1f5eff]">
                <Sparkles className="w-4 h-4 text-[#1f5eff]" />
                <span>Key takeaways</span>
              </div>
              <ul className="space-y-1 text-xs text-slate-700 list-disc pl-5">
                {currentLesson.takeaways.map((point, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {point}
                  </li>
                ))}
              </ul>
            </div>

            {/* Graphic Illustration on the right matching mockup (concentric cyclone path curve) */}
            <div className="w-32 h-24 rounded-xl bg-gradient-to-br from-[#dce9ff] to-[#c7dcff] grid place-items-center shrink-0 border border-blue-200 shadow-inner">
              <svg className="w-24 h-16 text-[#1f5eff]" viewBox="0 0 100 60" fill="none">
                <path
                  d="M10 50 C 30 45, 40 20, 70 25 S 90 10, 95 12"
                  stroke="#1f5eff"
                  strokeWidth="2.5"
                  strokeDasharray="4 2"
                />
                <circle cx="70" cy="25" r="4" fill="#1f5eff" />
                <circle cx="70" cy="25" r="8" stroke="#1f5eff" strokeWidth="1" opacity="0.6" />
                <circle cx="70" cy="25" r="13" stroke="#1f5eff" strokeWidth="1" opacity="0.3" />
                <circle cx="95" cy="12" r="3" fill="#15803d" />
              </svg>
            </div>
          </div>

          {/* Special Satellite Box if lesson has one matching image_c48c9581.png */}
          {currentLesson.hasSatelliteBox && (
            <div className="p-4 rounded-xl bg-[#f0f4fd] border border-blue-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 grid place-items-center shrink-0 mt-0.5">
                  <Radio className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-bold text-slate-900">
                    Key satellite: {currentLesson.satelliteName}
                  </h4>
                  <p className="text-slate-600 mt-0.5 leading-relaxed">
                    {currentLesson.satelliteDesc}
                  </p>
                </div>
              </div>

              {currentLesson.satelliteImage && (
                <div className="w-28 h-16 rounded-lg overflow-hidden shrink-0 border border-slate-200 bg-slate-950">
                  <img
                    src={currentLesson.satelliteImage}
                    alt={currentLesson.satelliteName || 'Satellite'}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
            </div>
          )}

          {/* Footer Navigation Bar matching image_ee9f16cc.png */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100">
            <button
              type="button"
              disabled={isFirstLesson}
              onClick={handlePrevLesson}
              className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer flex items-center gap-1 ${
                isFirstLesson
                  ? 'border-slate-200 text-slate-300 cursor-not-allowed bg-slate-50'
                  : 'border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Previous lesson</span>
            </button>

            <button
              type="button"
              disabled={isUpdatingProgress}
              onClick={() => void markLessonCompleted(currentLesson.id, !currentLesson.completed)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer flex items-center gap-1.5 ${
                currentLesson.completed
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>
                {isUpdatingProgress
                  ? 'Saving...'
                  : currentLesson.completed
                    ? 'Completed'
                    : 'Mark complete'}
              </span>
            </button>

            <button
              type="button"
              disabled={isUpdatingProgress}
              onClick={handleNextLesson}
              className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#1f5eff] hover:bg-blue-600 disabled:opacity-60 text-white transition-all cursor-pointer flex items-center gap-1 shadow-xs"
            >
              <span>{isLastLesson ? 'Finish course ✓' : 'Next lesson'}</span>
              {!isLastLesson && <ChevronRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </section>

        {/* ======================================================== */}
        {/* COL 3: COLLAPSIBLE RESOURCE PANEL (Right) matching mockup */}
        {/* ======================================================== */}
        {!isResourceCollapsed ? (
          <aside className="bg-white rounded-2xl border border-[#e6e9f2] shadow-2xs overflow-hidden flex flex-col min-w-0">
            {/* Top Tabs: Materials | Notes | Discussion | Close ✕ */}
            <div className="flex items-center border-b border-[#e6e9f2] bg-white">
              <button
                type="button"
                onClick={() => setResourceTab('materials')}
                className={`flex-1 py-3 text-xs font-bold border-b-2 transition-colors cursor-pointer text-center ${
                  resourceTab === 'materials'
                    ? 'border-[#1f5eff] text-[#1f5eff]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Materials
              </button>

              <button
                type="button"
                onClick={() => setResourceTab('notes')}
                className={`flex-1 py-3 text-xs font-bold border-b-2 transition-colors cursor-pointer text-center ${
                  resourceTab === 'notes'
                    ? 'border-[#1f5eff] text-[#1f5eff]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Notes
              </button>

              <button
                type="button"
                onClick={() => setResourceTab('discussion')}
                className={`flex-1 py-3 text-xs font-bold border-b-2 transition-colors cursor-pointer text-center ${
                  resourceTab === 'discussion'
                    ? 'border-[#1f5eff] text-[#1f5eff]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Discussion
              </button>

              {/* Close / Collapse Button ✕ matching mockup */}
              <button
                type="button"
                onClick={() => setIsResourceCollapsed(true)}
                className="px-3 py-3 text-slate-400 hover:text-slate-700 cursor-pointer"
                title="Collapse resource panel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Panel Content based on Tab */}
            <div className="p-4 space-y-4 text-xs">
              {/* TAB 1: MATERIALS */}
              {resourceTab === 'materials' && (
                <div className="space-y-4">
                  {/* Lesson materials */}
                  <div>
                    <h3 className="font-bold text-[#1c2333] text-xs">Lesson materials</h3>
                    <p className="text-[11px] text-[#5b6478] mt-0.5 mb-2.5">
                      Download and view resources for this lesson.
                    </p>

                    <div className="space-y-2">
                      {currentLesson.materials.map((mat, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 rounded-xl border border-slate-100 hover:border-slate-200 bg-slate-50/60 flex items-center justify-between gap-2.5 group transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {/* File type badge matching mockup */}
                            <span
                              className={`w-7 h-7 rounded-lg text-[9px] font-bold grid place-items-center shrink-0 ${
                                mat.type === 'PDF'
                                  ? 'bg-rose-100 text-rose-700'
                                  : mat.type === 'PPT'
                                  ? 'bg-amber-100 text-amber-700'
                                  : mat.type === 'XLS'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : mat.type === 'video'
                                  ? 'bg-blue-100 text-blue-700'
                                  : mat.type === 'ZIP'
                                  ? 'bg-purple-100 text-purple-700'
                                  : 'bg-indigo-100 text-indigo-700'
                              }`}
                            >
                              {mat.type === 'link' ? '↗' : mat.type === 'video' ? '▶' : mat.type}
                            </span>
                            <div className="min-w-0">
                              <span className="font-bold text-[#1c2333] block truncate text-[11px] group-hover:text-blue-600">
                                {mat.name}
                              </span>
                              <span className="text-[10px] text-[#5b6478]">
                                {mat.sizeOrDuration}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => void handleDownloadMaterial(mat)}
                            className="text-[#1f5eff] hover:text-blue-800 p-1.5 rounded-lg hover:bg-blue-50 transition-colors cursor-pointer shrink-0"
                            title="Download resource"
                          >
                            {mat.type === 'link' ? (
                              <ExternalLink className="w-3.5 h-3.5" />
                            ) : (
                              <Download className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                </div>
              )}

              {/* TAB 2: NOTES */}
              {resourceTab === 'notes' && (
                <div className="space-y-3">
                  <div>
                    <h3 className="font-bold text-[#1c2333] text-xs">My lesson notes</h3>
                    <p className="text-[11px] text-[#5b6478] mt-0.5">
                      Private notes saved to your learning space.
                    </p>
                  </div>

                  <textarea
                    rows={8}
                    value={userNotes}
                    onChange={(e) => setUserNotes(e.target.value)}
                    placeholder="Write your observation notes for this lesson..."
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 leading-relaxed focus:outline-hidden focus:ring-2 focus:ring-[#1f5eff]/30"
                  />

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isSavingNotes || isLoadingNotes}
                      onClick={() => void handleSaveNotes()}
                      className="flex-1 py-2 bg-[#1f5eff] hover:bg-blue-600 disabled:opacity-60 text-white rounded-xl text-xs font-semibold cursor-pointer shadow-xs flex items-center justify-center gap-1.5"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{isSavingNotes ? 'Saving...' : 'Save notes'}</span>
                    </button>
                    {userNotes && (
                      <button
                        type="button"
                        disabled={isSavingNotes}
                        onClick={() => void handleDeleteNotes()}
                        className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: DISCUSSION */}
              {resourceTab === 'discussion' && (
                <div className="space-y-3">
                  <div>
                    <h3 className="font-bold text-[#1c2333] text-xs">Lesson discussion</h3>
                    <p className="text-[11px] text-[#5b6478] mt-0.5">
                      Ask questions and share insights with your learning group.
                    </p>
                  </div>

                  <form onSubmit={handlePostComment} className="space-y-2">
                    <textarea
                      rows={3}
                      value={newCommentText}
                      onChange={(e) => setNewCommentText(e.target.value)}
                      placeholder="Ask your instructor or peers a question..."
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-[#1f5eff]/30"
                    />
                    <button
                      type="submit"
                      disabled={isPostingComment || !newCommentText.trim()}
                      className="w-full py-1.5 bg-[#1f5eff] hover:bg-blue-600 disabled:opacity-60 text-white rounded-xl text-xs font-semibold cursor-pointer flex items-center justify-center gap-1 shadow-xs"
                    >
                      <Send className="w-3 h-3" />
                      <span>{isPostingComment ? 'Posting...' : 'Post comment'}</span>
                    </button>
                  </form>

                  {/* Comment stream */}
                  <div className="space-y-2.5 pt-2 border-t border-slate-100 max-h-60 overflow-y-auto">
                    {isLoadingComments ? (
                      <p className="text-[11px] text-slate-400 py-2">Loading discussion...</p>
                    ) : comments.length === 0 ? (
                      <p className="text-[11px] text-slate-400 py-2">No discussion comments yet. Start the conversation.</p>
                    ) : (
                      comments.map((c) => (
                        <div key={c.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900">{c.author}</span>
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] text-slate-400">
                                {new Date(c.updatedAt || c.time).toLocaleString()}
                                {c.edited ? ' (edited)' : ''}
                              </span>
                              {c.isOwner && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingCommentId(c.id);
                                      setEditingCommentText(c.text);
                                    }}
                                    className="text-[10px] text-blue-600 hover:underline cursor-pointer"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteComment(c.id)}
                                    className="text-[10px] text-rose-600 hover:underline cursor-pointer"
                                  >
                                    Delete
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                          <span className="text-[10px] text-blue-700 font-medium block">
                            {c.role}
                          </span>
                          {editingCommentId === c.id ? (
                            <div className="mt-1.5 space-y-1.5">
                              <textarea
                                rows={2}
                                value={editingCommentText}
                                onChange={(e) => setEditingCommentText(e.target.value)}
                                className="w-full p-2 bg-white border border-slate-200 rounded-lg text-[11px] text-slate-800"
                              />
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isUpdatingComment || !editingCommentText.trim()}
                                  onClick={() => void handleSaveEditComment(c.id)}
                                  className="px-2.5 py-1 rounded-lg bg-[#1f5eff] text-white text-[10px] font-semibold cursor-pointer disabled:opacity-60"
                                >
                                  {isUpdatingComment ? 'Saving...' : 'Save'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCommentId(null);
                                    setEditingCommentText('');
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-slate-200 text-slate-700 text-[10px] font-semibold cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <p className="text-slate-600 text-[11px] mt-1 leading-relaxed">
                              {c.text}
                            </p>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </aside>
        ) : (
          /* Vertical Restore Dock on Right Edge matching image_c48c9581.png */
          <div className="fixed right-4 top-1/2 -translate-y-1/2 z-40 bg-white rounded-2xl border border-[#e6e9f2] shadow-xl p-2 flex flex-col items-center gap-2 animate-in fade-in">
            <button
              type="button"
              onClick={() => {
                setResourceTab('materials');
                setIsResourceCollapsed(false);
              }}
              className="p-2 rounded-xl text-[#1f5eff] hover:bg-blue-50 transition-colors cursor-pointer"
              title="Open Materials"
            >
              <FileText className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setResourceTab('notes');
                setIsResourceCollapsed(false);
              }}
              className="p-2 rounded-xl text-[#1f5eff] hover:bg-blue-50 transition-colors cursor-pointer"
              title="Open Notes"
            >
              <Save className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setResourceTab('discussion');
                setIsResourceCollapsed(false);
              }}
              className="p-2 rounded-xl text-[#1f5eff] hover:bg-blue-50 transition-colors cursor-pointer"
              title="Open Discussion"
            >
              <MessageSquare className="w-5 h-5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
