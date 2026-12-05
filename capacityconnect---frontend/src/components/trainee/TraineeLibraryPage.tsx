import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FolderGit2,
  FileText,
  Download,
  Lock,
  Unlock,
  BookOpen,
  ArrowRight,
  Search,
  ChevronDown,
  ChevronUp,
  Eye,
  X,
} from 'lucide-react';
import { useTraineeData } from '../../context/TraineeDataContext';
import { traineeApi } from '../../services/traineeApi';
import { getAccessToken } from '../../services/authApi';
import { TraineeTab } from '../../types';
import { TableSkeleton } from '../common/Skeleton';

interface TraineeLibraryPageProps {
  onSelectTab: (tab: TraineeTab) => void;
  showToast: (msg: string) => void;
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';
const ASSET_BASE_URL = API_BASE_URL.replace(/\/api\/v1\/?$/, '');

export const TraineeLibraryPage: React.FC<TraineeLibraryPageProps> = ({
  onSelectTab,
  showToast,
}) => {
  const { t } = useTranslation(['library', 'common']);
  const { setSelectedCourseId, enrollCourse } = useTraineeData();

  const [coursesLib, setCoursesLib] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'COURSE_BOOK' | 'TRAINER_LIBRARY'>('COURSE_BOOK');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCourses, setTotalCourses] = useState(0);
  const [selectedCourseFilter, setSelectedCourseFilter] = useState('All');
  const [collapsedCourses, setCollapsedCourses] = useState<Record<string, boolean>>({});
  const [previewItem, setPreviewItem] = useState<any | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    const tmr = window.setTimeout(() => {
      setPage(1);
      setDebouncedSearch(searchQuery.trim());
    }, 300);
    return () => window.clearTimeout(tmr);
  }, [searchQuery]);

  const loadLibrary = useCallback(async () => {
    if (!getAccessToken()) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const data = await traineeApi.getLibraryPaginated({
        page,
        limit: 10,
        search: debouncedSearch || undefined,
      });
      setCoursesLib(Array.isArray(data?.items) ? data.items : []);
      setTotalPages(Math.max(1, data?.totalPages || 1));
      setTotalCourses(data?.total || 0);
    } catch (err: any) {
      showToast(err?.message || 'Failed to load library.');
    } finally {
      setIsLoading(false);
    }
  }, [page, debouncedSearch, showToast]);

  useEffect(() => {
    loadLibrary();
  }, [loadLibrary]);

  const toggleCourseCollapse = (courseId: string) => {
    setCollapsedCourses((prev) => ({ ...prev, [courseId]: !prev[courseId] }));
  };

  const handleEnrollAndUnlock = async (courseId: string, courseTitle: string) => {
    await enrollCourse(courseId);
    setSelectedCourseId(courseId);
    showToast(`Enrolled in "${courseTitle}". Course Book & Trainer Library unlocked!`);
    await loadLibrary();
  };

  const handleDownload = async (item: any) => {
    try {
      const token = getAccessToken();
      const res = await fetch(`${API_BASE_URL}/trainee/library/${item.id}/download`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Download failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = item.fileName || `${item.title}.${(item.format || 'pdf').toLowerCase()}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      await loadLibrary();
    } catch {
      showToast('Unable to download this material.');
    }
  };

  const handlePreview = async (item: any) => {
    setPreviewItem(item);
    setPreviewUrl(null);
    try {
      const token = getAccessToken();
      const res = await fetch(`${API_BASE_URL}/trainee/library/${item.id}/preview`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
      });
      if (res.ok) {
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const json = await res.json();
          if (json?.data?.url) setPreviewUrl(json.data.url);
        } else {
          const blob = await res.blob();
          setPreviewUrl(URL.createObjectURL(blob));
        }
      }
      await traineeApi.recordLibraryView(item.id);
    } catch {
      // Non-blocking
    }
  };

  const enrolledCoursesLib = coursesLib.filter((c) => c.enrolled);

  const visibleCourses = enrolledCoursesLib.filter((c) => {
    if (selectedCourseFilter !== 'All' && c.courseId !== selectedCourseFilter) return false;
    return true;
  });

  if (isLoading) {
    return (
      <div className="space-y-6 max-w-7xl mx-auto">
        <div className="h-8 w-52 bg-slate-200/80 rounded-xl animate-pulse" />
        <TableSkeleton rows={5} cols={4} />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#1c2333] tracking-tight">
            Learning Library
          </h1>
          <p className="text-xs sm:text-sm text-[#5b6478] mt-1">
            Access official Course Book textbooks and supplementary Trainer Library study materials for your enrolled courses.
          </p>
        </div>
      </div>

      {/* Collection Tabs */}
      <div className="bg-white p-1.5 rounded-2xl border border-[#e6e9f2] shadow-2xs inline-flex gap-1.5">
        <button
          type="button"
          onClick={() => setActiveTab('COURSE_BOOK')}
          className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 transition-all cursor-pointer ${
            activeTab === 'COURSE_BOOK'
              ? 'bg-[#1f5eff] text-white shadow-xs'
              : 'text-[#5b6478] hover:bg-slate-100'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>Course Book (Official Textbook)</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('TRAINER_LIBRARY')}
          className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 transition-all cursor-pointer ${
            activeTab === 'TRAINER_LIBRARY'
              ? 'bg-[#1c2333] text-white shadow-xs'
              : 'text-[#5b6478] hover:bg-slate-100'
          }`}
        >
          <FolderGit2 className="w-4 h-4" />
          <span>Trainer Library (Additional Study Materials)</span>
        </button>
      </div>

      {/* Search & Course Filter */}
      <div className="bg-white p-4 rounded-2xl border border-[#e6e9f2] shadow-2xs flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by title, chapter, or filename..."
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm"
          />
        </div>

        <select
          value={selectedCourseFilter}
          onChange={(e) => setSelectedCourseFilter(e.target.value)}
          className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 cursor-pointer"
        >
          <option value="All">All Courses</option>
          {coursesLib.map((c) => (
            <option key={c.courseId} value={c.courseId}>
              {c.courseTitle}
            </option>
          ))}
        </select>
      </div>

      {/* Course Sections */}
      <div className="space-y-4">
        {visibleCourses.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#e6e9f2] p-10 text-center space-y-2">
            <p className="text-sm font-bold text-[#1c2333]">No library courses found</p>
            <p className="text-xs text-[#5b6478]">
              {debouncedSearch
                ? 'Try adjusting your search keywords or course filter.'
                : 'Enroll in a course from the Course Catalog to access its Course Book and Trainer Library.'}
            </p>
          </div>
        ) : (
          visibleCourses.map((c) => {
          const rawItems =
            activeTab === 'COURSE_BOOK' ? c.courseBookItems || [] : c.trainerLibraryItems || [];
          const filteredItems = rawItems.filter((it: any) => {
            if (!searchQuery.trim()) return true;
            const q = searchQuery.toLowerCase();
            return (
              it.title.toLowerCase().includes(q) ||
              (it.fileName || '').toLowerCase().includes(q) ||
              (it.chapterTitle || '').toLowerCase().includes(q)
            );
          });
          const isCollapsed = Boolean(collapsedCourses[c.courseId]);

          return (
            <div
              key={c.courseId}
              className="bg-white rounded-2xl border border-[#e6e9f2] shadow-2xs overflow-hidden"
            >
              <div
                onClick={() => toggleCourseCollapse(c.courseId)}
                className="p-4 sm:p-5 bg-slate-50/70 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                      c.accessible ? 'bg-blue-100 text-blue-700' : 'bg-slate-200 text-slate-500'
                    }`}
                  >
                    {c.accessible ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#1c2333]">{c.courseTitle}</h3>
                    <p className="text-[11px] text-[#5b6478]">
                      {activeTab === 'COURSE_BOOK'
                        ? `${c.courseBookCount} official textbook files`
                        : `${c.trainerLibraryCount} additional study materials`}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {!c.accessible ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleEnrollAndUnlock(c.courseId, c.courseTitle);
                      }}
                      className="px-3 py-1.5 bg-[#1f5eff] text-white rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <span>Enroll to Unlock</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedCourseId(c.courseId);
                        onSelectTab('course-player');
                      }}
                      className="px-3 py-1.5 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
                    >
                      Open Course
                    </button>
                  )}
                  {isCollapsed ? (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  ) : (
                    <ChevronUp className="w-4 h-4 text-slate-400" />
                  )}
                </div>
              </div>

              {!isCollapsed && (
                <div className="p-4 sm:p-5">
                  {!c.accessible ? (
                    <div className="py-6 text-center text-xs text-slate-500">
                      Enroll in this course to access its{' '}
                      {activeTab === 'COURSE_BOOK' ? 'Course Book' : 'Trainer Library'} materials.
                    </div>
                  ) : filteredItems.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-400">
                      No {activeTab === 'COURSE_BOOK' ? 'Course Book' : 'Trainer Library'} materials available yet.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {filteredItems.map((item: any) => (
                        <div
                          key={item.id}
                          className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                        >
                          <div className="flex items-start gap-3">
                            <FileText className="w-4 h-4 text-[#1f5eff] mt-0.5 shrink-0" />
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-[#1c2333]">{item.title}</span>
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[10px]">
                                  {item.format} · {item.size}
                                </span>
                                {activeTab === 'TRAINER_LIBRARY' && (
                                  <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-semibold text-[10px]">
                                    Additional Study Material · {item.category}
                                  </span>
                                )}
                              </div>
                              {(item.moduleTitle || item.chapterTitle) && (
                                <p className="text-[11px] text-[#1f5eff] mt-0.5">
                                  {[item.moduleTitle, item.chapterTitle, item.topicTitle]
                                    .filter(Boolean)
                                    .join(' › ')}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handlePreview(item)}
                              className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Preview</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownload(item)}
                              className="px-2.5 py-1.5 bg-[#1f5eff] hover:bg-blue-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Download</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })
        )}
      </div>

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between bg-white px-4 py-3 rounded-2xl border border-[#e6e9f2] text-xs">
          <span className="text-[#5b6478]">
            Page <strong className="text-[#1c2333]">{page}</strong> of{' '}
            <strong className="text-[#1c2333]">{totalPages}</strong> · {totalCourses} courses
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 disabled:opacity-40 font-semibold text-slate-700 cursor-pointer"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 disabled:opacity-40 font-semibold text-slate-700 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {previewItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/75 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">{previewItem.title}</h3>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 bg-slate-100 p-4 flex items-center justify-center min-h-[400px]">
              {['PDF'].includes((previewItem.format || '').toUpperCase()) && previewUrl ? (
                <iframe
                  src={previewUrl}
                  title={previewItem.title}
                  className="w-full h-[65vh] rounded-xl bg-white"
                />
              ) : (
                <div className="text-center space-y-3 p-8 bg-white rounded-2xl">
                  <p className="text-xs font-semibold text-slate-700">
                    Click Download to open this {previewItem.format} file.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleDownload(previewItem)}
                    className="px-4 py-2 bg-[#1f5eff] text-white rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    Download
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
