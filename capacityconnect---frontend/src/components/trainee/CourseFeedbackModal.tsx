import React, { useState } from 'react';
import { Loader2, Star, X } from 'lucide-react';
import { traineeApi } from '../../services/traineeApi';

interface CourseFeedbackModalProps {
  isOpen: boolean;
  courseId: string;
  courseTitle: string;
  trainerName?: string;
  feedbackSource: 'COURSE_ENROLLMENT' | 'TRAINER_LIBRARY';
  subtitle?: string;
  onClose: () => void;
  onSubmitted?: () => void;
  showToast: (msg: string) => void;
}

export const CourseFeedbackModal: React.FC<CourseFeedbackModalProps> = ({
  isOpen,
  courseId,
  courseTitle,
  trainerName,
  feedbackSource,
  subtitle,
  onClose,
  onSubmitted,
  showToast,
}) => {
  const [teachingClarity, setTeachingClarity] = useState<number | null>(null);
  const [subjectExplanation, setSubjectExplanation] = useState<number | null>(null);
  const [practicalExplanation, setPracticalExplanation] = useState<number | null>(null);
  const [doubtClarification, setDoubtClarification] = useState<number | null>(null);
  const [overallRating, setOverallRating] = useState<number | null>(null);
  const [comment, setComment] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const allRatingsSelected =
    teachingClarity !== null &&
    subjectExplanation !== null &&
    practicalExplanation !== null &&
    doubtClarification !== null &&
    overallRating !== null;

  const renderStars = (value: number | null, onChange: (v: number) => void) => (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          onClick={() => {
            onChange(star);
            setValidationError(null);
          }}
          className="p-0.5 transition-transform hover:scale-110 cursor-pointer"
          aria-label={`Rate ${star} out of 5`}
        >
          <Star
            className={`w-4 h-4 sm:w-5 sm:h-5 ${
              value !== null && star <= value ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
            }`}
          />
        </button>
      ))}
    </div>
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !courseId) return;
    if (!allRatingsSelected) {
      setValidationError('Please select a 1–5 rating for all five feedback criteria before submitting.');
      return;
    }
    setValidationError(null);
    setIsSubmitting(true);
    try {
      await traineeApi.submitCourseFeedback(
        courseId,
        overallRating,
        {
          teachingClarity,
          subjectExplanation,
          practicalExplanation,
          doubtClarification,
        },
        comment.trim(),
        feedbackSource,
      );
      showToast('Thank you! Your trainer & course feedback has been recorded.');
      onSubmitted?.();
      onClose();
    } catch (err: any) {
      showToast(err?.message || 'Unable to submit feedback.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6">
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h3 className="text-base font-bold text-slate-900">Trainer & Course Feedback</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {courseTitle}
              {trainerName ? ` · ${trainerName}` : ''}
            </p>
            {subtitle && (
              <p className="text-[11px] text-blue-700 bg-blue-50 border border-blue-100 rounded-lg px-2.5 py-1 mt-2">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {validationError && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
              {validationError}
            </div>
          )}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-4">
              <span className="text-xs sm:text-sm font-medium text-slate-800">
                1. Trainer teaching clarity
              </span>
              {renderStars(teachingClarity, setTeachingClarity)}
            </div>

            <div className="flex items-center justify-between gap-4">
              <span className="text-xs sm:text-sm font-medium text-slate-800">
                2. Subject explanation
              </span>
              {renderStars(subjectExplanation, setSubjectExplanation)}
            </div>

            <div className="flex items-center justify-between gap-4">
              <span className="text-xs sm:text-sm font-medium text-slate-800">
                3. Practical explanation
              </span>
              {renderStars(practicalExplanation, setPracticalExplanation)}
            </div>

            <div className="flex items-center justify-between gap-4">
              <span className="text-xs sm:text-sm font-medium text-slate-800">
                4. Doubt clarification
              </span>
              {renderStars(doubtClarification, setDoubtClarification)}
            </div>

            <div className="flex items-center justify-between gap-4 pt-2 border-t border-slate-100">
              <span className="text-xs sm:text-sm font-bold text-slate-900">
                5. Overall trainer rating
              </span>
              {renderStars(overallRating, setOverallRating)}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Optional written comment
            </label>
            <textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share what helped you most or areas where explanations can be improved..."
              className="w-full p-3 rounded-xl border border-slate-200 text-xs sm:text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Later
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !allRatingsSelected}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1f5eff] hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold rounded-xl shadow-xs cursor-pointer"
            >
              {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isSubmitting ? 'Submitting...' : 'Submit Feedback'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
