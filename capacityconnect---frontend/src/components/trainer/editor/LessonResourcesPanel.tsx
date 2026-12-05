import React, { useState, useRef } from 'react';
import {
  Download,
  Trash2,
  Plus,
  ChevronDown,
  Upload,
  FileText,
  FileSpreadsheet,
  FileCheck,
} from 'lucide-react';
import { trainerApi } from '../../../services/trainerApi';
import { getAccessToken } from '../../../services/authApi';

export interface LessonResourceFile {
  id: string;
  name: string;
  type: 'pdf' | 'ppt' | 'xls' | 'mp4' | 'doc';
  size: string;
  url?: string;
  uploadedAt?: string;
}

interface LessonResourcesPanelProps {
  resources: LessonResourceFile[];
  lessonType: string;
  courseId?: string | null;
  moduleId?: string | null;
  lessonId?: string | null;
  lessonTitle?: string;
  onChange: (resources: LessonResourceFile[]) => void;
  showToast: (msg: string) => void;
}

export const LessonResourcesPanel: React.FC<LessonResourcesPanelProps> = ({
  resources,
  lessonType,
  courseId,
  moduleId,
  lessonId,
  lessonTitle,
  onChange,
  showToast,
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Accepted file types based on active lesson type
  const getAcceptedExtensions = () => {
    switch (lessonType) {
      case 'video':
        return '.mp4,.webm,.pdf,.doc,.docx,.xls,.xlsx';
      case 'presentation':
        return '.ppt,.pptx,.pdf';
      case 'document':
        return '.pdf,.doc,.docx';
      case 'quiz':
        return '.pdf,.docx';
      case 'text':
      default:
        return '.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.png,.jpg';
    }
  };

  const handleNativeFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate size (max 50MB)
    if (file.size > 50 * 1024 * 1024) {
      showToast('File size exceeds 50MB limit.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (!courseId) {
      showToast('Please save the course as a draft first before uploading course book files.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    const ext = file.name.split('.').pop()?.toLowerCase() || 'pdf';
    let fileType: LessonResourceFile['type'] = 'pdf';
    let formatLabel = 'PDF Document';
    if (ext === 'ppt' || ext === 'pptx') {
      fileType = 'ppt';
      formatLabel = 'PowerPoint Presentation';
    } else if (ext === 'xls' || ext === 'xlsx') {
      fileType = 'xls';
      formatLabel = 'Excel Spreadsheet';
    } else if (ext === 'mp4' || ext === 'webm') {
      fileType = 'mp4';
      formatLabel = 'Video';
    } else if (ext === 'doc' || ext === 'docx') {
      fileType = 'doc';
      formatLabel = 'Word Document';
    }

    setUploadProgress(5);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('title', file.name.replace(/\.[^/.]+$/, ''));
      formData.append('collection', 'COURSE_BOOK');
      formData.append('courseId', courseId);
      if (moduleId) formData.append('moduleId', moduleId);
      if (lessonId) formData.append('lessonId', lessonId);
      if (lessonTitle) formData.append('topicTitle', lessonTitle);
      formData.append('format', formatLabel);
      formData.append('category', 'Course Book');

      const uploaded = await trainerApi.uploadLibraryWithProgress(formData, (pct) => {
        setUploadProgress(pct);
      });

      const newRes: LessonResourceFile = {
        id: uploaded.id,
        name: uploaded.fileName || file.name,
        type: fileType,
        size: uploaded.size || `${(file.size / (1024 * 1024)).toFixed(1)} MB`,
        url: uploaded.url,
        uploadedAt: 'Today',
      };
      onChange([...resources, newRes]);
      showToast(`Uploaded "${file.name}" to Course Book.`);
    } catch (err: any) {
      showToast(err?.message || `Failed to upload "${file.name}".`);
    } finally {
      setUploadProgress(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDelete = async (id: string, name: string) => {
    try {
      if (!id.startsWith('res-')) {
        await trainerApi.deleteLibraryItem(id);
      }
      onChange(resources.filter((r) => r.id !== id));
      showToast(`Removed "${name}".`);
    } catch (err: any) {
      showToast(err?.message || `Failed to remove "${name}".`);
    }
  };

  const handleDownload = (res: LessonResourceFile) => {
    showToast(`Downloading certified file "${res.name}"...`);
    const token = getAccessToken();
    if (!res.id.startsWith('res-')) {
      const baseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';
      fetch(`${baseUrl}/trainer/library/${res.id}/download`, {
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
        .then((r) => {
          if (!r.ok) throw new Error('Download failed');
          return r.blob();
        })
        .then((blob) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = res.name;
          a.click();
          URL.revokeObjectURL(url);
        })
        .catch(() => showToast(`Failed to download "${res.name}".`));
      return;
    }
    if (res.url) {
      const a = document.createElement('a');
      a.href = res.url;
      a.download = res.name;
      a.click();
    }
  };

  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4 font-sans">
      {/* Header Bar with independent collapse */}
      <div className="flex items-center justify-between pb-2 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-bold text-slate-900 tracking-tight">
            Lesson Resources
          </h3>
          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600">
            {resources.length} {resources.length === 1 ? 'file' : 'files'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-2xs cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Resource</span>
          </button>
          <button
            type="button"
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="p-1 rounded hover:bg-slate-100 text-slate-400 hover:text-slate-600 cursor-pointer transition-colors"
            title={isCollapsed ? 'Expand resources' : 'Collapse resources'}
          >
            <ChevronDown
              className={`w-4 h-4 transition-transform duration-200 ${
                isCollapsed ? 'rotate-180' : ''
              }`}
            />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept={getAcceptedExtensions()}
            className="hidden"
            onChange={handleNativeFileSelect}
          />
        </div>
      </div>

      {uploadProgress !== null && (
        <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl space-y-1.5">
          <div className="flex justify-between text-xs font-semibold text-blue-700">
            <span>Uploading file to secure storage...</span>
            <span>{uploadProgress}%</span>
          </div>
          <div className="w-full h-1.5 bg-blue-100 rounded-full overflow-hidden">
            <div
              className="bg-blue-600 h-full transition-all duration-200 rounded-full"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      )}

      {/* Resource Files List */}
      {!isCollapsed && (
        <div className="space-y-2.5 animate-in fade-in duration-150">
          {resources.length === 0 ? (
            <div className="py-6 text-center border border-dashed border-slate-200 rounded-xl space-y-1">
              <p className="text-xs font-medium text-slate-500">No resources attached to this lesson</p>
              <p className="text-[11px] text-slate-400">
                Click &quot;Add Resource&quot; to attach SOPs, slides, or sample dataset files.
              </p>
            </div>
          ) : (
            resources.map((res) => (
              <div
                key={res.id}
                className="p-3 bg-white border border-slate-200/90 hover:border-slate-300 rounded-xl flex items-center justify-between shadow-2xs group transition-all"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-8 h-8 rounded-lg text-[10px] font-bold flex items-center justify-center shrink-0 uppercase ${
                      res.type === 'pdf'
                        ? 'bg-rose-50 text-rose-600 border border-rose-200'
                        : res.type === 'ppt'
                        ? 'bg-amber-50 text-amber-600 border border-amber-200'
                        : res.type === 'xls'
                        ? 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                        : 'bg-blue-50 text-blue-600 border border-blue-200'
                    }`}
                  >
                    {res.type}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-800 truncate">{res.name}</p>
                    <p className="text-[10px] text-slate-400">
                      {res.size} · Uploaded for this lesson
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleDownload(res)}
                    className="p-1.5 text-slate-400 hover:text-blue-600 rounded transition-colors cursor-pointer"
                    title="Download file"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(res.id, res.name)}
                    className="p-1.5 text-slate-300 hover:text-rose-600 rounded transition-colors cursor-pointer"
                    title="Delete resource"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
