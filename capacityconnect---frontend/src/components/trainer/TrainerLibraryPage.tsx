import React, { useState, useRef } from 'react';
import {
  FolderGit2,
  Upload,
  Search,
  FileText,
  PlayCircle,
  Presentation,
  Download,
  Trash2,
  CheckCircle2,
  Tag,
  BookOpen,
  ArrowDownToLine,
  X,
  FileCheck,
  Sparkles,
  Layers,
  ChevronDown,
  ChevronUp,
  Plus,
  Loader2,
  FileSpreadsheet,
  Image as ImageIcon,
  Check,
  AlertCircle,
} from 'lucide-react';
import { useTrainerData } from '../../context/TrainerDataContext';
import { useRowActionLoading } from '../../hooks/useRowActionLoading';
import { TableSkeleton } from '../common/Skeleton';
import { TrainerMaterial } from '../../types';

interface TrainerLibraryPageProps {
  showToast: (msg: string) => void;
}

// Format configurations and dynamic file picker accept mappings
const FORMAT_CONFIGS: Record<
  string,
  {
    label: string;
    accept: string;
    defaultExt: string;
    typeCategory: 'pdf' | 'document' | 'presentation' | 'excel' | 'video' | 'image';
  }
> = {
  'PDF Manual': {
    label: 'PDF Manual',
    accept: '.pdf,application/pdf',
    defaultExt: '.pdf',
    typeCategory: 'pdf',
  },
  'PDF Document': {
    label: 'PDF Document',
    accept: '.pdf,application/pdf',
    defaultExt: '.pdf',
    typeCategory: 'pdf',
  },
  'Word Document': {
    label: 'Word Document (DOC/DOCX)',
    accept: '.doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    defaultExt: '.docx',
    typeCategory: 'document',
  },
  'PowerPoint': {
    label: 'PowerPoint Presentation (PPT/PPTX)',
    accept: '.ppt,.pptx,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation',
    defaultExt: '.pptx',
    typeCategory: 'presentation',
  },
  'Excel': {
    label: 'Excel Spreadsheet (XLS/XLSX)',
    accept: '.xls,.xlsx,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    defaultExt: '.xlsx',
    typeCategory: 'excel',
  },
  'Video': {
    label: 'Video (MP4/WEBM)',
    accept: '.mp4,.webm,video/mp4,video/webm',
    defaultExt: '.mp4',
    typeCategory: 'video',
  },
  'Image': {
    label: 'Image (PNG/JPG/JPEG)',
    accept: '.png,.jpg,.jpeg,image/png,image/jpeg',
    defaultExt: '.png',
    typeCategory: 'image',
  },
};

export const TrainerLibraryPage: React.FC<TrainerLibraryPageProps> = ({ showToast }) => {
  const { materials, deleteMaterial, uploadMaterial, refreshMaterials, courses, isLoading } =
    useTrainerData();
  const { isRowProcessing, executeRowAction } = useRowActionLoading();
  const [filterTab, setFilterTab] = useState<'All' | 'Videos' | 'Presentations' | 'Documents'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCourseFilter, setSelectedCourseFilter] = useState('All');
  const [collapsedCourses, setCollapsedCourses] = useState<Record<string, boolean>>({});

  // Upload modal state (t07-upload-popup)
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadCategory, setUploadCategory] = useState('Manuals & SOPs');
  const [uploadFormat, setUploadFormat] = useState<string>('PDF Manual');
  const [uploadVersion, setUploadVersion] = useState('v1.0');
  const [uploadTags, setUploadTags] = useState('Cyclone, SOP, Training');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Total stats from live database materials
  const totalCount = materials.length;
  const totalDownloads = materials.reduce((sum, m) => sum + (m.downloadsCount || 0), 0);
  const videoLecturesCount = materials.filter(
    (m) =>
      m.format === 'Video' ||
      m.format === 'MP4' ||
      m.category === 'Video Lectures' ||
      m.title.toLowerCase().endsWith('.mp4') ||
      m.title.toLowerCase().endsWith('.webm')
  ).length;

  const presentationsCount = materials.filter(
    (m) =>
      m.format === 'PowerPoint' ||
      m.format === 'PPTX' ||
      m.category === 'Presentations' ||
      m.title.toLowerCase().endsWith('.pptx') ||
      m.title.toLowerCase().endsWith('.ppt')
  ).length;

  const documentsCount = materials.filter(
    (m) =>
      m.format === 'PDF Manual' ||
      m.format === 'PDF Document' ||
      m.format === 'Word Document' ||
      m.format === 'Excel' ||
      m.format === 'PDF' ||
      m.category === 'Manuals & SOPs' ||
      m.category === 'Reference Guides'
  ).length;

  const coveragePercent =
    courses.length > 0
      ? Math.min(100, Math.round((materials.length / Math.max(1, courses.length)) * 100))
      : 0;

  const toggleCourseCollapse = (courseId: string) => {
    setCollapsedCourses((prev) => ({
      ...prev,
      [courseId]: !prev[courseId],
    }));
  };

  // Dynamic file selection validation handler
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileError(null);

    // 500 MB Size validation
    const maxSizeBytes = 500 * 1024 * 1024;
    if (file.size > maxSizeBytes) {
      setFileError('File size exceeds the 500 MB limit. Please select a smaller file.');
      setSelectedFile(null);
      return;
    }

    // Format extension validation
    const config = FORMAT_CONFIGS[uploadFormat] || FORMAT_CONFIGS['PDF Manual'];
    const acceptedExtensions = config.accept
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter((item) => item.startsWith('.'));

    const fileExt = '.' + file.name.split('.').pop()?.toLowerCase();
    if (acceptedExtensions.length > 0 && !acceptedExtensions.includes(fileExt)) {
      setFileError(
        `Incompatible file extension "${fileExt}". Please select a compatible file (${acceptedExtensions.join(
          ', '
        )}).`
      );
      setSelectedFile(null);
      return;
    }

    setSelectedFile(file);
    if (!uploadTitle.trim()) {
      // Auto-populate document title from clean file name
      const cleanName = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');
      setUploadTitle(cleanName);
    }
  };

  // Format change handler - reset file if incompatible
  const handleFormatChange = (newFormat: string) => {
    setUploadFormat(newFormat);
    setFileError(null);
    if (selectedFile) {
      const config = FORMAT_CONFIGS[newFormat];
      if (config) {
        const acceptedExtensions = config.accept
          .split(',')
          .map((item) => item.trim().toLowerCase())
          .filter((item) => item.startsWith('.'));
        const fileExt = '.' + selectedFile.name.split('.').pop()?.toLowerCase();
        if (acceptedExtensions.length > 0 && !acceptedExtensions.includes(fileExt)) {
          setSelectedFile(null);
          setFileError(
            `Previously selected file was incompatible with "${newFormat}". Please attach a ${acceptedExtensions.join(
              ', '
            )} file.`
          );
        }
      }
    }
  };

  // Publish to Trainer Library form submit
  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadTitle.trim()) {
      showToast('Please provide a document title.');
      return;
    }

    if (!selectedFile) {
      setFileError('Please select a file to attach before publishing.');
      return;
    }

    try {
      setIsUploading(true);
      setUploadProgress(15);

      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('title', uploadTitle.trim());
      formData.append('format', uploadFormat);
      formData.append('version', uploadVersion.trim() || 'v1.0');
      formData.append('category', uploadCategory);
      formData.append(
        'tags',
        uploadTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
          .join(', ')
      );

      // Simulate progress progression for smooth UI feedback while uploading
      const progressTimer = setInterval(() => {
        setUploadProgress((prev) => (prev < 90 ? prev + 15 : prev));
      }, 150);

      const created = await uploadMaterial(formData);
      clearInterval(progressTimer);
      setUploadProgress(100);

      await refreshMaterials();

      showToast(`Published "${created.title}" successfully to Trainer Library.`);
      setIsUploadOpen(false);
      setUploadTitle('');
      setSelectedFile(null);
      setFileError(null);
      setUploadProgress(0);
    } catch (err: any) {
      console.error('Failed to upload material:', err);
      const errMsg =
        err?.message || 'Failed to upload material file. Please verify file type and server limits.';
      setFileError(errMsg);
      showToast(errMsg);
    } finally {
      setIsUploading(false);
    }
  };

  const handleDelete = async (id: string, title: string) => {
    try {
      await executeRowAction(id, 'delete', async () => {
        await deleteMaterial(id);
      });
      showToast(`Removed "${title}" from trainer library.`);
    } catch {
      showToast(`Failed to remove "${title}".`);
    }
  };

  // Format badge and icon helper
  const renderFormatIcon = (format: string) => {
    const f = (format || '').toLowerCase();
    if (f.includes('video') || f.includes('mp4') || f.includes('webm')) {
      return <PlayCircle className="w-5 h-5 text-indigo-600" />;
    }
    if (f.includes('ppt') || f.includes('presentation')) {
      return <Presentation className="w-5 h-5 text-amber-600" />;
    }
    if (f.includes('excel') || f.includes('xls')) {
      return <FileSpreadsheet className="w-5 h-5 text-emerald-600" />;
    }
    if (f.includes('image') || f.includes('png') || f.includes('jpg')) {
      return <ImageIcon className="w-5 h-5 text-rose-600" />;
    }
    return <FileText className="w-5 h-5 text-blue-600" />;
  };

  // Filter materials based on search and tab
  const filterMaterial = (m: TrainerMaterial) => {
    const fmt = (m.format || '').toLowerCase();
    if (
      filterTab === 'Videos' &&
      !fmt.includes('video') &&
      !fmt.includes('mp4') &&
      !fmt.includes('webm')
    ) {
      return false;
    }
    if (
      filterTab === 'Presentations' &&
      !fmt.includes('presentation') &&
      !fmt.includes('ppt')
    ) {
      return false;
    }
    if (
      filterTab === 'Documents' &&
      (fmt.includes('video') || fmt.includes('mp4') || fmt.includes('ppt'))
    ) {
      return false;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = m.title.toLowerCase().includes(q);
      const matchCategory = m.category.toLowerCase().includes(q);
      const matchTags = (m.tags || []).some((t) => t.toLowerCase().includes(q));
      if (!matchTitle && !matchCategory && !matchTags) return false;
    }

    return true;
  };

  const isMaterialInCourse = (materialCourse?: string, courseTitle?: string) => {
    if (!materialCourse || !courseTitle) return true;
    const m = materialCourse.toLowerCase();
    const c = courseTitle.toLowerCase();
    if (m === c || m.includes(c) || c.includes(m)) return true;
    if (m === 'trainer course library' || m === 'all') return true;
    if (m.includes('cyclone') && c.includes('cyclone')) return true;
    if (m.includes('radar') && c.includes('radar')) return true;
    if (m.includes('monsoon') && c.includes('monsoon')) return true;
    if (m.includes('satellite') && c.includes('satellite')) return true;
    if (m.includes('nwp') && (c.includes('numerical') || c.includes('nwp'))) return true;
    return false;
  };

  // Filter courses based on selected course filter
  const visibleCourses = courses.filter((c) => {
    if (
      selectedCourseFilter !== 'All' &&
      !c.title.toLowerCase().includes(selectedCourseFilter.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <div className="space-y-1.5">
            <div className="h-7 w-48 bg-slate-200/80 rounded-xl animate-pulse" />
            <div className="h-4 w-64 bg-slate-200/80 rounded-xl animate-pulse" />
          </div>
          <div className="h-9 w-32 bg-slate-200/80 rounded-xl animate-pulse" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="h-28 bg-slate-200/80 rounded-2xl animate-pulse" />
          <div className="h-28 bg-slate-200/80 rounded-2xl animate-pulse" />
          <div className="h-28 bg-slate-200/80 rounded-2xl animate-pulse" />
        </div>
        <TableSkeleton rows={5} cols={5} />
      </div>
    );
  }

  return (
    <div
      className="w-full max-w-full min-w-0 space-y-5 font-sans antialiased text-slate-900"
      style={{ fontFamily: 'Plus Jakarta Sans' }}
    >
      {/* HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 pt-1">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Trainer Course Library
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Courseware organized by training curriculum. Files uploaded directly to Trainer Library are available across curriculum modules.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setSelectedFile(null);
            setFileError(null);
            setIsUploadOpen(true);
          }}
          className="px-5 py-[9px] bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs sm:text-sm font-semibold transition-colors shadow-xs flex items-center justify-center gap-2 cursor-pointer self-start sm:self-auto shrink-0"
        >
          <Upload className="w-4 h-4" />
          <span>Upload material</span>
        </button>
      </div>

      {/* 3. THREE STAT CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-2xs flex items-center justify-between">
          <div>
            <span className="text-[12px] font-medium text-slate-500">Total Materials</span>
            <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
              {totalCount} files
            </div>
            <p className="text-[11px] text-emerald-600 mt-0.5 font-medium">
              Available in Trainer Library
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
            <FolderGit2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-2xs flex items-center justify-between">
          <div>
            <span className="text-[12px] font-medium text-slate-500">Curriculum Coverage</span>
            <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
              {coveragePercent}%
            </div>
            <p className="text-[11px] text-emerald-600 mt-0.5 font-medium">
              {coveragePercent > 0
                ? 'Verified reference assets in portal'
                : 'Upload materials to cover active courses'}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-2xs flex items-center justify-between">
          <div>
            <span className="text-[12px] font-medium text-slate-500">Trainee Access Count</span>
            <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
              {totalDownloads}
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">Learner downloads & references</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center shrink-0">
            <ArrowDownToLine className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* 4. FILTER TABS & SEARCH BAR */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs space-y-3.5">
        {/* Format Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-100 text-[12px]">
          {[
            { id: 'All', label: 'All Files', count: totalCount },
            { id: 'Videos', label: 'Video Lectures', count: videoLecturesCount },
            { id: 'Presentations', label: 'Presentations', count: presentationsCount },
            { id: 'Documents', label: 'Documents & SOPs', count: documentsCount },
          ].map((tab) => {
            const isActive = filterTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id as any)}
                className={`px-5 py-[9px] rounded-xl font-medium whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1.5 text-[12px] ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                    isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search & Course Filter */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search library files by title, tag or topic..."
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:border-blue-600 transition-colors"
            />
          </div>

          <select
            value={selectedCourseFilter}
            onChange={(e) => setSelectedCourseFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-hidden focus:border-blue-600 cursor-pointer"
          >
            <option value="All">All Courses ({courses.length})</option>
            {courses.map((c) => (
              <option key={c.id} value={c.title}>
                {c.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 5. COURSES LIBRARY CARDS */}
      <div className="space-y-6">
        {visibleCourses.map((course) => {
          const courseMaterials = materials.filter((m) => {
            if (!isMaterialInCourse(m.courseAttached, course.title)) return false;
            return filterMaterial(m);
          });

          const isCollapsed = collapsedCourses[course.id] || false;

          return (
            <div
              key={course.id}
              className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden transition-all hover:border-slate-300"
            >
              {/* Course Card Header */}
              <div className="p-5 sm:p-6 bg-slate-50/70 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start sm:items-center gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-blue-600 text-white font-bold text-sm flex items-center justify-center shrink-0 shadow-xs">
                    {course.code || 'MET'}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200/60">
                        {course.category}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200/60">
                        {course.level}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                        {courseMaterials.length} files attached
                      </span>
                    </div>
                    <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight leading-snug">
                      {course.title}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                      {course.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0 self-end sm:self-auto">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFile(null);
                      setFileError(null);
                      setIsUploadOpen(true);
                    }}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Upload material</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleCourseCollapse(course.id)}
                    className="p-2 bg-white border border-slate-200/90 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
                    title={isCollapsed ? 'Expand Course Files' : 'Collapse Course Files'}
                  >
                    {isCollapsed ? (
                      <ChevronDown className="w-4 h-4" />
                    ) : (
                      <ChevronUp className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Course Materials Grid */}
              {!isCollapsed && (
                <div className="p-5 sm:p-6">
                  {courseMaterials.length === 0 ? (
                    <div className="p-8 text-center border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/50">
                      <FolderGit2 className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                      <p className="text-sm font-semibold text-slate-700">
                        No library files available for this section yet
                      </p>
                      <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                        Files uploaded to Trainer Library will appear under courses for forecaster download and reference.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedFile(null);
                          setFileError(null);
                          setIsUploadOpen(true);
                        }}
                        className="mt-3 px-4 py-2 bg-white border border-slate-200 hover:border-blue-500 text-blue-600 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload Resource</span>
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch">
                      {courseMaterials.map((item) => (
                        <div
                          key={item.id}
                          className="bg-white rounded-xl border border-slate-200/90 shadow-2xs p-4 flex flex-col justify-between hover:border-blue-300 transition-all hover:shadow-xs group"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center shrink-0">
                                  {renderFormatIcon(item.format)}
                                </div>
                                <div className="min-w-0">
                                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 truncate block">
                                    {item.format} · {item.size}
                                  </span>
                                  <span className="text-[10px] text-slate-400 block mt-0.5">
                                    {item.version || 'v1.0'}
                                  </span>
                                </div>
                              </div>

                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80 shrink-0">
                                Active
                              </span>
                            </div>

                            <h3 className="text-xs sm:text-sm font-bold text-slate-900 mt-3 group-hover:text-blue-600 transition-colors leading-snug line-clamp-2">
                              {item.title}
                            </h3>

                            <div className="flex flex-wrap gap-1 mt-3">
                              {(item.tags || []).map((tag, tIdx) => (
                                <span
                                  key={tIdx}
                                  className="text-[10px] px-2 py-0.5 bg-slate-50 border border-slate-100 text-slate-500 rounded-md font-medium"
                                >
                                  #{tag}
                                </span>
                              ))}
                            </div>
                          </div>

                          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                            <span className="text-[11px] text-slate-400 tabular-nums">
                              {item.downloadsCount || 0} downloads
                            </span>
                            <div className="flex items-center gap-1.5">
                              {(() => {
                                const isDeleting = isRowProcessing(item.id, 'delete');
                                return (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (item.url) {
                                          window.open(item.url, '_blank');
                                        }
                                        showToast(`Downloading "${item.title}" (${item.format})`);
                                      }}
                                      className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer transition-colors"
                                      title="Download file"
                                    >
                                      <Download className="w-4 h-4" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isDeleting}
                                      onClick={() => handleDelete(item.id, item.title)}
                                      className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                                        isDeleting
                                          ? 'bg-rose-50 text-rose-500 cursor-wait'
                                          : 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                                      }`}
                                      title={isDeleting ? 'Deleting file...' : 'Delete file'}
                                    >
                                      {isDeleting ? (
                                        <Loader2 className="w-4 h-4 animate-spin text-rose-600" />
                                      ) : (
                                        <Trash2 className="w-4 h-4" />
                                      )}
                                    </button>
                                  </>
                                );
                              })()}
                            </div>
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

      {/* UPLOAD LEARNING MATERIAL MODAL (650–750px width, no Target Course field, live 500MB upload) */}
      {isUploadOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-[700px] max-h-[90vh] overflow-y-auto p-6 sm:p-7 animate-in zoom-in-95 duration-200 space-y-5">
            {/* Header */}
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900 tracking-tight">
                  Upload Learning Material
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Publish authoritative courseware and documents directly into Trainer Library
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsUploadOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer transition-colors"
                title="Close dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Error Banner */}
            {fileError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-xs text-rose-700">
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <span>{fileError}</span>
              </div>
            )}

            <form onSubmit={handleUploadSubmit} className="space-y-4 text-xs">
              {/* Document Title */}
              <div>
                <label className="block text-slate-700 font-semibold mb-1.5">
                  Document Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  placeholder="e.g. DWR Calibration & Doppler Velocity SOP"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 focus:outline-hidden focus:border-blue-600 focus:bg-white transition-all font-medium"
                />
              </div>

              {/* Format and Version in 2 columns */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1.5">
                    Format <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={uploadFormat}
                    onChange={(e) => handleFormatChange(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-medium focus:outline-hidden focus:border-blue-600 focus:bg-white transition-all cursor-pointer"
                  >
                    {Object.entries(FORMAT_CONFIGS).map(([key, cfg]) => (
                      <option key={key} value={key}>
                        {cfg.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1.5">Version</label>
                  <input
                    type="text"
                    value={uploadVersion}
                    onChange={(e) => setUploadVersion(e.target.value)}
                    placeholder="v1.0"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 focus:outline-hidden focus:border-blue-600 focus:bg-white transition-all font-medium"
                  />
                </div>
              </div>

              {/* Category */}
              <div>
                <label className="block text-slate-700 font-semibold mb-1.5">Category</label>
                <select
                  value={uploadCategory}
                  onChange={(e) => setUploadCategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-medium focus:outline-hidden focus:border-blue-600 focus:bg-white transition-all cursor-pointer"
                >
                  <option value="Manuals & SOPs">Manuals & SOPs</option>
                  <option value="Reference Guides">Reference Guides</option>
                  <option value="Video Lectures">Video Lectures</option>
                  <option value="Presentations">Presentations</option>
                  <option value="Scientific Datasets">Scientific Datasets</option>
                </select>
              </div>

              {/* Tags */}
              <div>
                <label className="block text-slate-700 font-semibold mb-1.5">
                  Tags (comma-separated)
                </label>
                <input
                  type="text"
                  value={uploadTags}
                  onChange={(e) => setUploadTags(e.target.value)}
                  placeholder="Cyclone, Radar, SOP, Reference, Training"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 focus:outline-hidden focus:border-blue-600 focus:bg-white transition-all font-medium"
                />
              </div>

              {/* Attach File Section with Native File Picker and Format Restriction */}
              <div>
                <label className="block text-slate-700 font-semibold mb-1.5">
                  Attach File <span className="text-rose-500">*</span>
                </label>

                {/* Hidden native input with dynamic accept attribute based on selected format */}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={FORMAT_CONFIGS[uploadFormat]?.accept || '.pdf'}
                  onChange={handleFileChange}
                  className="hidden"
                />

                {selectedFile ? (
                  <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/60 flex items-center justify-between gap-3 transition-all">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                        <FileCheck className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {selectedFile.name}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB · Ready for upload
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 rounded-lg transition-colors cursor-pointer"
                      >
                        Change
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedFile(null);
                          if (fileInputRef.current) fileInputRef.current.value = '';
                        }}
                        className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                        title="Remove attached file"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="border-2 border-dashed border-slate-300 hover:border-blue-500 hover:bg-blue-50/30 rounded-xl p-5 text-center cursor-pointer bg-slate-50/50 transition-all group"
                  >
                    <Upload className="w-7 h-7 text-slate-400 group-hover:text-blue-600 mx-auto transition-colors" />
                    <span className="text-xs font-bold text-slate-800 block mt-2">
                      Click to select file for format: {uploadFormat}
                    </span>
                    <span className="text-[11px] text-slate-500 block mt-0.5">
                      Accepted extensions: {FORMAT_CONFIGS[uploadFormat]?.accept}
                    </span>
                    <span className="text-[10px] text-slate-400 block mt-1">
                      Maximum file size: 500 MB
                    </span>
                  </div>
                )}
              </div>

              {/* Upload Progress Bar if uploading */}
              {isUploading && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
                    <span className="flex items-center gap-1.5 text-blue-600">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Uploading to storage provider...</span>
                    </span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-600 transition-all duration-200 rounded-full"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => setIsUploadOpen(false)}
                  className="px-5 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl font-semibold text-xs transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUploading}
                  className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold text-xs shadow-xs transition-all flex items-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isUploading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Publishing...</span>
                    </>
                  ) : (
                    <span>Publish to Course</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
