import React, { useEffect, useState } from 'react';
import { useTraineeData } from '../../context/TraineeDataContext';
import { TraineeTab } from '../../types';
import { HeroVideoDialog } from '../magicui/hero-video-dialog';
import {
  ArrowLeft,
  Star,
  Clock,
  Layers,
  BookOpen,
  Video,
  FileText,
  CheckCircle2,
  Bookmark,
  Award,
  ShieldCheck,
  Check,
  Share2,
  ChevronRight,
  Sparkles,
  Loader2,
} from 'lucide-react';
import { useRowActionLoading } from '../../hooks/useRowActionLoading';
import { traineeApi, TraineeCourseDetails } from '../../services/traineeApi';

interface TraineeCourseDetailPageProps {
  onSelectTab: (tab: TraineeTab) => void;
  onStartAssessment?: (assessmentId: string) => void;
  showToast: (msg: string) => void;
}

export const TraineeCourseDetailPage: React.FC<TraineeCourseDetailPageProps> = ({
  onSelectTab,
  onStartAssessment,
  showToast,
}) => {
  const { courses, selectedCourseId, enrollCourse, setSelectedResultAssessmentId, isCourseSaved, toggleSaveCourse } = useTraineeData();
  const { isRowProcessing, executeRowAction } = useRowActionLoading();
  const [activeTab, setActiveTab] = useState<'overview' | 'curriculum' | 'instructor' | 'reviews' | 'faq'>('overview');
  const course = courses.find((c) => c.id === selectedCourseId);
  const isSaved = course?.id ? isCourseSaved(course.id) : false;
  const [courseDetails, setCourseDetails] = useState<TraineeCourseDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    let active = true;
    setCourseDetails(null);
    setDetailsError(null);
    if (!course) {
      setDetailsLoading(false);
      return () => { active = false; };
    }
    const targetCourseId = course.id;
    setDetailsLoading(true);
    traineeApi
      .getCourseDetails(targetCourseId)
      .then((data) => {
        if (!active || data.id !== targetCourseId) return;
        setCourseDetails(data);
        setDetailsError(null);
      })
      .catch((err: any) => {
        if (!active) return;
        setCourseDetails(null);
        setDetailsError(err?.message || 'Unable to load course details from the server.');
      })
      .finally(() => {
        if (active) setDetailsLoading(false);
      });
    return () => { active = false; };
  }, [course?.id, course?.enrolled, reloadNonce]);

  if (!course) {
    return <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">Select a course from the catalog to view its details.</div>;
  }

  const handleEnrollNow = async () => {
    if (course.enrolled) {
      onSelectTab('course-player');
      showToast(`Resuming "${course.title}"`);
      return;
    }

    try {
      await executeRowAction(course.id, 'enroll', async () => {
        await enrollCourse(course.id);
      });
      showToast(`Successfully enrolled in "${course.title}"! Course added to your portal.`);
    } catch {
      showToast(`Failed to enroll in "${course.title}".`);
    }
  };

  const handleToggleSave = async () => {
    if (!course?.id) return;
    try {
      const nextSaved = await toggleSaveCourse(course.id);
      showToast(nextSaved ? 'Course saved to your bookmarks.' : 'Removed from saved courses.');
    } catch (err: any) {
      showToast(err?.message || 'Could not update bookmark.');
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16">
      {/* 1. Breadcrumbs Row Matching image_ee9f16cc.png */}
      <div className="flex items-center gap-3 text-xs sm:text-sm">
        <button
          type="button"
          onClick={() => onSelectTab('course-catalog')}
          className="p-1.5 rounded-xl bg-white border border-[#e6e9f2] text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer shadow-2xs flex items-center justify-center shrink-0"
          title="Back to course catalog"
          aria-label="Back to course catalog"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 text-slate-500 font-medium truncate">
          <button
            type="button"
            onClick={() => onSelectTab('course-catalog')}
            className="hover:text-[#1f5eff] transition-colors cursor-pointer"
          >
            Course catalog
          </button>
          <span className="text-slate-400">›</span>
          <span className="text-slate-900 font-semibold truncate">{course.title}</span>
        </div>
      </div>

      {/* 2. Main 2-Column Split */}
      {detailsError && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-between gap-3 text-xs sm:text-sm text-red-800">
          <span>{detailsError}</span>
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="px-3.5 py-1.5 rounded-xl bg-white border border-red-200 font-semibold text-red-800 hover:bg-red-100 cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* ======================================================== */}
        {/* LEFT COLUMN: Video Preview & Tabs Content (7 Cols) */}
        {/* ======================================================== */}
        <div className="lg:col-span-7 space-y-6">
          {/* Hero Video Dialog Preview (Course Video Player Dialoger) */}
          <div className="bg-white rounded-2xl border border-[#e6e9f2] p-3 shadow-2xs">
            {course.imageUrl
              ? <img src={course.imageUrl} alt={course.title} className="w-full rounded-xl object-cover aspect-video" />
              : <div className="aspect-video rounded-xl bg-slate-100 flex items-center justify-center text-sm text-slate-500">No course thumbnail provided.</div>}
          </div>

          {/* Tab Navigation matching image_ee9f16cc.png */}
          <div className="bg-white rounded-2xl border border-[#e6e9f2] p-5 sm:p-6 shadow-2xs space-y-6">
            <div className="flex items-center gap-4 sm:gap-6 border-b border-slate-100 pb-3 overflow-x-auto no-scrollbar text-xs sm:text-sm font-semibold">
              <button
                type="button"
                onClick={() => setActiveTab('overview')}
                className={`pb-3 -mb-3 transition-colors cursor-pointer relative ${
                  activeTab === 'overview'
                    ? 'text-[#1f5eff] border-b-2 border-[#1f5eff] font-bold'
                    : 'text-[#5b6478] hover:text-slate-900'
                }`}
              >
                Overview
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('curriculum')}
                className={`pb-3 -mb-3 transition-colors cursor-pointer relative ${
                  activeTab === 'curriculum'
                    ? 'text-[#1f5eff] border-b-2 border-[#1f5eff] font-bold'
                    : 'text-[#5b6478] hover:text-slate-900'
                }`}
              >
                Curriculum
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('instructor')}
                className={`pb-3 -mb-3 transition-colors cursor-pointer relative ${
                  activeTab === 'instructor'
                    ? 'text-[#1f5eff] border-b-2 border-[#1f5eff] font-bold'
                    : 'text-[#5b6478] hover:text-slate-900'
                }`}
              >
                Instructor
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('reviews')}
                className={`pb-3 -mb-3 transition-colors cursor-pointer relative ${
                  activeTab === 'reviews'
                    ? 'text-[#1f5eff] border-b-2 border-[#1f5eff] font-bold'
                    : 'text-[#5b6478] hover:text-slate-900'
                }`}
              >
                Reviews ({course.reviewsCount || 0})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('faq')}
                className={`pb-3 -mb-3 transition-colors cursor-pointer relative ${
                  activeTab === 'faq'
                    ? 'text-[#1f5eff] border-b-2 border-[#1f5eff] font-bold'
                    : 'text-[#5b6478] hover:text-slate-900'
                }`}
              >
                FAQ
              </button>
            </div>

            {/* TAB CONTENT: Overview */}
            {activeTab === 'overview' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-base font-bold text-[#1c2333] mb-2.5">
                    About this course
                  </h3>
                  <p className="text-xs sm:text-sm text-[#5b6478] leading-relaxed">{course.description || 'The trainer has not provided a course description.'}</p>
                </div>

                <div className="pt-2 border-t border-slate-100">
                  <h3 className="text-base font-bold text-[#1c2333] mb-3">
                    What you will learn
                  </h3>
                  <div className="space-y-2.5">
                    {(courseDetails?.modules || []).map((module) => (
                      <div key={module.id} className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700">
                        <span className="flex size-5 rounded-full bg-emerald-50 text-emerald-600 items-center justify-center shrink-0 mt-0.5">
                          <Check className="size-3.5 stroke-[2.5]" />
                        </span>
                        <span>{module.title}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Published Course Assessments */}
                {course.assessments && course.assessments.length > 0 && (
                  <div className="pt-4 border-t border-slate-100 space-y-3">
                    <h3 className="text-base font-bold text-[#1c2333]">Course Assessments & Evaluations</h3>
                    <div className="space-y-2.5">
                      {course.assessments.map((asmt: any) => (
                        <div
                          key={asmt.id}
                          className="p-3.5 rounded-xl border border-slate-200/80 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-slate-900">{asmt.title}</span>
                              <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[10px] font-semibold">
                                {asmt.type}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500">
                              {asmt.questionsCount} Qs · {asmt.timeLimitMinutes} mins · Pass {asmt.passMarks}/{asmt.totalMarks} marks
                              {asmt.deadline ? ` · Due ${new Date(asmt.deadline).toLocaleDateString('en-IN')}` : ''}
                            </p>
                            {asmt.instructions && (
                              <p className="text-[11px] text-slate-600">{asmt.instructions}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {asmt.attemptsUsed > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedResultAssessmentId(asmt.id);
                                  onSelectTab('assessment-result');
                                }}
                                className="px-2.5 py-1 text-xs font-semibold text-[#1f5eff] hover:underline cursor-pointer"
                              >
                                Result ({Math.round(asmt.latestScore ?? 0)}%)
                              </button>
                            )}
                            {course.enrolled && asmt.status === 'LIVE' && asmt.attemptsUsed < asmt.maxAttempts ? (
                              <button
                                type="button"
                                onClick={() =>
                                  onStartAssessment ? onStartAssessment(asmt.id) : onSelectTab('assessments')
                                }
                                className="px-3 py-1.5 rounded-lg bg-[#1f5eff] hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                              >
                                {asmt.attemptsUsed > 0 ? 'Retake' : 'Start'}
                              </button>
                            ) : !course.enrolled ? (
                              <span className="text-[11px] text-slate-400 font-medium">Enroll to attempt</span>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB CONTENT: Curriculum */}
            {activeTab === 'curriculum' && (
              <div className="space-y-3">
                <h3 className="text-base font-bold text-[#1c2333] mb-2">Curriculum Breakdown</h3>
                {detailsLoading ? (
                  <p className="text-sm text-slate-500 flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Loading curriculum...
                  </p>
                ) : detailsError ? (
                  <p className="text-sm text-red-600">{detailsError}</p>
                ) : courseDetails?.enrolled ? courseDetails.modules.map((mod) => (
                  <div key={mod.id} className="p-3.5 rounded-xl border border-slate-200/80 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className="px-2 py-1 rounded-md text-xs font-bold bg-blue-50 text-[#1f5eff]">
                        {`M${mod.sequenceNumber}`}
                      </span>
                      <div>
                        <h4 className="text-xs sm:text-sm font-bold text-slate-800">{mod.title}</h4>
                        <p className="text-[11px] text-slate-500 mt-0.5">{mod.lessons.length} lessons</p>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
                      Included
                    </span>
                  </div>
                )) : <p className="text-sm text-slate-500">Enroll in this course to view its published modules and lessons.</p>}
              </div>
            )}

            {/* TAB CONTENT: Instructor */}
            {activeTab === 'instructor' && (
              <div className="space-y-4">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-full bg-blue-600 text-white font-bold text-lg flex items-center justify-center shadow-md">
                    {(course.trainer && course.trainer !== 'Not provided'
                      ? course.trainer
                          .split(/\s+/)
                          .filter(Boolean)
                          .slice(0, 2)
                          .map((p) => p[0].toUpperCase())
                          .join('')
                      : '—')}
                  </div>
                  <div>
                    <h4 className="text-base font-bold text-slate-900">{course.trainer || 'Not provided'}</h4>
                    <p className="text-xs text-blue-600 font-semibold">Course trainer</p>
                    <p className="text-[11px] text-slate-400">{course.institution || 'Not provided'}</p>
                  </div>
                </div>
              </div>
            )}

            {/* TAB CONTENT: Reviews */}
            {activeTab === 'reviews' && (
              <div className="space-y-3">
                {(courseDetails?.reviews || []).map((review) => (
                  <div key={review.id} className="p-3 border border-slate-100 rounded-xl">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-bold text-slate-800">{review.name}</span>
                      <span className="text-amber-600 font-semibold">{review.rating}/5</span>
                    </div>
                    <p className="text-xs text-slate-600">{review.comment || 'No written comment.'}</p>
                  </div>
                ))}
                {(!courseDetails || courseDetails.reviews.length === 0) && <p className="text-sm text-slate-500">No course reviews have been submitted yet.</p>}
              </div>
            )}

            {/* TAB CONTENT: FAQ */}
            {activeTab === 'faq' && (
              <div className="space-y-2.5 text-xs sm:text-sm">
                <div className="p-3 rounded-xl border border-slate-100">
                  <p className="font-bold text-slate-800">How do I access the lessons?</p>
                  <p className="text-slate-600 mt-1">Enroll while the course is available, then open the course player to access published lessons.</p>
                </div>
                <div className="p-3 rounded-xl border border-slate-100">
                  <p className="font-bold text-slate-800">Can I access lessons on mobile?</p>
                  <p className="text-slate-600 mt-1">Published course materials follow the access permissions set for this course.</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ======================================================== */}
        {/* RIGHT COLUMN: Course Enrollment & Includes (5 Cols)     */}
        {/* Strictly matches image_ee9f16cc.png bottom-left           */}
        {/* ======================================================== */}
        <div className="lg:col-span-5 space-y-6">
          {/* Main Card with Title, Rating, Enroll & Save Button */}
          <div className="bg-white rounded-2xl border border-[#e6e9f2] p-6 shadow-2xs space-y-5">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-[#1c2333] leading-snug tracking-tight">
                {course.title}
              </h2>
              <p className="text-xs sm:text-sm text-[#5b6478] mt-2.5 leading-relaxed">
                {course.description || 'The trainer has not provided a course description.'}
              </p>
            </div>

            {/* Meta Row: Rating, Level, Duration */}
            <div className="flex items-center gap-3 text-xs font-medium text-[#5b6478] pt-1">
              <div className="flex items-center gap-1 font-bold text-amber-600">
                <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
                <span>{course.rating ? course.rating.toFixed(1) : '—'}</span>
                <span className="font-normal text-slate-400">
                  ({course.reviewsCount || 0})
                </span>
              </div>
              <span className="text-slate-300">·</span>
              <span className="font-semibold text-slate-700">{course.level || 'Level not set'}</span>
              <span className="text-slate-300">·</span>
              <div className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span>{course.hours || 'Duration not set'}</span>
              </div>
            </div>

            {/* Action Buttons: [Enroll now] + [Save] */}
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                disabled={isRowProcessing(course.id, 'enroll')}
                onClick={handleEnrollNow}
                className={`flex-1 py-3 px-5 rounded-xl font-bold text-sm text-white bg-[#1f5eff] hover:bg-blue-600 active:scale-98 transition-all cursor-pointer text-center shadow-md shadow-blue-500/20 flex items-center justify-center gap-2 ${
                  isRowProcessing(course.id, 'enroll') ? 'opacity-80 cursor-wait' : ''
                }`}
              >
                {isRowProcessing(course.id, 'enroll') ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Enrolling...</span>
                  </>
                ) : course.enrolled ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Resume Course</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Enroll now</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleToggleSave}
                className={`py-3 px-4 rounded-xl font-semibold text-xs transition-colors cursor-pointer flex items-center gap-1.5 border shadow-2xs ${
                  isSaved
                    ? 'bg-blue-50 text-[#1f5eff] border-blue-200'
                    : 'bg-white text-slate-700 hover:bg-slate-50 border-[#e6e9f2]'
                }`}
                title={isSaved ? 'Saved to bookmarks' : 'Save course'}
              >
                <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-[#1f5eff] text-[#1f5eff]' : ''}`} />
                <span>{isSaved ? 'Saved' : 'Save'}</span>
              </button>
            </div>

            {course.enrolled && (
              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-100 text-xs text-emerald-800 flex items-center justify-between">
                <div className="flex items-center gap-2 font-medium">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>You are enrolled in this course</span>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectTab('course-player')}
                  className="font-bold text-[#1f5eff] hover:underline"
                >
                  Open Player →
                </button>
              </div>
            )}
          </div>

          {/* This course includes Card matching image_ee9f16cc.png */}
          <div className="bg-white rounded-2xl border border-[#e6e9f2] p-6 shadow-2xs space-y-4">
            <h3 className="text-sm font-bold text-[#1c2333] tracking-tight">
              This course includes
            </h3>

            <div className="space-y-3.5 text-xs text-slate-700">
              <div className="flex items-center gap-3">
                <Layers className="w-4 h-4 text-slate-500 shrink-0" />
                <span className="font-medium">
                  {courseDetails?.modulesCount ?? course.modulesCount ?? 0} Modules ·{' '}
                  {courseDetails?.lessonsCount ?? course.lessonsCount ?? 0} Lessons
                </span>
              </div>

              <div className="flex items-center gap-3">
                <Video className="w-4 h-4 text-slate-500 shrink-0" />
                <span className="font-medium">
                  Duration: {courseDetails?.duration || course.hours || 'Not provided'}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <FileText className="w-4 h-4 text-slate-500 shrink-0" />
                <span className="font-medium">
                  {courseDetails?.materials?.length
                    ? `${courseDetails.materials.length} reading materials & study files`
                    : 'Course reading materials'}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <ShieldCheck className="w-4 h-4 text-slate-500 shrink-0" />
                <span className="font-medium">Assessments & final quiz</span>
              </div>

              <div className="flex items-center gap-3">
                <Award className="w-4 h-4 text-slate-500 shrink-0" />
                <span className="font-medium">Certificate of completion</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
