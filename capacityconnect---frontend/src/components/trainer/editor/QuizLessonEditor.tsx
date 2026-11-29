import React, { useState } from 'react';
import {
  Plus,
  Trash2,
  Copy,
  CheckCircle2,
  HelpCircle,
  Award,
  Clock,
  Sparkles,
  Check,
  ChevronDown,
} from 'lucide-react';

export interface QuizQuestionItem {
  id: string;
  type: 'mcq' | 'multiple' | 'true_false' | 'fill_blank' | 'short_answer';
  prompt: string;
  options: string[];
  correctAnswers: number[]; // indices of correct options
  expectedText?: string;
  explanation: string;
  marks: number;
}

export interface QuizLessonConfig {
  title: string;
  instructions: string;
  passingMarks: number;
  timeLimitMins: number;
  randomize: boolean;
  questions: QuizQuestionItem[];
}

interface QuizLessonEditorProps {
  config: QuizLessonConfig;
  onChange: (config: QuizLessonConfig) => void;
  showToast: (msg: string) => void;
}

export const QuizLessonEditor: React.FC<QuizLessonEditorProps> = ({
  config,
  onChange,
  showToast,
}) => {
  const [activeQuestionId, setActiveQuestionId] = useState<string>(
    config.questions[0]?.id || ''
  );

  const totalMarks = config.questions.reduce((sum, q) => sum + (q.marks || 5), 0);

  const updateConfig = (updates: Partial<QuizLessonConfig>) => {
    onChange({ ...config, ...updates });
  };

  const updateQuestion = (qId: string, updates: Partial<QuizQuestionItem>) => {
    const nextQuestions = config.questions.map((q) =>
      q.id === qId ? { ...q, ...updates } : q
    );
    updateConfig({ questions: nextQuestions });
  };

  const addQuestion = (type: QuizQuestionItem['type'] = 'mcq') => {
    const newQ: QuizQuestionItem = {
      id: `q-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      type,
      prompt: 'New Question Prompt: Which meteorological parameter...',
      options:
        type === 'true_false'
          ? ['True', 'False']
          : ['Option A (Observation)', 'Option B (Forecast)', 'Option C (Model)', 'Option D (Climatology)'],
      correctAnswers: [0],
      explanation: 'Explanation for correct answer rationale.',
      marks: 5,
    };
    updateConfig({ questions: [...config.questions, newQ] });
    setActiveQuestionId(newQ.id);
    showToast('Added new question to quiz.');
  };

  const duplicateQuestion = (qId: string) => {
    const q = config.questions.find((x) => x.id === qId);
    if (!q) return;
    const dup: QuizQuestionItem = {
      ...q,
      id: `q-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      prompt: `${q.prompt} (Copy)`,
    };
    updateConfig({ questions: [...config.questions, dup] });
    setActiveQuestionId(dup.id);
    showToast('Question duplicated.');
  };

  const deleteQuestion = (qId: string) => {
    if (config.questions.length <= 1) {
      showToast('Quiz must have at least one question.');
      return;
    }
    const filtered = config.questions.filter((q) => q.id !== qId);
    updateConfig({ questions: filtered });
    if (activeQuestionId === qId) {
      setActiveQuestionId(filtered[0]?.id || '');
    }
    showToast('Question deleted.');
  };

  return (
    <div className="w-full bg-slate-50 border border-slate-200/90 rounded-2xl p-5 space-y-5 font-sans">
      {/* 1. Quiz Header Settings Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-2xs space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Quiz Configuration & Parameters</h3>
            <p className="text-[11px] text-slate-500">
              Set grading rules, pass percentage, and timing parameters.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="px-3 py-1 bg-blue-50 border border-blue-200 rounded-lg text-xs font-bold text-blue-700">
              Total: {totalMarks} Marks
            </div>
            <div className="px-3 py-1 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-bold text-emerald-700">
              {config.questions.length} Questions
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block text-slate-500 font-semibold mb-1">Passing Marks</label>
            <input
              type="number"
              value={config.passingMarks}
              onChange={(e) => updateConfig({ passingMarks: parseInt(e.target.value) || 0 })}
              className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-semibold text-slate-800"
            />
          </div>
          <div>
            <label className="block text-slate-500 font-semibold mb-1">Time Limit (Mins)</label>
            <input
              type="number"
              value={config.timeLimitMins}
              onChange={(e) => updateConfig({ timeLimitMins: parseInt(e.target.value) || 0 })}
              className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-semibold text-slate-800"
            />
          </div>
          <div className="sm:col-span-2 flex items-center justify-between pt-5">
            <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700 select-none">
              <input
                type="checkbox"
                checked={config.randomize}
                onChange={(e) => updateConfig({ randomize: e.target.checked })}
                className="rounded text-blue-600 focus:ring-0 w-4 h-4 cursor-pointer"
              />
              <span>Randomize question order for each trainee</span>
            </label>
          </div>
        </div>
      </div>

      {/* 2. Questions Manager: Left list + Right active question editor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Questions Navigation List */}
        <div className="lg:col-span-4 bg-white p-3.5 rounded-xl border border-slate-200/90 shadow-2xs space-y-2">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <span className="text-xs font-bold text-slate-800">Questions List</span>
            <button
              type="button"
              onClick={() => addQuestion('mcq')}
              className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-semibold flex items-center gap-1 cursor-pointer shadow-2xs"
            >
              <Plus className="w-3 h-3" />
              <span>Add Q</span>
            </button>
          </div>

          <div className="space-y-1.5 max-h-[420px] overflow-y-auto">
            {config.questions.map((q, idx) => {
              const isActive = q.id === activeQuestionId;
              return (
                <div
                  key={q.id}
                  onClick={() => setActiveQuestionId(q.id)}
                  className={`p-2.5 rounded-lg border text-xs cursor-pointer flex items-center justify-between transition-all ${
                    isActive
                      ? 'bg-blue-50 border-blue-300 text-blue-900 font-semibold shadow-2xs'
                      : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="min-w-0 flex items-center gap-2">
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                        isActive ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <span className="truncate max-w-[140px]">{q.prompt}</span>
                  </div>
                  <span className="text-[10px] uppercase font-bold text-slate-400">
                    {q.type.replace('_', ' ')}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Active Question Builder */}
        <div className="lg:col-span-8 bg-white p-5 rounded-xl border border-slate-200/90 shadow-2xs space-y-4">
          {(() => {
            const activeQ =
              config.questions.find((q) => q.id === activeQuestionId) || config.questions[0];
            if (!activeQ) return null;

            return (
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-900">
                      Question Editor
                    </span>
                    <select
                      value={activeQ.type}
                      onChange={(e) =>
                        updateQuestion(activeQ.id, {
                          type: e.target.value as any,
                          options:
                            e.target.value === 'true_false'
                              ? ['True', 'False']
                              : ['Option A', 'Option B', 'Option C', 'Option D'],
                        })
                      }
                      className="px-2 py-0.5 bg-slate-50 border border-slate-200 rounded text-xs text-slate-800 font-semibold"
                    >
                      <option value="mcq">Multiple Choice (Single)</option>
                      <option value="multiple">Multiple Select (Checkboxes)</option>
                      <option value="true_false">True / False</option>
                      <option value="fill_blank">Fill in the Blanks</option>
                      <option value="short_answer">Short Answer</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1 text-xs font-semibold text-slate-600">
                      <span>Marks:</span>
                      <input
                        type="number"
                        min="1"
                        max="20"
                        value={activeQ.marks}
                        onChange={(e) =>
                          updateQuestion(activeQ.id, { marks: parseInt(e.target.value) || 1 })
                        }
                        className="w-12 px-1.5 py-0.5 border border-slate-200 rounded text-center bg-slate-50 font-bold"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => duplicateQuestion(activeQ.id)}
                      className="p-1.5 rounded hover:bg-slate-100 text-slate-400 hover:text-slate-700"
                      title="Duplicate Question"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteQuestion(activeQ.id)}
                      className="p-1.5 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600"
                      title="Delete Question"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Prompt textarea */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Question Prompt / Text
                  </label>
                  <textarea
                    rows={2}
                    value={activeQ.prompt}
                    onChange={(e) => updateQuestion(activeQ.id, { prompt: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50/60 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-hidden focus:border-blue-600"
                  />
                </div>

                {/* Options Section */}
                {(activeQ.type === 'mcq' ||
                  activeQ.type === 'multiple' ||
                  activeQ.type === 'true_false') && (
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      Answer Options (Select correct answer below)
                    </label>
                    <div className="space-y-2">
                      {activeQ.options.map((opt, optIdx) => {
                        const isCorrect = activeQ.correctAnswers.includes(optIdx);
                        return (
                          <div
                            key={optIdx}
                            className={`flex items-center gap-2 p-2 rounded-lg border transition-colors ${
                              isCorrect
                                ? 'bg-emerald-50/70 border-emerald-300'
                                : 'bg-white border-slate-200'
                            }`}
                          >
                            <input
                              type={activeQ.type === 'multiple' ? 'checkbox' : 'radio'}
                              name={`correct-${activeQ.id}`}
                              checked={isCorrect}
                              onChange={() => {
                                if (activeQ.type === 'multiple') {
                                  const next = isCorrect
                                    ? activeQ.correctAnswers.filter((i) => i !== optIdx)
                                    : [...activeQ.correctAnswers, optIdx];
                                  updateQuestion(activeQ.id, { correctAnswers: next });
                                } else {
                                  updateQuestion(activeQ.id, { correctAnswers: [optIdx] });
                                }
                              }}
                              className="w-4 h-4 text-emerald-600 focus:ring-0 cursor-pointer"
                            />
                            <input
                              type="text"
                              value={opt}
                              onChange={(e) => {
                                const nextOpts = [...activeQ.options];
                                nextOpts[optIdx] = e.target.value;
                                updateQuestion(activeQ.id, { options: nextOpts });
                              }}
                              className="flex-1 bg-transparent border-0 p-0 text-xs font-medium text-slate-800 focus:outline-hidden"
                            />
                            {isCorrect && (
                              <span className="text-[10px] font-bold text-emerald-700 uppercase pr-1">
                                Correct
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {activeQ.type === 'fill_blank' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Expected Blank Value
                    </label>
                    <input
                      type="text"
                      value={activeQ.expectedText || ''}
                      onChange={(e) => updateQuestion(activeQ.id, { expectedText: e.target.value })}
                      placeholder="e.g. 500 hPa"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                )}

                {activeQ.type === 'short_answer' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Evaluation / Grading Guidance
                    </label>
                    <textarea
                      rows={2}
                      value={activeQ.expectedText || ''}
                      onChange={(e) => updateQuestion(activeQ.id, { expectedText: e.target.value })}
                      placeholder="Key rubrics: Mentions CDO diameter, shear axis, Dvorak pattern curve..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                )}

                {/* Explanation */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Explanation / Solution Rationale
                  </label>
                  <textarea
                    rows={2}
                    value={activeQ.explanation}
                    onChange={(e) => updateQuestion(activeQ.id, { explanation: e.target.value })}
                    placeholder="Shown to trainee during post-quiz review..."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
};
