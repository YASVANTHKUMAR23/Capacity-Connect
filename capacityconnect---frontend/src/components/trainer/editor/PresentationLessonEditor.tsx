import React, { useState, useRef } from 'react';
import {
  Upload,
  Presentation,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  FileText,
  Download,
} from 'lucide-react';

interface PresentationLessonEditorProps {
  presentationFileName?: string;
  presentationUrl?: string;
  slidesCount?: number;
  onPresentationChange: (fileName: string, url: string, count: number) => void;
  showToast: (msg: string) => void;
}

export const PresentationLessonEditor: React.FC<PresentationLessonEditorProps> = ({
  presentationFileName = 'Cyclone_Steering_Flows.pptx',
  presentationUrl,
  slidesCount = 14,
  onPresentationChange,
  showToast,
}) => {
  const [currentSlide, setCurrentSlide] = useState(1);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.match(/\.(ppt|pptx)$/i)) {
      showToast('Please select a valid presentation file (.ppt or .pptx).');
      return;
    }

    setUploadProgress(15);
    const interval = setInterval(() => {
      setUploadProgress((prev) => {
        if (prev === null) return null;
        if (prev >= 100) {
          clearInterval(interval);
          const objectUrl = URL.createObjectURL(file);
          onPresentationChange(file.name, objectUrl, 12);
          showToast(`Presentation "${file.name}" uploaded successfully.`);
          return null;
        }
        return prev + 35;
      });
    }, 150);
  };

  return (
    <div className="w-full bg-slate-50 border border-slate-200/90 rounded-2xl p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
            <Presentation className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-slate-900">
              Presentation Slide Deck
            </h3>
            <p className="text-[11px] text-slate-500">
              Upload PowerPoint (.pptx, .ppt) deck for interactive slide navigation.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>Upload PPTX</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".ppt,.pptx,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation"
          className="hidden"
          onChange={handleFileSelect}
        />
      </div>

      {uploadProgress !== null && (
        <div className="p-3 bg-white border border-blue-200 rounded-xl space-y-1.5">
          <div className="flex justify-between text-xs font-semibold text-blue-700">
            <span>Uploading slides...</span>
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

      {/* Slide Canvas Viewer */}
      <div className="aspect-[16/10] bg-white rounded-xl border border-slate-200/90 shadow-2xs p-6 flex flex-col justify-between relative overflow-hidden">
        {/* Slide Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
              SLIDE {currentSlide} / {slidesCount}
            </span>
            <span className="text-xs font-bold text-slate-800 truncate max-w-sm">
              {presentationFileName}
            </span>
          </div>
          <span className="text-[11px] text-slate-400 font-medium">IMD Training Directorate</span>
        </div>

        {/* Slide Presentation Body Simulation */}
        <div className="my-auto py-4 text-center space-y-3">
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">
            {currentSlide === 1
              ? 'Multi-Model Consensus & Steering Flow Analysis'
              : currentSlide === 2
              ? 'Deep-Layer Wind Shear & Vorticity Equations'
              : currentSlide === 3
              ? 'Dvorak Intensity T-Number Curves'
              : `Operational Meteorological Protocols - Slide ${currentSlide}`}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
            {currentSlide === 1
              ? 'Analysis of 500 hPa subtropical ridge position controlling storm transit vectors across the Bay of Bengal and Arabian Sea basin.'
              : currentSlide === 2
              ? 'Comparison of high-resolution numerical weather prediction guidance against radar Doppler radial velocity fields.'
              : 'Standardized operational procedures for emergency warning bulleting and forecast cone construction.'}
          </p>
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-slate-50 border border-slate-200/80 rounded-full text-[11px] text-slate-500 font-medium">
            <span>Verified Lecture Slide</span>
          </div>
        </div>

        {/* Slide Navigation Bottom Bar */}
        <div className="flex items-center justify-between pt-3 border-t border-slate-100">
          <button
            type="button"
            disabled={currentSlide <= 1}
            onClick={() => setCurrentSlide((prev) => Math.max(1, prev - 1))}
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Previous</span>
          </button>

          <span className="text-xs font-semibold text-slate-500">
            Slide {currentSlide} of {slidesCount}
          </span>

          <button
            type="button"
            disabled={currentSlide >= slidesCount}
            onClick={() => setCurrentSlide((prev) => Math.min(slidesCount, prev + 1))}
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer"
          >
            <span>Next</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
