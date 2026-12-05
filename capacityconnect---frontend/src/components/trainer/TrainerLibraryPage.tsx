import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  BookOpen,
  FolderGit2,
  Upload,
  Search,
  FileText,
  PlayCircle,
  Presentation,
  Download,
  Trash2,
  Edit3,
  Eye,
  X,
  Plus,
  Loader2,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Layers,
  FileSpreadsheet,
  Image as ImageIcon,
  Music,
  Archive,
} from 'lucide-react';
import { useTrainerData } from '../../context/TrainerDataContext';
import { trainerApi } from '../../services/trainerApi';
import { getAccessToken } from '../../services/authApi';
import { TableSkeleton } from '../common/Skeleton';

interface TrainerLibraryPageProps {
  showToast: (msg: string) => void;
}

type CollectionType = 'COURSE_BOOK' | 'TRAINER_LIBRARY';

const LIBRARY_CATEGORIES = ['All', 'Notes', 'Documents', 'Presentations', 'Videos', 'References'] as const;

const ACCEPTED_FILE_EXTENSIONS =
  '.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.mp4,.mp3,.webm,.png,.jpg,.jpeg,.zip';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';
const ASSET_BASE_URL = API_BASE_URL.replace(/\/api\/v1\/?$/, '');

export const TrainerLibraryPage: React.FC<TrainerLibraryPageProps> = ({ showToast }) => {
  const { courses, isLoading: isContextLoading } = useTrainerData();

  const [activeCollection, setActiveCollection] = useState<CollectionType>('COURSE_BOOK');
  const [items, setItems] = useState<any[]>([]);
  const [analytics, setAnalytics] = useState({
    totalCourses: 0,
    totalCourseBookFiles: 0,
    totalTrainerLibraryResources: 0,
    curriculumCoverage: 0,
    categoryCounts: { Notes: 0, Documents: 0, Presentations: 0, Videos: 0, References: 0 } as Record<string, number>,
    totalViews: 0,
    totalDownloads: 0,
  });
  const [pageSize, setPageSize] = useState(20);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 20, totalPages: 1 });
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Separate filters per tab
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCourseFilter, setSelectedCourseFilter] = useState('All');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [collapsedCourses, setCollapsedCourses] = useState<Record<string, boolean>>({});

  // Upload / Replace Modal State
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [replaceTargetId, setReplaceTargetId] = useState<string | null>(null);
  const [uploadCourseId, setUploadCourseId] = useState('');
  const [uploadModuleId, setUploadModuleId] = useState('');
  const [uploadChapterTitle, setUploadChapterTitle] = useState('');
  const [uploadTopicTitle, setUploadTopicTitle] = useState('');
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadDescription, setUploadDescription] = useState('');
  const [uploadCategory, setUploadCategory] = useState('Documents');
  const [uploadVersion, setUploadVersion] = useState('v1.0');
  const [uploadTags, setUploadTags] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Edit Metadata Modal State
  const [editingItem, setEditingItem] = useState<any | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editCategory, setEditCategory] = useState('Documents');
  const [editVersion, setEditVersion] = useState('v1.0');
  const [editModuleId, setEditModuleId] = useState('');
  const [editChapterTitle, setEditChapterTitle] = useState('');
  const [editTopicTitle, setEditTopicTitle] = useState('');
  const [editTags, setEditTags] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Delete Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Preview Modal
  const [previewItem, setPreviewItem] = useState<any | null>(null);

  const fetchLibrary = useCallback(async (pageOverride?: number, limitOverride?: number) => {
    setIsLoading(true);
    setLibraryError(null);
    const targetLimit = limitOverride ?? pageSize;
    try {
      const data = await trainerApi.getLibrary({
        collection: activeCollection,
        courseId: selectedCourseFilter,
        category: activeCollection === 'TRAINER_LIBRARY' ? selectedCategory : 'All',
        search: searchQuery,
        page: pageOverride ?? pagination.page,
        limit: targetLimit,
      });
      setItems(data.items || []);
      setPagination(data.pagination);
      if (data.analytics) setAnalytics(data.analytics);
    } catch (err: any) {
      const msg = err?.message || 'Failed to load library records.';
      setLibraryError(msg);
      showToast(msg);
    } finally {
      setIsLoading(false);
    }
  }, [activeCollection, selectedCourseFilter, selectedCategory, searchQuery, pagination.page, pageSize, showToast]);

  useEffect(() => {
    fetchLibrary(1, pageSize);
  }, [activeCollection, selectedCourseFilter, selectedCategory, searchQuery, pageSize]);

  useEffect(() => {
    if (!uploadCourseId && courses.length > 0) {
      setUploadCourseId(courses[0].id);
    }
  }, [courses, uploadCourseId]);

  const toggleCourseCollapse = (courseId: string) => {
    setCollapsedCourses((prev) => ({ ...prev, [courseId]: !prev[courseId] }));
  };

  const openUploadModal = (courseId?: string, moduleId?: string, replaceId?: string) => {
    setReplaceTargetId(replaceId || null);
    setUploadCourseId(courseId || courses[0]?.id || '');
    setUploadModuleId(moduleId || '');
    setUploadChapterTitle('');
    setUploadTopicTitle('');
    setUploadTitle('');
    setUploadDescription('');
    setUploadCategory(activeCollection === 'COURSE_BOOK' ? 'Course Book' : 'Documents');
    setUploadVersion('v1.0');
    setUploadTags('');
    setSelectedFile(null);
    setUploadError(null);
    setUploadProgress(0);
    setIsUploadOpen(true);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 500 * 1024 * 1024) {
      setUploadError('File exceeds maximum 500 MB limit.');
      return;
    }

    setSelectedFile(file);
    if (!uploadTitle.trim() && !replaceTargetId) {
      setUploadTitle(file.name.replace(/\.[^/.]+$/, ''));
    }
  };

  const handleSubmitUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isUploading) return;
    if (!selectedFile) {
      setUploadError('Please select a file to upload.');
      return;
    }
    if (!replaceTargetId && !uploadCourseId) {
      setUploadError('Please select a target course.');
      return;
    }

    setIsUploading(true);
    setUploadError(null);
    setUploadProgress(5);

    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      if (!replaceTargetId) {
        formData.append('collection', activeCollection);
        formData.append('courseId', uploadCourseId);
        if (uploadModuleId) formData.append('moduleId', uploadModuleId);
        if (uploadChapterTitle.trim()) formData.append('chapterTitle', uploadChapterTitle.trim());
        if (uploadTopicTitle.trim()) formData.append('topicTitle', uploadTopicTitle.trim());
        formData.append('title', uploadTitle.trim() || selectedFile.name.replace(/\.[^/.]+$/, ''));
        formData.append('description', uploadDescription.trim());
        formData.append('category', activeCollection === 'COURSE_BOOK' ? 'Course Book' : uploadCategory);
        formData.append('version', uploadVersion.trim() || 'v1.0');
        formData.append('tags', uploadTags);
      }

      await trainerApi.uploadLibraryWithProgress(
        formData,
        (pct) => setUploadProgress(pct),
        replaceTargetId || undefined,
      );

      showToast(
        replaceTargetId
          ? 'File replaced successfully.'
          : `Uploaded "${uploadTitle || selectedFile.name}" to ${
              activeCollection === 'COURSE_BOOK' ? 'Course Book' : 'Trainer Library'
            }.`,
      );
      setIsUploadOpen(false);
      await fetchLibrary(1);
    } catch (err: any) {
      const msg = err?.message || 'Upload failed. Please check file format and try again.';
      setUploadError(msg);
      if (err?.status === 409) {
        showToast('Duplicate file detected in this course collection.');
      }
    } finally {
      setIsUploading(false);
    }
  };

  const openEditModal = (item: any) => {
    setEditingItem(item);
    setEditTitle(item.title || '');
    setEditDescription(item.description || '');
    setEditCategory(item.category || 'Documents');
    setEditVersion(item.version || 'v1.0');
    setEditModuleId(item.moduleId || '');
    setEditChapterTitle(item.chapterTitle || '');
    setEditTopicTitle(item.topicTitle || '');
    setEditTags(Array.isArray(item.tags) ? item.tags.join(', ') : '');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || isSavingEdit) return;
    if (!editTitle.trim()) {
      showToast('Title cannot be empty.');
      return;
    }

    setIsSavingEdit(true);
    try {
      await trainerApi.updateLibraryItem(editingItem.id, {
        title: editTitle.trim(),
        description: editDescription.trim(),
        category: editingItem.collection === 'COURSE_BOOK' ? 'Course Book' : editCategory,
        version: editVersion.trim() || 'v1.0',
        moduleId: editModuleId || null,
        chapterTitle: editChapterTitle.trim(),
        topicTitle: editTopicTitle.trim(),
        tags: editTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      });
      showToast(`Updated "${editTitle.trim()}".`);
      setEditingItem(null);
      await fetchLibrary();
    } catch (err: any) {
      showToast(err?.message || 'Failed to update metadata.');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || isDeleting) return;
    setIsDeleting(true);
    try {
      await trainerApi.deleteLibraryItem(deleteTarget.id);
      showToast(`Deleted "${deleteTarget.title}".`);
      setDeleteTarget(null);
      await fetchLibrary();
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete resource.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleAuthenticatedDownload = async (item: any) => {
    try {
      const token = getAccessToken();
      const res = await fetch(`${API_BASE_URL}/trainer/library/${item.id}/download`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
      });
      if (!res.ok) {
        throw new Error('Download failed');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = item.fileName || `${item.title}.${(item.format || 'pdf').toLowerCase()}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      await fetchLibrary();
    } catch {
      showToast('Unable to download file.');
    }
  };

  const handleOpenPreview = async (item: any) => {
    setPreviewItem(item);
    try {
      await trainerApi.recordLibraryView(item.id);
    } catch {
      // Non-blocking view counter
    }
  };

  const renderFormatIcon = (format: string) => {
    const f = (format || '').toUpperCase();
    if (f === 'MP4' || f === 'WEBM' || f === 'VIDEO') {
      return <PlayCircle className="w-4 h-4 text-purple-600 shrink-0" />;
    }
    if (f === 'MP3' || f === 'AUDIO') {
      return <Music className="w-4 h-4 text-indigo-600 shrink-0" />;
    }
    if (f === 'PPT' || f === 'PPTX' || f === 'POWERPOINT') {
      return <Presentation className="w-4 h-4 text-amber-600 shrink-0" />;
    }
    if (f === 'XLS' || f === 'XLSX' || f === 'EXCEL') {
      return <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />;
    }
    if (f === 'PNG' || f === 'JPG' || f === 'JPEG' || f === 'IMAGE') {
      return <ImageIcon className="w-4 h-4 text-sky-600 shrink-0" />;
    }
    if (f === 'ZIP') {
      return <Archive className="w-4 h-4 text-slate-600 shrink-0" />;
    }
    return <FileText className="w-4 h-4 text-blue-600 shrink-0" />;
  };

  // Group items by course
  const visibleCourses = courses.filter((c) => {
    if (selectedCourseFilter !== 'All' && c.id !== selectedCourseFilter) return false;
    return true;
  });

  if (isContextLoading && isLoading && items.length === 0) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-56 bg-slate-200/80 rounded-xl animate-pulse" />
        <TableSkeleton rows={6} cols={5} />
      </div>
    );
  }

  const selectedUploadCourse = courses.find((c) => c.id === uploadCourseId);
  const selectedEditCourse = editingItem ? courses.find((c) => c.id === editingItem.courseId) : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Course Book & Trainer Library
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Manage structured primary Course Book textbooks separately from supplementary Trainer Library materials.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openUploadModal()}
          className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs sm:text-sm font-semibold transition-colors shadow-xs flex items-center justify-center gap-2 cursor-pointer self-start sm:self-auto"
        >
          <Upload className="w-4 h-4" />
          <span>
            {activeCollection === 'COURSE_BOOK'
              ? 'Upload Course Book Chapter'
              : 'Upload Library Resource'}
          </span>
        </button>
      </div>

      {/* Dashboard Analytics Cards (Real DB Records) */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
          <span className="text-[11px] font-medium text-slate-500 block">Total Courses</span>
          <span className="text-2xl font-bold text-slate-900 mt-1 block tabular-nums">
            {analytics.totalCourses}
          </span>
          <span className="text-[10px] text-slate-400">Assigned to trainer</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
          <span className="text-[11px] font-medium text-slate-500 block">Course Book Files</span>
          <span className="text-2xl font-bold text-blue-600 mt-1 block tabular-nums">
            {analytics.totalCourseBookFiles}
          </span>
          <span className="text-[10px] text-slate-400">Primary textbook units</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
          <span className="text-[11px] font-medium text-slate-500 block">Trainer Library</span>
          <span className="text-2xl font-bold text-indigo-600 mt-1 block tabular-nums">
            {analytics.totalTrainerLibraryResources}
          </span>
          <span className="text-[10px] text-slate-400">Supplementary materials</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
          <span className="text-[11px] font-medium text-slate-500 block">Curriculum Coverage</span>
          <span className="text-2xl font-bold text-emerald-600 mt-1 block tabular-nums">
            {analytics.curriculumCoverage}%
          </span>
          <span className="text-[10px] text-slate-400">Modules with Course Book</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs col-span-2 lg:col-span-1">
          <span className="text-[11px] font-medium text-slate-500 block">Trainee Engagement</span>
          <span className="text-2xl font-bold text-slate-900 mt-1 block tabular-nums">
            {analytics.totalDownloads}
          </span>
          <span className="text-[10px] text-slate-400">
            Downloads · {analytics.totalViews} views
          </span>
        </div>
      </div>

      {/* Main Collection Switcher Tabs */}
      <div className="bg-white p-1.5 rounded-2xl border border-slate-200/90 shadow-2xs inline-flex gap-1.5">
        <button
          type="button"
          onClick={() => {
            setActiveCollection('COURSE_BOOK');
            setSelectedCategory('All');
          }}
          className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 transition-all cursor-pointer ${
            activeCollection === 'COURSE_BOOK'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>Course Book</span>
          <span
            className={`px-1.5 py-0.5 rounded-md text-[10px] ${
              activeCollection === 'COURSE_BOOK' ? 'bg-blue-500 text-white' : 'bg-slate-100 text-slate-600'
            }`}
          >
            {analytics.totalCourseBookFiles}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveCollection('TRAINER_LIBRARY')}
          className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 transition-all cursor-pointer ${
            activeCollection === 'TRAINER_LIBRARY'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <FolderGit2 className="w-4 h-4" />
          <span>Trainer Library</span>
          <span
            className={`px-1.5 py-0.5 rounded-md text-[10px] ${
              activeCollection === 'TRAINER_LIBRARY' ? 'bg-slate-700 text-white' : 'bg-slate-100 text-slate-600'
            }`}
          >
            {analytics.totalTrainerLibraryResources}
          </span>
        </button>
      </div>

      {/* Search & Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs space-y-3">
        {activeCollection === 'TRAINER_LIBRARY' && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-2 border-b border-slate-100 text-xs">
            {LIBRARY_CATEGORIES.map((cat) => {
              const count =
                cat === 'All'
                  ? analytics.totalTrainerLibraryResources
                  : analytics.categoryCounts[cat] || 0;
              const isActive = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1.5 ${
                    isActive
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <span>{cat}</span>
                  <span
                    className={`text-[10px] px-1.5 rounded ${
                      isActive ? 'bg-slate-800 text-slate-200' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                activeCollection === 'COURSE_BOOK'
                  ? 'Search Course Book title, chapter, topic, filename...'
                  : 'Search Trainer Library title, filename, description, keywords...'
              }
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:border-blue-600"
            />
          </div>

          <select
            value={selectedCourseFilter}
            onChange={(e) => setSelectedCourseFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 cursor-pointer"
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

      {/* Course-Wise Content Listing */}
      {isLoading ? (
        <TableSkeleton rows={5} cols={4} />
      ) : visibleCourses.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-10 text-center text-xs text-slate-500">
          No courses available. Create or get assigned to a course first.
        </div>
      ) : (
        <div className="space-y-4">
          {visibleCourses.map((course) => {
            const courseItems = items.filter((it) => it.courseId === course.id);
            const isCollapsed = Boolean(collapsedCourses[course.id]);

            return (
              <div
                key={course.id}
                className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden"
              >
                {/* Course Header */}
                <div
                  onClick={() => toggleCourseCollapse(course.id)}
                  className="p-4 sm:p-5 bg-slate-50/70 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 cursor-pointer hover:bg-slate-100/60 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        activeCollection === 'COURSE_BOOK'
                          ? 'bg-blue-100 text-blue-700'
                          : 'bg-indigo-100 text-indigo-700'
                      }`}
                    >
                      {activeCollection === 'COURSE_BOOK' ? (
                        <BookOpen className="w-4 h-4" />
                      ) : (
                        <FolderGit2 className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm font-bold text-slate-900 truncate">{course.title}</h2>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {course.modulesCount || course.modules?.length || 0} Modules ·{' '}
                        <strong>{courseItems.length}</strong>{' '}
                        {activeCollection === 'COURSE_BOOK' ? 'Course Book files' : 'supplementary resources'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openUploadModal(course.id);
                      }}
                      className="px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-blue-600" />
                      <span>Add to Course</span>
                    </button>
                    {isCollapsed ? (
                      <ChevronDown className="w-4 h-4 text-slate-400" />
                    ) : (
                      <ChevronUp className="w-4 h-4 text-slate-400" />
                    )}
                  </div>
                </div>

                {/* Course Items Body */}
                {!isCollapsed && (
                  <div className="p-4 sm:p-5">
                    {courseItems.length === 0 ? (
                      <div className="py-6 text-center space-y-2 border border-dashed border-slate-200 rounded-xl bg-slate-50/40">
                        <p className="text-xs font-semibold text-slate-600">
                          {activeCollection === 'COURSE_BOOK'
                            ? 'No official Course Book chapters uploaded for this course yet.'
                            : 'No supplementary Trainer Library resources uploaded for this course yet.'}
                        </p>
                        <button
                          type="button"
                          onClick={() => openUploadModal(course.id)}
                          className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                        >
                          + Upload first{' '}
                          {activeCollection === 'COURSE_BOOK' ? 'Course Book file' : 'resource'}
                        </button>
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {courseItems.map((item) => (
                          <div
                            key={item.id}
                            className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                          >
                            <div className="flex items-start gap-3 min-w-0">
                              <div className="mt-0.5">{renderFormatIcon(item.format)}</div>
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-bold text-slate-900">{item.title}</span>
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[10px]">
                                    {item.format} · {item.size}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-semibold text-[10px]">
                                    {item.version}
                                  </span>
                                  {activeCollection === 'TRAINER_LIBRARY' && (
                                    <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-semibold text-[10px]">
                                      {item.category}
                                    </span>
                                  )}
                                </div>
                                {(item.moduleTitle || item.chapterTitle || item.topicTitle) && (
                                  <div className="text-[11px] text-blue-700 font-medium">
                                    {[item.moduleTitle, item.chapterTitle, item.topicTitle]
                                      .filter(Boolean)
                                      .join(' › ')}
                                  </div>
                                )}
                                {item.description && (
                                  <p className="text-[11px] text-slate-500 line-clamp-1">
                                    {item.description}
                                  </p>
                                )}
                                <div className="text-[10px] text-slate-400">
                                  {item.viewsCount} views · {item.downloadsCount} downloads · Uploaded{' '}
                                  {item.uploadDate}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                              <button
                                type="button"
                                onClick={() => handleOpenPreview(item)}
                                className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer"
                                title="Preview"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleAuthenticatedDownload(item)}
                                className="p-1.5 text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg cursor-pointer"
                                title="Download"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditModal(item)}
                                className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg cursor-pointer"
                                title="Edit metadata"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openUploadModal(item.courseId, item.moduleId, item.id)}
                                className="p-1.5 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded-lg cursor-pointer"
                                title="Replace file"
                              >
                                <RefreshCw className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(item)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                                title="Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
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
          })}
        </div>
      )}

      {libraryError && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-center justify-between gap-4">
          <p className="text-xs font-medium text-red-700">{libraryError}</p>
          <button
            type="button"
            onClick={() => fetchLibrary(pagination.page)}
            className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 transition-colors cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Server-side Pagination Controls */}
      {pagination.total > 0 && (
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600">
          <div className="flex items-center gap-3">
            <span>
              Page <strong className="text-slate-900">{pagination.page}</strong> of{' '}
              <strong className="text-slate-900">{Math.max(1, pagination.totalPages)}</strong> ·{' '}
              <strong className="text-slate-900">{pagination.total}</strong> resource(s)
            </span>
            <select
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              aria-label="Resources per page"
              className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 cursor-pointer"
            >
              <option value={10}>10 / page</option>
              <option value={20}>20 / page</option>
              <option value={50}>50 / page</option>
            </select>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isLoading || pagination.page <= 1}
              onClick={() => fetchLibrary(pagination.page - 1)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 font-semibold disabled:opacity-50 cursor-pointer"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={isLoading || pagination.page >= pagination.totalPages}
              onClick={() => fetchLibrary(pagination.page + 1)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 font-semibold disabled:opacity-50 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Upload / Replace File Modal */}
      {isUploadOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {replaceTargetId
                    ? 'Replace File'
                    : activeCollection === 'COURSE_BOOK'
                    ? 'Upload to Course Book (Primary Textbook)'
                    : 'Upload to Trainer Library (Supplementary)'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  SHA-256 duplicate protection is enforced per course and collection.
                </p>
              </div>
              <button
                type="button"
                onClick={() => !isUploading && setIsUploadOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {uploadError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{uploadError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitUpload} className="space-y-4 text-xs">
              {!replaceTargetId && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Target Course <span className="text-rose-500">*</span>
                      </label>
                      <select
                        value={uploadCourseId}
                        onChange={(e) => {
                          setUploadCourseId(e.target.value);
                          setUploadModuleId('');
                        }}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                      >
                        {courses.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.title}
                          </option>
                        ))}
                      </select>
                    </div>

                    {activeCollection === 'COURSE_BOOK' ? (
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Module (Optional)
                        </label>
                        <select
                          value={uploadModuleId}
                          onChange={(e) => setUploadModuleId(e.target.value)}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                        >
                          <option value="">General Course Book</option>
                          {(selectedUploadCourse?.modules || []).map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.title}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Category</label>
                        <select
                          value={uploadCategory}
                          onChange={(e) => setUploadCategory(e.target.value)}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                        >
                          <option value="Notes">Notes</option>
                          <option value="Documents">Documents</option>
                          <option value="Presentations">Presentations</option>
                          <option value="Videos">Videos</option>
                          <option value="References">References</option>
                        </select>
                      </div>
                    )}
                  </div>

                  {activeCollection === 'COURSE_BOOK' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Chapter Title
                        </label>
                        <input
                          type="text"
                          value={uploadChapterTitle}
                          onChange={(e) => setUploadChapterTitle(e.target.value)}
                          placeholder="e.g. Chapter 2: Cloud Patterns"
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Topic Title
                        </label>
                        <input
                          type="text"
                          value={uploadTopicTitle}
                          onChange={(e) => setUploadTopicTitle(e.target.value)}
                          placeholder="e.g. Curved Band Analysis"
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                        />
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-slate-700 mb-1">
                        Title <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={uploadTitle}
                        onChange={(e) => setUploadTitle(e.target.value)}
                        placeholder="e.g. Dvorak Intensity Manual"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Version</label>
                      <input
                        type="text"
                        value={uploadVersion}
                        onChange={(e) => setUploadVersion(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Description</label>
                    <textarea
                      rows={2}
                      value={uploadDescription}
                      onChange={(e) => setUploadDescription(e.target.value)}
                      placeholder="Brief overview for trainees..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Tags (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={uploadTags}
                      onChange={(e) => setUploadTags(e.target.value)}
                      placeholder="Cyclone, Dvorak, SOP"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                    />
                  </div>
                </>
              )}

              {/* File Dropzone */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Attach File <span className="text-rose-500">*</span>
                </label>
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="p-6 border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-xl text-center cursor-pointer bg-slate-50/60 transition-colors"
                >
                  <Upload className="w-6 h-6 text-slate-400 mx-auto mb-2" />
                  {selectedFile ? (
                    <p className="font-semibold text-slate-900">
                      {selectedFile.name} ({(selectedFile.size / (1024 * 1024)).toFixed(2)} MB)
                    </p>
                  ) : (
                    <>
                      <p className="font-semibold text-slate-700">
                        Click to choose file (PDF, DOC/DOCX, PPT/PPTX, XLS/XLSX, MP4, MP3, PNG/JPG, ZIP)
                      </p>
                      <p className="text-[11px] text-slate-400 mt-1">Maximum file size: 500 MB</p>
                    </>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={ACCEPTED_FILE_EXTENSIONS}
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </div>
              </div>

              {isUploading && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-semibold text-blue-700">
                    <span>Uploading & computing SHA-256...</span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-blue-600 h-full transition-all"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => setIsUploadOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUploading}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold flex items-center gap-2 cursor-pointer"
                >
                  {isUploading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isUploading ? 'Uploading...' : replaceTargetId ? 'Replace File' : 'Upload'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Metadata Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">Edit Metadata</h3>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Title</label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>

              {editingItem.collection === 'COURSE_BOOK' ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Module</label>
                    <select
                      value={editModuleId}
                      onChange={(e) => setEditModuleId(e.target.value)}
                      className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                    >
                      <option value="">General</option>
                      {(selectedEditCourse?.modules || []).map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Chapter</label>
                    <input
                      type="text"
                      value={editChapterTitle}
                      onChange={(e) => setEditChapterTitle(e.target.value)}
                      className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Topic</label>
                    <input
                      type="text"
                      value={editTopicTitle}
                      onChange={(e) => setEditTopicTitle(e.target.value)}
                      className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                    />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Category</label>
                    <select
                      value={editCategory}
                      onChange={(e) => setEditCategory(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                    >
                      <option value="Notes">Notes</option>
                      <option value="Documents">Documents</option>
                      <option value="Presentations">Presentations</option>
                      <option value="Videos">Videos</option>
                      <option value="References">References</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Version</label>
                    <input
                      type="text"
                      value={editVersion}
                      onChange={(e) => setEditVersion(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tags</label>
                <input
                  type="text"
                  value={editTags}
                  onChange={(e) => setEditTags(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>

              <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  {isSavingEdit && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Changes</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-sm p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Delete resource?</h3>
            <p className="text-xs text-slate-600">
              Are you sure you want to permanently remove{' '}
              <strong className="text-slate-900">"{deleteTarget.title}"</strong>?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl flex items-center gap-1.5 cursor-pointer"
              >
                {isDeleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Delete</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* File Preview Modal */}
      {previewItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/75 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">{previewItem.title}</h3>
                <p className="text-[11px] text-slate-500">
                  {previewItem.format} · {previewItem.size} · {previewItem.version}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleAuthenticatedDownload(previewItem)}
                  className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-slate-100 p-4 overflow-auto flex items-center justify-center min-h-[400px]">
              {['PDF'].includes((previewItem.format || '').toUpperCase()) ? (
                <iframe
                  src={`${ASSET_BASE_URL}${previewItem.url}`}
                  title={previewItem.title}
                  className="w-full h-[65vh] rounded-xl bg-white border border-slate-200"
                />
              ) : ['PNG', 'JPG', 'JPEG', 'IMAGE'].includes((previewItem.format || '').toUpperCase()) ? (
                <img
                  src={`${ASSET_BASE_URL}${previewItem.url}`}
                  alt={previewItem.title}
                  className="max-h-[65vh] rounded-xl shadow-md"
                />
              ) : ['MP4', 'WEBM', 'VIDEO'].includes((previewItem.format || '').toUpperCase()) ? (
                <video
                  src={`${ASSET_BASE_URL}${previewItem.url}`}
                  controls
                  className="max-h-[65vh] rounded-xl shadow-md"
                />
              ) : ['MP3', 'AUDIO'].includes((previewItem.format || '').toUpperCase()) ? (
                <audio src={`${ASSET_BASE_URL}${previewItem.url}`} controls className="w-full max-w-md" />
              ) : (
                <div className="text-center space-y-3 p-8 bg-white rounded-2xl border border-slate-200">
                  <FileText className="w-10 h-10 text-blue-600 mx-auto" />
                  <p className="text-xs font-semibold text-slate-700">
                    Inline preview is not available for {previewItem.format} files.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleAuthenticatedDownload(previewItem)}
                    className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    Download to View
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
