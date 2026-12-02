import React, { useState, useRef } from 'react';
import {
  Upload,
  FileText,
  Download,
  Eye,
  FileCheck,
} from 'lucide-react';

interface DocumentLessonEditorProps {
  documentName?: string;
  documentUrl?: string;
  fileSize?: string;
  onDocumentChange: (fileName: string, url: string, size?: string) => void;
  showToast: (msg: string) => void;
}

export const DocumentLessonEditor: React.FC<DocumentLessonEditorProps> = ({
  documentName = 'Standard_Operating_Procedure_Cyclones.pdf',
  documentUrl,
  fileSize = '4.8 MB',
  onDocumentChange,
  showToast,
}) => {
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.match(/\.(pdf|doc|docx)$/i)) {
      showToast('Please select a valid document (.pdf, .doc, .docx).');
      return;
    }

    setUploadProgress(20);
    const interval = setInterval(() => {
      setUploadProgress((prev) => {
        if (prev === null) return null;
        if (prev >= 100) {
          clearInterval(interval);
          const objectUrl = URL.createObjectURL(file);
          onDocumentChange(
            file.name,
            objectUrl,
            `${(file.size / (1024 * 1024)).toFixed(1)} MB`
          );
          showToast(`Document "${file.name}" uploaded successfully.`);
          return null;
        }
        return prev + 30;
      });
    }, 120);
  };

  return (
    <div className="w-full bg-slate-50 border border-slate-200/90 rounded-2xl p-5 space-y-4 font-sans">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <FileText className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-slate-900">
              Document Lesson Reader & PDF Asset
            </h3>
            <p className="text-[11px] text-slate-500">
              Upload SOP manual, meteorological bulletin or handbook (.pdf, .docx).
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>Upload PDF / DOC</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="hidden"
          onChange={handleFileSelect}
        />
      </div>

      {uploadProgress !== null && (
        <div className="p-3 bg-white border border-blue-200 rounded-xl space-y-1.5">
          <div className="flex justify-between text-xs font-semibold text-blue-700">
            <span>Uploading document asset...</span>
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

      {/* Document Card Preview */}
      {documentName || documentUrl ? (
        <div className="p-5 bg-white border border-slate-200/90 rounded-xl shadow-2xs space-y-4">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center font-bold text-xs uppercase">
                PDF
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900">{documentName}</h4>
                <p className="text-xs text-slate-400">
                  {fileSize} · Ministry of Earth Sciences Official Document
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => showToast(`Downloading ${documentName}...`)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer shadow-2xs"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Original</span>
            </button>
          </div>

          {/* Embedded document preview frame / reader */}
          <div className="h-64 rounded-xl bg-slate-100 border border-slate-200/80 p-6 flex flex-col justify-center items-center text-center space-y-2">
            <FileCheck className="w-10 h-10 text-emerald-600" />
            <h5 className="text-xs font-bold text-slate-800">
              Verified Document Embedded
            </h5>
            <p className="text-[11px] text-slate-500 max-w-sm">
              Trainees will be able to view and scroll through this standard operating procedure within the integrated course viewer.
            </p>
          </div>
        </div>
      ) : (
        <div className="p-8 bg-white border border-dashed border-slate-200 rounded-xl flex flex-col items-center justify-center text-center space-y-2">
          <FileText className="w-8 h-8 text-slate-300" />
          <h5 className="text-xs font-semibold text-slate-700">No document uploaded yet</h5>
          <p className="text-[11px] text-slate-400 max-w-sm">
            Click &quot;Upload PDF / DOC&quot; above to attach an official document to this lesson.
          </p>
        </div>
      )}
    </div>
  );
};
