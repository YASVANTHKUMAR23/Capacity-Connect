import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderGit2,
  Layers,
  Loader2,
  Play,
  Presentation,
  RefreshCw,
  User,
  Video,
} from 'lucide-react';
import { adminApi, AdminCourseDetails } from '../../services/adminApi';

interface AdminCourseReviewPageProps {
  courseId: string;
  onBack: () => void;
}

export const AdminCourseReviewPage: React.FC<AdminCourseReviewPageProps> = ({
  courseId,
  onBack,
}) => {
  const [course, setCourse] = useState<AdminCourseDetails | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedModules, setExpandedModules] = useState<Record<string, boolean>>({});
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);

  const loadCourse = async () => {
    setIsLoading(true);
    setError(null);
    setCourse(null);
    setSelectedLessonId(null);
    try {
      const data = await adminApi.getCourseDetails(courseId);
      setCourse(data);
      const initialExpanded: Record<string, boolean> = {};
      data.modules.forEach((m, idx) => {
        initialExpanded[m.id] = idx === 0;
      });
      setExpandedModules(initialExpanded);
      const firstLesson = data.modules.find((m) => m.lessons.length > 0)?.lessons[0];
      if (firstLesson) {
        setSelectedLessonId(firstLesson.id);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load course details.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    const run = async () => {
      setIsLoading(true);
      setError(null);
      setCourse(null);
      setSelectedLessonId(null);
      try {
        const data = await adminApi.getCourseDetails(courseId);
        if (!active) return;
        setCourse(data);
        const initialExpanded: Record<string, boolean> = {};
        data.modules.forEach((m, idx) => {
          initialExpanded[m.id] = idx === 0;
        });
        setExpandedModules(initialExpanded);
        const firstLesson = data.modules.find((m) => m.lessons.length > 0)?.lessons[0];
        if (firstLesson) {
          setSelectedLessonId(firstLesson.id);
        }
      } catch (err: any) {
        if (!active) return;
        setError(err?.message || 'Failed to load course details.');
      } finally {
        if (active) setIsLoading(false);
      }
    };
    run();
    return () => {
      active = false;
    };
  }, [courseId]);

  const flatLessons = useMemo(() => {
    if (!course) return [];
    return course.modules.flatMap((mod) =>
      mod.lessons.map((lesson) => ({
        ...lesson,
        moduleId: mod.id,
        moduleTitle: mod.title,
      }))
    );
  }, [course]);

  const currentLessonIndex = flatLessons.findIndex((l) => l.id === selectedLessonId);
  const currentLesson = currentLessonIndex >= 0 ? flatLessons[currentLessonIndex] : null;
  const prevLesson = currentLessonIndex > 0 ? flatLessons[currentLessonIndex - 1] : null;
  const nextLesson =
    currentLessonIndex >= 0 && currentLessonIndex < flatLessons.length - 1
      ? flatLessons[currentLessonIndex + 1]
      : null;

  const handleSelectLesson = (lessonId: string, moduleId: string) => {
    setSelectedLessonId(lessonId);
    setExpandedModules((prev) => ({ ...prev, [moduleId]: true }));
  };

  const toggleModule = (moduleId: string) => {
    setExpandedModules((prev) => ({ ...prev, [moduleId]: !prev[moduleId] }));
  };

  const statusBadgeClass = (status: string) => {
    if (status === 'Active') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (status === 'Inactive') return 'bg-slate-100 text-slate-600 border-slate-200';
    return 'bg-amber-50 text-amber-700 border-amber-200';
  };

  const getMaterialIcon = (format?: string | null) => {
    const fmt = (format || '').toLowerCase();
    if (fmt.includes('ppt')) return <Presentation className="w-4 h-4 text-orange-500" />;
    if (fmt.includes('xls') || fmt.includes('csv'))
      return <FileSpreadsheet className="w-4 h-4 text-emerald-600" />;
    if (fmt.includes('mp4') || fmt.includes('video'))
      return <Video className="w-4 h-4 text-purple-600" />;
    if (fmt.includes('link') || fmt.includes('url'))
      return <ExternalLink className="w-4 h-4 text-blue-600" />;
    return <FileText className="w-4 h-4 text-rose-600" />;
  };

  if (isLoading) {
    return (
      <div className="space-y-6 w-full max-w-full">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Course Management
        </button>
        <div className="bg-white rounded-xl border border-slate-200 p-8 flex flex-col items-center justify-center min-h-[320px] gap-3">
          <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
          <p className="text-sm text-slate-500">Loading course content for review...</p>
        </div>
      </div>
    );
  }

  if (error || !course) {
    return (
      <div className="space-y-6 w-full max-w-full">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Course Management
        </button>
        <div className="bg-white rounded-xl border border-rose-200 p-8 text-center space-y-4">
          <p className="text-sm font-medium text-rose-700">
            {error || 'Course not found.'}
          </p>
          <button
            type="button"
            onClick={loadCourse}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700"
          >
            <RefreshCw className="w-4 h-4" />
            Retry
          </button>
        </div>
      </div>
    );
  }

  const moduleMaterials = course.materials.filter(
    (m) => !currentLesson || !m.moduleId || m.moduleId === currentLesson.moduleId
  );

  return (
    <div className="space-y-6 w-full max-w-full min-w-0">
      {/* Top Bar: Back Navigation + Read-Only Badge */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Course Management
        </button>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-xs font-medium text-blue-700">
          <Eye className="w-3.5 h-3.5" />
          Admin Read-Only Review Mode
        </span>
      </div>

      {/* Section A: Course Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-blue-600 bg-blue-50 px-2.5 py-0.5 rounded">
                {course.subject}
              </span>
              {course.code && (
                <span className="text-xs font-mono text-slate-500">{course.code}</span>
              )}
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${statusBadgeClass(
                  course.status
                )}`}
              >
                {course.status}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">{course.title}</h1>
            {course.description && (
              <p className="text-sm text-slate-600 leading-relaxed">{course.description}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-5 pt-2 border-t border-slate-100 text-xs sm:text-sm text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <User className="w-4 h-4 text-slate-400" />
            <strong className="font-medium text-slate-800">{course.trainer}</strong>
          </span>
          {course.duration && (
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-slate-400" />
              {course.duration}
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-slate-400" />
            {course.modules.length} {course.modules.length === 1 ? 'Module' : 'Modules'} •{' '}
            {flatLessons.length} {flatLessons.length === 1 ? 'Lesson' : 'Lessons'}
          </span>
          {course.level && (
            <span className="inline-flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-slate-400" />
              {course.level}
            </span>
          )}
        </div>
      </div>

      {/* Empty State if no modules or lessons */}
      {course.modules.length === 0 || flatLessons.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-2">
          <BookOpen className="w-8 h-8 text-slate-300 mx-auto" />
          <h3 className="text-base font-semibold text-slate-800">
            No modules or lessons available yet
          </h3>
          <p className="text-sm text-slate-500">
            This course does not currently have any modules or lessons published in the database.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Section B: Module Sidebar */}
          <aside className="lg:col-span-4 bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3.5 border-b border-slate-200 bg-slate-50/70">
              <h2 className="text-sm font-semibold text-slate-900">Course Curriculum</h2>
            </div>
            <div className="divide-y divide-slate-100 max-h-[640px] overflow-y-auto">
              {course.modules.map((mod, mIdx) => {
                const isExpanded = !!expandedModules[mod.id];
                return (
                  <div key={mod.id}>
                    <button
                      type="button"
                      onClick={() => toggleModule(mod.id)}
                      className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50 transition-colors"
                    >
                      <div className="min-w-0 pr-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          Module {mIdx + 1}
                        </p>
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {mod.title}
                        </p>
                      </div>
                      {isExpanded ? (
                        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                    </button>
                    {isExpanded && (
                      <div className="bg-slate-50/50 divide-y divide-slate-100">
                        {mod.lessons.map((lesson) => {
                          const isSelected = lesson.id === selectedLessonId;
                          const isVideo = lesson.type?.toLowerCase() === 'video';
                          return (
                            <button
                              key={lesson.id}
                              type="button"
                              onClick={() => handleSelectLesson(lesson.id, mod.id)}
                              className={`w-full px-4 py-2.5 pl-6 flex items-center justify-between gap-2 text-left text-sm transition-colors ${
                                isSelected
                                  ? 'bg-blue-50 text-blue-700 font-medium border-l-2 border-blue-600'
                                  : 'text-slate-700 hover:bg-slate-100/70'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                {isVideo ? (
                                  <Play className="w-3.5 h-3.5 shrink-0" />
                                ) : (
                                  <FileText className="w-3.5 h-3.5 shrink-0" />
                                )}
                                <span className="truncate">{lesson.title}</span>
                              </div>
                              {lesson.durationMinutes ? (
                                <span className="text-xs text-slate-400 shrink-0">
                                  {lesson.durationMinutes}m
                                </span>
                              ) : null}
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

          {/* Section C & D: Main Learning Content + Lesson Navigation */}
          <div className="lg:col-span-8 space-y-5">
            {currentLesson && (
              <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-5">
                <div className="space-y-1">
                  <p className="text-xs font-medium text-blue-600">
                    {currentLesson.moduleTitle}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                      {currentLesson.title}
                    </h2>
                    <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 capitalize">
                      {currentLesson.type || 'Lesson'}
                      {currentLesson.durationMinutes
                        ? ` • ${currentLesson.durationMinutes} min`
                        : ''}
                    </span>
                  </div>
                </div>

                {/* Video or Content URL */}
                {currentLesson.type?.toLowerCase() === 'video' && (
                  <div className="rounded-xl overflow-hidden bg-slate-900 border border-slate-200 aspect-video flex items-center justify-center">
                    {currentLesson.contentUrl ? (
                      <video
                        key={currentLesson.id}
                        src={currentLesson.contentUrl}
                        controls
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <div className="text-center text-slate-400 p-6 space-y-2">
                        <Video className="w-8 h-8 mx-auto opacity-60" />
                        <p className="text-sm">No video URL attached to this lesson.</p>
                      </div>
                    )}
                  </div>
                )}

                {currentLesson.type?.toLowerCase() !== 'video' && currentLesson.contentUrl && (
                  <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 text-sm text-slate-700 min-w-0">
                      <ExternalLink className="w-4 h-4 text-blue-600 shrink-0" />
                      <span className="truncate">{currentLesson.contentUrl}</span>
                    </div>
                    <a
                      href={currentLesson.contentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium text-blue-600 hover:bg-blue-50 shrink-0"
                    >
                      Open Resource
                    </a>
                  </div>
                )}

                {/* Lesson Description / Text Content */}
                {currentLesson.description ? (
                  <div className="prose prose-sm max-w-none text-slate-700 whitespace-pre-line leading-relaxed">
                    {currentLesson.description}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500 italic">
                    No written description provided for this lesson.
                  </p>
                )}

                {/* Learning Materials */}
                {moduleMaterials.length > 0 && (
                  <div className="pt-4 border-t border-slate-100 space-y-3">
                    <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                      <FolderGit2 className="w-4 h-4 text-slate-500" />
                      Learning Materials
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {moduleMaterials.map((mat) => (
                        <div
                          key={mat.id}
                          className="p-3 rounded-lg border border-slate-200 bg-slate-50/60 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {getMaterialIcon(mat.fileFormat)}
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-slate-800 truncate">
                                {mat.title || mat.fileName}
                              </p>
                              <p className="text-xs text-slate-500">
                                {[mat.fileFormat, mat.fileSize].filter(Boolean).join(' • ') ||
                                  'Resource'}
                              </p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Section D: Previous / Next Lesson Navigation */}
                <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={!prevLesson}
                    onClick={() =>
                      prevLesson && handleSelectLesson(prevLesson.id, prevLesson.moduleId)
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    Previous Lesson
                  </button>
                  <button
                    type="button"
                    disabled={!nextLesson}
                    onClick={() =>
                      nextLesson && handleSelectLesson(nextLesson.id, nextLesson.moduleId)
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Next Lesson
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
