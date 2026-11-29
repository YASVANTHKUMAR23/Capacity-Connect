import React, { useState, useRef } from 'react';
import {
  Upload,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize2,
  Video,
  FileCheck,
  RotateCcw,
  Sparkles,
} from 'lucide-react';

interface VideoLessonEditorProps {
  videoUrl?: string;
  videoDuration?: string;
  onVideoChange: (url: string, duration?: string) => void;
  showToast: (msg: string) => void;
}

export const VideoLessonEditor: React.FC<VideoLessonEditorProps> = ({
  videoUrl,
  videoDuration,
  onVideoChange,
  showToast,
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('video/')) {
      showToast('Please select a valid video file (MP4, WebM, etc.).');
      return;
    }

    // Simulate real upload progress
    setUploadProgress(10);
    const interval = setInterval(() => {
      setUploadProgress((prev) => {
        if (prev === null) return null;
        if (prev >= 100) {
          clearInterval(interval);
          const objectUrl = URL.createObjectURL(file);
          onVideoChange(objectUrl, `${Math.round(file.size / (1024 * 1024) * 2)} mins`);
          showToast(`Video "${file.name}" uploaded successfully.`);
          return null;
        }
        return prev + 30;
      });
    }, 150);
  };

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (isPlaying) {
      videoRef.current.pause();
      setIsPlaying(false);
    } else {
      videoRef.current.play();
      setIsPlaying(true);
    }
  };

  const toggleMute = () => {
    if (!videoRef.current) return;
    videoRef.current.muted = !isMuted;
    setIsMuted(!isMuted);
  };

  const handleFullscreen = () => {
    if (!videoRef.current) return;
    if (videoRef.current.requestFullscreen) {
      videoRef.current.requestFullscreen();
    }
  };

  return (
    <div className="w-full bg-slate-50 border border-slate-200/90 rounded-2xl p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center">
            <Video className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-slate-900">
              Video Lesson Asset & Player
            </h3>
            <p className="text-[11px] text-slate-500">
              Upload MP4 or WebM operational simulation video for this lesson.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>Upload Video</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="video/mp4,video/webm,video/ogg"
          className="hidden"
          onChange={handleFileSelect}
        />
      </div>

      {uploadProgress !== null && (
        <div className="p-3 bg-white border border-blue-200 rounded-xl space-y-1.5">
          <div className="flex justify-between text-xs font-semibold text-blue-700">
            <span>Uploading operational video...</span>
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

      {/* Video Player Preview */}
      <div className="relative aspect-video rounded-xl bg-slate-900 overflow-hidden shadow-inner flex items-center justify-center">
        {videoUrl ? (
          <>
            <video
              ref={videoRef}
              src={videoUrl}
              className="w-full h-full object-contain"
              onEnded={() => setIsPlaying(false)}
            />
            {/* Custom Control Overlay */}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-3 flex items-center justify-between text-white text-xs">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={togglePlay}
                  className="p-1 hover:text-blue-400 cursor-pointer"
                  title={isPlaying ? 'Pause' : 'Play'}
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-white" />}
                </button>
                <button
                  type="button"
                  onClick={toggleMute}
                  className="p-1 hover:text-blue-400 cursor-pointer"
                  title={isMuted ? 'Unmute' : 'Mute'}
                >
                  {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <span className="text-[11px] text-slate-300">
                  {videoDuration || 'Operational Video'}
                </span>
              </div>
              <button
                type="button"
                onClick={handleFullscreen}
                className="p-1 hover:text-blue-400 cursor-pointer"
                title="Fullscreen"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>
          </>
        ) : (
          <div className="text-center space-y-2 p-6">
            <div className="w-12 h-12 rounded-full bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
              <Video className="w-6 h-6" />
            </div>
            <p className="text-xs font-medium text-slate-300">No video selected yet</p>
            <p className="text-[11px] text-slate-500 max-w-sm">
              Click &quot;Upload Video&quot; above to select an MP4 Doppler recording or operational briefing video.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
