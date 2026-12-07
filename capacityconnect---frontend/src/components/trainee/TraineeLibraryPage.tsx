import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  FolderGit2,
  FileText,
  Download,
  BookOpen,
  Search,
  ChevronDown,
  ChevronUp,
  Eye,
  X,
  AlertCircle,
} from 'lucide-react';
import { useTraineeData } from '../../context/TraineeDataContext';
import { traineeApi } from '../../services/traineeApi';
import { getAccessToken } from '../../services/authApi';
import { TraineeTab } from '../../types';
import { TableSkeleton } from '../common/Skeleton';
import { CourseFeedbackModal } from './CourseFeedbackModal';

interface TraineeLibraryPageProps {
  onSelectTab: (tab: TraineeTab) => void;
  showToast: (msg: string) => void;
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';
const PAGE_LIMIT = 12;

export const TraineeLibraryPage: React.FC<TraineeLibraryPageProps> = ({
  onSelectTab,
  showToast,
}) => {
  const { setSelectedCourseId } = useTraineeData();

  const [items, setItems] = useState<any[]>([]);
  const [courseOptions, setCourseOptions] = useState<{ id: string; title: string; code: string }[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'COURSE_BOOK' | 'TRAINER_LIBRARY'>('COURSE_BOOK');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedCourseFilter, setSelectedCourseFilter] = useState('All');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('All');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [collapsedCourses, setCollapsedCourses] = useState<Record<string, boolean>>({});
  const [previewItem, setPreviewItem] = useState<any | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [libraryFeedbackTarget, setLibraryFeedbackTarget] = useState<{
    courseId: string;
    courseTitle: string;
    trainerName?: string;
  } | null>(null);
  const requestSeqRef = useRef(0);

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
    const seq = ++requestSeqRef.current;
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await traineeApi.getLibraryPaginated({
        page,
        limit: PAGE_LIMIT,
        search: debouncedSearch || undefined,
        collection: activeTab,
        courseId: selectedCourseFilter !== 'All' ? selectedCourseFilter : undefined,
        category: selectedCategoryFilter !== 'All' ? selectedCategoryFilter : undefined,
      });
      if (seq !== requestSeqRef.current) return;
      setItems(Array.isArray(data?.items) ? data.items : []);
      if (Array.isArray(data?.courses)) {
        setCourseOptions(data.courses);
      }
      setTotalPages(Math.max(1, data?.totalPages || 1));
      setTotalCount(data?.total || 0);
    } catch (err: any) {
      if (seq !== requestSeqRef.current) return;
      setLoadError(err?.message || 'Failed to load library materials.');
    } finally {
      if (seq === requestSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, [page, debouncedSearch, activeTab, selectedCourseFilter, selectedCategoryFilter]);

  useEffect(() => {
    loadLibrary();
  }, [loadLibrary]);

  useEffect(() => {
    return () => {
      if (previewBlobUrl) URL.revokeObjectURL(previewBlobUrl);
    };
  }, [previewBlobUrl]);

  const closePreview = () => {
    if (previewBlobUrl) {
      URL.revokeObjectURL(previewBlobUrl);
      setPreviewBlobUrl(null);
    }
    setPreviewUrl(null);
    setPreviewItem(null);
  };

  const toggleCourseCollapse = (courseId: string) => {
    setCollapsedCourses((prev) => ({ ...prev, [courseId]: !prev[courseId] }));
  };

  const handleDownload = async (item: any) => {
    try {
      const token = getAccessToken();
      const res = await fetch(`${API_BASE_URL}/trainee/library/${encodeURIComponent(item.id)}/download`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Unable to download this material.');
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
      if (item.courseId) {
        try {
          const fbStatus = await traineeApi.getLibraryFeedbackStatus(item.courseId);
          if (fbStatus?.shouldPromptFeedback && fbStatus.courseId) {
            setLibraryFeedbackTarget({
              courseId: fbStatus.courseId,
              courseTitle: fbStatus.courseTitle || item.courseTitle || 'Active Course',
              trainerName: fbStatus.trainerName,
            });
          }
        } catch {
          // Non-blocking feedback prompt check
        }
      }
    } catch (err: any) {
      showToast(err?.message || 'Unable to download this material.');
    }
  };

  const handlePreview = async (item: any) => {
    if (previewBlobUrl) {
      URL.revokeObjectURL(previewBlobUrl);
      setPreviewBlobUrl(null);
    }
    setPreviewItem(item);
    setPreviewUrl(null);
    try {
      const token = getAccessToken();
      const res = await fetch(`${API_BASE_URL}/trainee/library/${encodeURIComponent(item.id)}/preview`, {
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
          const objUrl = URL.createObjectURL(blob);
          setPreviewBlobUrl(objUrl);
          setPreviewUrl(objUrl);
        }
      }
      await traineeApi.recordLibraryView(item.id);
    } catch {
      // Non-blocking
    }
  };

  // Group current page items by course for display (all filtering/slicing done in DB)
  const groupedCourses = items.reduce<
    Array<{ courseId: string; courseTitle: string; courseCode: string; materials: any[] }>
  >((acc, item) => {
    const cid = item.courseId || 'general';
    let group = acc.find((g) => g.courseId === cid);
    if (!group) {
      group = {
        courseId: cid,
        courseTitle: item.courseTitle || 'Not provided',
        courseCode: item.courseCode || '',
        materials: [],
      };
      acc.push(group);
    }
    group.materials.push(item);
    return acc;
  }, []);

  if (isLoading && items.length === 0 && !loadError) {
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
        <span className="text-xs font-semibold text-[#5b6478]">
          {totalCount} matching {totalCount === 1 ? 'resource' : 'resources'}
        </span>
      </div>

      {/* Collection Tabs */}
      <div className="bg-white p-1.5 rounded-2xl border border-[#e6e9f2] shadow-2xs inline-flex gap-1.5">
        <button
          type="button"
          onClick={() => {
            setActiveTab('COURSE_BOOK');
            setPage(1);
          }}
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
          onClick={() => {
            setActiveTab('TRAINER_LIBRARY');
            setPage(1);
          }}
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

      {/* Search & Database Filters */}
      <div className="bg-white p-4 rounded-2xl border border-[#e6e9f2] shadow-2xs flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by title, chapter, filename, or course..."
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm"
          />
        </div>

        <select
          value={selectedCourseFilter}
          onChange={(e) => {
            setSelectedCourseFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 cursor-pointer"
        >
          <option value="All">All Enrolled Courses</option>
          {courseOptions.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>

        <select
          value={selectedCategoryFilter}
          onChange={(e) => {
            setSelectedCategoryFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 cursor-pointer"
        >
          <option value="All">All Categories</option>
          <option value="Documents">Documents</option>
          <option value="Slides">Slides</option>
          <option value="Worksheets">Worksheets</option>
          <option value="Charts">Charts</option>
          <option value="Data">Data</option>
          <option value="Notes">Notes</option>
        </select>
      </div>

      {loadError && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-between gap-3 text-xs text-red-800">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadLibrary()}
            className="px-3 py-1.5 rounded-lg bg-white border border-red-200 font-semibold hover:bg-red-100 cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Course Sections */}
      <div className="space-y-4">
        {!loadError && groupedCourses.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#e6e9f2] p-10 text-center space-y-2">
            <p className="text-sm font-bold text-[#1c2333]">No library materials found</p>
            <p className="text-xs text-[#5b6478]">
              {debouncedSearch || selectedCourseFilter !== 'All' || selectedCategoryFilter !== 'All'
                ? 'Try adjusting your search keywords, course filter, or category filter.'
                : `Enroll in a course from the Course Catalog to access its ${activeTab === 'COURSE_BOOK' ? 'Course Book' : 'Trainer Library'} materials.`}
            </p>
          </div>
        ) : (
          groupedCourses.map((c) => {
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
                    <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-blue-100 text-blue-700">
                      <BookOpen className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-[#1c2333]">{c.courseTitle}</h3>
                      <p className="text-[11px] text-[#5b6478]">
                        {c.materials.length} {c.materials.length === 1 ? 'material' : 'materials'} on this page
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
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
                    {isCollapsed ? (
                      <ChevronDown className="w-4 h-4 text-slate-400" />
                    ) : (
                      <ChevronUp className="w-4 h-4 text-slate-400" />
                    )}
                  </div>
                </div>

                {!isCollapsed && (
                  <div className="p-4 sm:p-5 divide-y divide-slate-100">
                    {c.materials.map((item: any) => (
                      <div
                        key={item.id}
                        className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-start gap-3">
                          <FileText className="w-4 h-4 text-[#1f5eff] mt-0.5 shrink-0" />
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-[#1c2333]">{item.title}</span>
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[10px]">
                                {item.format} · {item.size}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-semibold text-[10px]">
                                {item.category}
                              </span>
                            </div>
                            {(item.moduleTitle || item.chapterTitle || item.topicTitle) && (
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
                            onClick={() => void handlePreview(item)}
                            className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Preview</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDownload(item)}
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
            );
          })
        )}
      </div>

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between bg-white px-4 py-3 rounded-2xl border border-[#e6e9f2] text-xs">
          <span className="text-[#5b6478]">
            Page <strong className="text-[#1c2333]">{page}</strong> of{' '}
            <strong className="text-[#1c2333]">{totalPages}</strong> · {totalCount} total resources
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
                onClick={closePreview}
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
                    onClick={() => void handleDownload(previewItem)}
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

      {libraryFeedbackTarget && (
        <CourseFeedbackModal
          isOpen={Boolean(libraryFeedbackTarget)}
          courseId={libraryFeedbackTarget.courseId}
          courseTitle={libraryFeedbackTarget.courseTitle}
          trainerName={libraryFeedbackTarget.trainerName}
          feedbackSource="TRAINER_LIBRARY"
          subtitle="You have downloaded 70%+ of eligible Trainer Library materials for this course. Please share your feedback."
          onClose={() => setLibraryFeedbackTarget(null)}
          showToast={showToast}
        />
      )}
    </div>
  );
};
