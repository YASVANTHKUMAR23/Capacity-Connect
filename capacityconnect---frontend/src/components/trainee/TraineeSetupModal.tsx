import React, { useState, useEffect, useRef } from 'react';
import { useTraineeData } from '../../context/TraineeDataContext';
import {
  Upload,
  CheckCircle2,
  Clock,
  X,
  Plus,
  ArrowRight,
  ArrowLeft,
  FileText,
  User,
  Award,
  HelpCircle,
  TrendingUp,
  Loader2,
} from 'lucide-react';
import { Footer } from '../Footer';
import { traineeApi, OnboardingDiagnostic } from '../../services/traineeApi';
import { DigiLockerStepPanel } from './DigiLockerStepPanel';

interface TraineeSetupModalProps {
  onComplete: () => void;
  onSignOut: () => void;
  showToast: (msg: string) => void;
}

export const TraineeSetupModal: React.FC<TraineeSetupModalProps> = ({
  onComplete,
  onSignOut,
  showToast,
}) => {
  const { profile, refreshTraineeData, uploadedEvidence, addEvidence } = useTraineeData();
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4>(1);
  const [isLoadingSetup, setIsLoadingSetup] = useState(true);
  const [location, setLocation] = useState('');
  const [phone, setPhone] = useState('');

  // Step 1: Profile form state
  const [isSavingStep1, setIsSavingStep1] = useState(false);
  const [isStartingDiagnostic, setIsStartingDiagnostic] = useState(false);
  const [isNavigatingBack, setIsNavigatingBack] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);
  const [highestQualification, setHighestQualification] = useState(
    ''
  );
  const [degreeSpecialization, setDegreeSpecialization] = useState('');
  const [academicBackground, setAcademicBackground] = useState('');
  const [workExperience, setWorkExperience] = useState(
    ''
  );
  const [previousLearningExp, setPreviousLearningExp] = useState('');
  const [learningGoals, setLearningGoals] = useState('');
  const [preferredSubjects, setPreferredSubjects] = useState<string[]>([]);
  const [newPreferredSubject, setNewPreferredSubject] = useState('');
  const [isAddingPreferredSubject, setIsAddingPreferredSubject] = useState(false);
  const [interests, setInterests] = useState<string[]>([]);
  const [skills, setSkills] = useState<string[]>([]);
  const [newInterest, setNewInterest] = useState('');
  const [isAddingInterest, setIsAddingInterest] = useState(false);
  const [newSkill, setNewSkill] = useState('');
  const [isAddingSkill, setIsAddingSkill] = useState(false);

  // Step 2: Certificate evidence upload state
  const [isUploading, setIsUploading] = useState(false);

  // Step 3: Pre-assessment state
  const [diagnostic, setDiagnostic] = useState<OnboardingDiagnostic | null>(null);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [assessmentStartedAt, setAssessmentStartedAt] = useState<string | null>(null);
  const [results, setResults] = useState<NonNullable<OnboardingDiagnostic['results']> | null>(null);
  const [timeLeftSeconds, setTimeLeftSeconds] = useState(20 * 60);
  const [isSavingAnswer, setIsSavingAnswer] = useState(false);
  const [isSubmittingAssessment, setIsSubmittingAssessment] = useState(false);
  const [autoSubmitAttempted, setAutoSubmitAttempted] = useState(false);
  const diagRemainingAtSyncRef = useRef<number | null>(null);
  const diagSyncedAtMsRef = useRef<number>(Date.now());

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const state = await traineeApi.getOnboardingState();
        if (!active) return;
        const savedProfile = state.profile;
        setHighestQualification(savedProfile.qualifications?.[0]?.degree || '');
        setDegreeSpecialization((savedProfile as any).degreeSpecialization || '');
        setAcademicBackground((savedProfile as any).academicBackground || '');
        setWorkExperience(savedProfile.workExperience?.[0]?.role || savedProfile.workExperience?.[0]?.organization || '');
        setPreviousLearningExp((savedProfile as any).previousLearningExp || '');
        setLearningGoals((savedProfile as any).learningGoals || '');
        setPreferredSubjects(Array.isArray((savedProfile as any).preferredSubjects) ? (savedProfile as any).preferredSubjects : []);
        setLocation(savedProfile.location || '');
        setPhone(savedProfile.phone || '');
        setInterests(savedProfile.interests || []);
        setSkills(savedProfile.skills || []);
        setCurrentStep(Math.max(1, Math.min(4, state.step || 1)) as 1 | 2 | 3 | 4);
        if (state.step >= 3 || state.assessmentSubmitted) {
          if (!state.assessmentSubmitted) await traineeApi.startOnboardingPreassessment();
          const paper = await traineeApi.getOnboardingPreassessment();
          if (!active) return;
          setDiagnostic(paper);
          setAssessmentStartedAt(paper.startedAt);
          if (typeof paper.remainingSeconds === 'number') {
            diagRemainingAtSyncRef.current = Math.max(0, paper.remainingSeconds);
            diagSyncedAtMsRef.current = Date.now();
            setTimeLeftSeconds(Math.max(0, paper.remainingSeconds));
          }
          const savedAnswers = Object.fromEntries((paper.answers || []).filter((answer) => answer.optionId).map((answer) => [answer.questionId, answer.optionId as string]));
          setAnswers(savedAnswers);
          const nextQuestion = paper.questions.findIndex((question) => !savedAnswers[question.id]);
          setQuestionIndex(nextQuestion === -1 ? Math.max(0, paper.questions.length - 1) : nextQuestion);
          setResults(paper.results || state.results || null);
        }
      } catch (error: any) {
        if (active) showToast(error?.message || 'Unable to load your saved onboarding details.');
      } finally {
        if (active) setIsLoadingSetup(false);
      }
    })();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (currentStep !== 3 || !assessmentStartedAt || !diagnostic) return;
    const interval = setInterval(() => {
      if (diagRemainingAtSyncRef.current !== null) {
        const elapsedSinceSync = Math.floor((Date.now() - diagSyncedAtMsRef.current) / 1000);
        setTimeLeftSeconds(Math.max(0, diagRemainingAtSyncRef.current - elapsedSinceSync));
      } else {
        const elapsed = Math.floor((Date.now() - new Date(assessmentStartedAt).getTime()) / 1000);
        setTimeLeftSeconds(Math.max(0, diagnostic.timeLimitMinutes * 60 - elapsed));
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [assessmentStartedAt, currentStep, diagnostic]);

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const handleAddInterest = () => {
    if (newInterest.trim()) {
      setInterests((prev) => [...prev, newInterest.trim()]);
      setNewInterest('');
      setIsAddingInterest(false);
    }
  };

  const handleAddSkill = () => {
    if (newSkill.trim()) {
      setSkills((prev) => [...prev, newSkill.trim()]);
      setNewSkill('');
      setIsAddingSkill(false);
    }
  };

  const handleAddPreferredSubject = () => {
    if (newPreferredSubject.trim()) {
      setPreferredSubjects((prev) =>
        prev.some((s) => s.toLowerCase() === newPreferredSubject.trim().toLowerCase())
          ? prev
          : [...prev, newPreferredSubject.trim()],
      );
      setNewPreferredSubject('');
      setIsAddingPreferredSubject(false);
    }
  };

  const handleStep1Continue = async () => {
    if (isSavingStep1) return;
    setIsSavingStep1(true);
    try {
      await traineeApi.saveOnboardingProfile({
        qualification: highestQualification,
        degreeSpecialization,
        academicBackground,
        location,
        phone,
        workExperience,
        previousLearningExp,
        learningGoals,
        preferredSubjects,
        interests,
        skills,
      } as any);
      await refreshTraineeData();
      setCurrentStep(2);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error: any) {
      showToast(error?.message || 'Unable to save your profile.');
    } finally {
      setIsSavingStep1(false);
    }
  };

  const handleStep2Continue = async () => {
    if (isStartingDiagnostic) return;
    setIsStartingDiagnostic(true);
    try {
      await traineeApi.startOnboardingPreassessment();
      const paper = await traineeApi.getOnboardingPreassessment();
      setDiagnostic(paper);
      setAssessmentStartedAt(paper.startedAt);
      if (typeof paper.remainingSeconds === 'number') {
        diagRemainingAtSyncRef.current = Math.max(0, paper.remainingSeconds);
        diagSyncedAtMsRef.current = Date.now();
        setTimeLeftSeconds(Math.max(0, paper.remainingSeconds));
      }
      const savedAnswers = Object.fromEntries((paper.answers || []).filter((answer) => answer.optionId).map((answer) => [answer.questionId, answer.optionId as string]));
      setAnswers(savedAnswers);
      const nextQuestion = paper.questions.findIndex((question) => !savedAnswers[question.id]);
      setQuestionIndex(nextQuestion === -1 ? Math.max(0, paper.questions.length - 1) : nextQuestion);
      setCurrentStep(3);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error: any) {
      showToast(error?.message || 'Unable to start the diagnostic assessment.');
    } finally {
      setIsStartingDiagnostic(false);
    }
  };

  const handleStepChange = async (step: 1 | 2 | 3 | 4) => {
    if (isNavigatingBack) return;
    setIsNavigatingBack(true);
    try {
      await traineeApi.saveOnboardingStep(step);
      setCurrentStep(step);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error: any) {
      showToast(error?.message || 'Unable to save your onboarding progress.');
    } finally {
      setIsNavigatingBack(false);
    }
  };

  const handleSelectOption = async (questionId: string, optionId: string) => {
    setIsSavingAnswer(true);
    try {
      const saved = await traineeApi.saveOnboardingAnswer(questionId, optionId);
      setAnswers((current) => ({ ...current, [questionId]: optionId }));
      if (!assessmentStartedAt) setAssessmentStartedAt(saved.startedAt);
    } catch (error: any) {
      showToast(error?.message || 'Unable to save your answer.');
    } finally {
      setIsSavingAnswer(false);
    }
  };

  const submitAssessment = async (allowUnanswered = false) => {
    const questions = diagnostic?.questions || [];
    if (!allowUnanswered && questions.some((item) => !answers[item.id])) {
      showToast('Answer all 10 questions before submitting.');
      return;
    }
    setIsSubmittingAssessment(true);
    try {
      const savedResults = await traineeApi.submitOnboardingPreassessment();
      setResults(savedResults);
      setCurrentStep(4);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error: any) {
      showToast(error?.message || 'Unable to submit your assessment.');
    } finally {
      setIsSubmittingAssessment(false);
    }
  };

  const handleAssessmentNext = async () => {
    const questions = diagnostic?.questions || [];
    const question = questions[questionIndex];
    if (!question || !answers[question.id]) {
      showToast('Choose an answer before continuing.');
      return;
    }
    if (questionIndex < questions.length - 1) {
      setQuestionIndex((index) => index + 1);
      return;
    }
    await submitAssessment(timeLeftSeconds === 0);
  };

  useEffect(() => {
    if (currentStep === 3 && timeLeftSeconds === 0 && diagnostic && !results && !isSubmittingAssessment && !autoSubmitAttempted) {
      setAutoSubmitAttempted(true);
      void submitAssessment(true);
    }
  }, [autoSubmitAttempted, currentStep, diagnostic, isSubmittingAssessment, results, timeLeftSeconds]);

  const handleComplete = async () => {
    if (isCompleting) return;
    setIsCompleting(true);
    try {
      await traineeApi.completeOnboarding();
      onComplete();
    } catch (error: any) {
      showToast(error?.message || 'Unable to complete onboarding.');
    } finally {
      setIsCompleting(false);
    }
  };

  const handleCertificateUpload = async (file?: File) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      showToast('File exceeds the 10 MB maximum upload limit.');
      return;
    }
    setIsUploading(true);
    try {
      await addEvidence(file, 'Not provided', '');
      setIsUploading(false);
      showToast('Certificate stored securely and queued for review.');
    } catch (error: any) {
      setIsUploading(false);
      showToast(error?.message || 'Unable to upload certificate.');
    }
  };

  if (isLoadingSetup) {
    return <div className="min-h-screen grid place-items-center bg-slate-50 text-sm font-medium text-slate-600">Loading your saved onboarding details…</div>;
  }

  return (
    <div className="min-h-screen bg-[#fafbfc] text-slate-900 flex flex-col justify-between selection:bg-slate-900 selection:text-white font-sans antialiased">
      {/* Top Header matching Authentication Design */}
      <header className="w-full max-w-7xl mx-auto px-6 sm:px-10 lg:px-12 pt-8 sm:pt-10 flex items-center justify-between select-none">
        <div className="flex items-center gap-3 font-bold text-[17px] tracking-tight text-slate-900">
          <img src="/Capacity_connect_Logo.png" alt="Capacity Connect" className="h-10 w-10 object-contain shrink-0" />
          <span>Capacity Connect</span>
        </div>

        <div className="flex items-center gap-2 text-sm text-slate-500">
          <span>
            Signed in as <strong className="font-semibold text-slate-800">{profile.name || profile.email || 'Trainee'}</strong>
          </span>
          <span className="text-slate-300">·</span>
          <button
            type="button"
            onClick={onSignOut}
            className="text-blue-600 hover:text-blue-700 font-medium hover:underline focus:outline-hidden transition-colors cursor-pointer"
          >
            Sign out
          </button>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 flex flex-col items-center justify-center px-4 py-8 sm:py-12">
        <div className="w-full max-w-[680px] mx-auto">
          {/* Stepper Progress Bar */}
          <div className="w-full mb-8">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Step {currentStep} of 4
              </span>
              <span className="text-xs font-medium text-slate-500">
                {currentStep === 1 && 'Profile Details'}
                {currentStep === 2 && 'Certificate Verification'}
                {currentStep === 3 && 'Diagnostic Assessment'}
                {currentStep === 4 && 'Competency Results'}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2.5 mb-2.5">
              <div
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  currentStep >= 1 ? 'bg-[#1f5eff]' : 'bg-slate-200'
                }`}
              />
              <div
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  currentStep >= 2 ? 'bg-[#1f5eff]' : 'bg-slate-200'
                }`}
              />
              <div
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  currentStep >= 3 ? 'bg-[#1f5eff]' : 'bg-slate-200'
                }`}
              />
              <div
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  currentStep >= 4 ? 'bg-[#1f5eff]' : 'bg-slate-200'
                }`}
              />
            </div>
            <div className="grid grid-cols-4 text-xs font-medium text-slate-400">
              <span className={currentStep === 1 ? 'text-slate-900 font-semibold' : ''}>
                1. Profile
              </span>
              <span className={currentStep === 2 ? 'text-slate-900 font-semibold' : ''}>
                2. Certificates
              </span>
              <span className={currentStep === 3 ? 'text-slate-900 font-semibold' : ''}>
                3. Pre-assessment
              </span>
              <span className={currentStep === 4 ? 'text-slate-900 font-semibold' : ''}>
                4. Results
              </span>
            </div>
          </div>

          {/* STEP 1: Tell us about yourself (01-profile-details) */}
          {currentStep === 1 && (
            <div className="animate-in fade-in duration-200">
              {/* Icon */}
              <div className="w-10 h-10 rounded-lg border border-slate-200/90 bg-white flex items-center justify-center text-slate-800 shadow-xs mb-6">
                <User className="w-4 h-4 stroke-[1.8]" />
              </div>

              {/* Title block */}
              <div className="mb-6">
                <h1 className="text-[30px] sm:text-[32px] font-bold text-slate-900 tracking-tight leading-tight">
                  Tell us about yourself
                </h1>
                <p className="text-[15px] text-slate-500 mt-2 font-normal leading-relaxed">
                  Your account is registered. Complete your profile details to unlock the learning portal.
                </p>
              </div>

              {/* Account Info Card (from sign up) */}
              <div className="border border-slate-200/90 rounded-xl bg-white shadow-xs overflow-hidden mb-6 divide-y divide-slate-100">
                <div className="flex items-center justify-between px-4 py-3 text-sm">
                  <span className="text-slate-500">Account</span>
                  <span className="font-medium text-slate-900">{profile.name}</span>
                </div>
                <div className="flex items-center justify-between px-4 py-3 text-sm">
                  <span className="text-slate-500">Email</span>
                  <span className="font-medium text-slate-900">{profile.email}</span>
                </div>
                <div className="flex items-center justify-between px-4 py-3 text-sm">
                  <span className="text-slate-500">Station / Office</span>
                  <span className="font-medium text-slate-900">{profile.location || 'Add your station or office below'}</span>
                </div>
              </div>

              {/* Form fields */}
              <div className="space-y-4 mb-6">
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1.5">Contact number (optional)</label>
                  <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Your contact number" className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 text-sm placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 transition-all shadow-xs" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1.5">Station / Office</label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Your station or office"
                    required
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 text-sm placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 transition-all shadow-xs"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1.5">
                    Highest qualification
                  </label>
                  <input
                    type="text"
                    value={highestQualification}
                    onChange={(e) => setHighestQualification(e.target.value)}
                    placeholder="e.g. M.Sc Meteorology, University of Pune"
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 text-sm placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 transition-all shadow-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1.5">
                      Degree / specialization
                    </label>
                    <input
                      type="text"
                      value={degreeSpecialization}
                      onChange={(e) => setDegreeSpecialization(e.target.value)}
                      placeholder="e.g. Atmospheric Physics"
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 text-sm placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 transition-all shadow-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1.5">
                      Academic background
                    </label>
                    <input
                      type="text"
                      value={academicBackground}
                      onChange={(e) => setAcademicBackground(e.target.value)}
                      placeholder="e.g. Physics, Mathematics & Earth Sciences"
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 text-sm placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 transition-all shadow-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1.5">
                    Work experience
                  </label>
                  <input
                    type="text"
                    value={workExperience}
                    onChange={(e) => setWorkExperience(e.target.value)}
                    placeholder="e.g. Scientist B, Regional Met Centre · 6 years"
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 text-sm placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 transition-all shadow-xs"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1.5">
                    Previous learning experience (optional)
                  </label>
                  <input
                    type="text"
                    value={previousLearningExp}
                    onChange={(e) => setPreviousLearningExp(e.target.value)}
                    placeholder="e.g. Completed basic synoptic chart interpretation workshop"
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 text-sm placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 transition-all shadow-xs"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1.5">
                    Learning goals
                  </label>
                  <input
                    type="text"
                    value={learningGoals}
                    onChange={(e) => setLearningGoals(e.target.value)}
                    placeholder="e.g. Master Doppler radar diagnostics and cyclone nowcasting"
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 text-sm placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 transition-all shadow-xs"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1.5">
                    Preferred learning subjects
                  </label>
                  <div className="flex flex-wrap gap-2 items-center">
                    {preferredSubjects.map((item, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-indigo-600 text-white shadow-2xs"
                      >
                        <span>{item}</span>
                        <button
                          type="button"
                          onClick={() => setPreferredSubjects(preferredSubjects.filter((_, i) => i !== idx))}
                          className="text-indigo-200 hover:text-white transition-colors"
                          aria-label={`Remove subject ${item}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                    {isAddingPreferredSubject ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={newPreferredSubject}
                          onChange={(e) => setNewPreferredSubject(e.target.value)}
                          placeholder="Subject name"
                          autoFocus
                          onKeyDown={(e) => e.key === 'Enter' && handleAddPreferredSubject()}
                          className="px-3 py-1 bg-white border border-slate-300 rounded-full text-xs text-slate-900 focus:outline-hidden focus:border-blue-600 w-36 shadow-2xs"
                        />
                        <button
                          type="button"
                          onClick={handleAddPreferredSubject}
                          className="text-xs bg-[#1f5eff] text-white px-2.5 py-1 rounded-full font-medium hover:bg-blue-700"
                        >
                          Add
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setIsAddingPreferredSubject(true)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium text-slate-700 bg-white border border-slate-200/90 hover:bg-slate-50 hover:border-slate-300 transition-colors cursor-pointer shadow-2xs"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add subject</span>
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1.5">
                    Interests
                  </label>
                  <div className="flex flex-wrap gap-2 items-center">
                    {interests.map((item, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-[#1f5eff] text-white shadow-2xs"
                      >
                        <span>{item}</span>
                        <button
                          type="button"
                          onClick={() => setInterests(interests.filter((_, i) => i !== idx))}
                          className="text-slate-400 hover:text-white transition-colors"
                          aria-label={`Remove interest ${item}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                    {isAddingInterest ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={newInterest}
                          onChange={(e) => setNewInterest(e.target.value)}
                          placeholder="Interest name"
                          autoFocus
                          onKeyDown={(e) => e.key === 'Enter' && handleAddInterest()}
                          className="px-3 py-1 bg-white border border-slate-300 rounded-full text-xs text-slate-900 focus:outline-hidden focus:border-blue-600 w-32 shadow-2xs"
                        />
                        <button
                          type="button"
                          onClick={handleAddInterest}
                          className="text-xs bg-[#1f5eff] text-white px-2.5 py-1 rounded-full font-medium hover:bg-blue-700"
                        >
                          Add
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setIsAddingInterest(true)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium text-slate-700 bg-white border border-slate-200/90 hover:bg-slate-50 hover:border-slate-300 transition-colors cursor-pointer shadow-2xs"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add</span>
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1.5">
                    Skills
                  </label>
                  <div className="flex flex-wrap gap-2 items-center">
                    {skills.map((item, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-[#1f5eff] text-white shadow-2xs"
                      >
                        <span>{item}</span>
                        <button
                          type="button"
                          onClick={() => setSkills(skills.filter((_, i) => i !== idx))}
                          className="text-slate-400 hover:text-white transition-colors"
                          aria-label={`Remove skill ${item}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                    {isAddingSkill ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={newSkill}
                          onChange={(e) => setNewSkill(e.target.value)}
                          placeholder="Skill name"
                          autoFocus
                          onKeyDown={(e) => e.key === 'Enter' && handleAddSkill()}
                          className="px-3 py-1 bg-white border border-slate-300 rounded-full text-xs text-slate-900 focus:outline-hidden focus:border-blue-600 w-32 shadow-2xs"
                        />
                        <button
                          type="button"
                          onClick={handleAddSkill}
                          className="text-xs bg-[#1f5eff] text-white px-2.5 py-1 rounded-full font-medium hover:bg-blue-700"
                        >
                          Add
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setIsAddingSkill(true)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium text-slate-700 bg-white border border-slate-200/90 hover:bg-slate-50 hover:border-slate-300 transition-colors cursor-pointer shadow-2xs"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Submit button */}
              <div className="pt-4">
                <button
                  type="button"
                  disabled={isSavingStep1}
                  onClick={() => void handleStep1Continue()}
                  className="w-full bg-[#1f5eff] hover:bg-blue-700 active:bg-blue-800 disabled:opacity-60 text-white py-3 rounded-lg font-medium text-sm transition-all shadow-xs cursor-pointer flex items-center justify-center gap-2"
                >
                  {isSavingStep1 ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Saving profile...</span>
                    </>
                  ) : (
                    <>
                      <span>Continue</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: Add your certificates (02-certificates) */}
          {currentStep === 2 && (
            <div className="animate-in fade-in duration-200">
              {/* Icon */}
              <div className="w-10 h-10 rounded-lg border border-slate-200/90 bg-white flex items-center justify-center text-slate-800 shadow-xs mb-6">
                <Award className="w-4 h-4 stroke-[1.8]" />
              </div>

              {/* Title block */}
              <div className="mb-6">
                <h1 className="text-[30px] sm:text-[32px] font-bold text-slate-900 tracking-tight leading-tight">
                  Add your certificates
                </h1>
                <p className="text-[15px] text-slate-500 mt-2 font-normal leading-relaxed">
                  Upload certificates as evidence. They are verified against MoES and IMD-linked training providers.
                </p>
              </div>

              {/* Upload Dropzone */}
              <div
                className="relative border-2 border-dashed border-slate-300 hover:border-slate-400 bg-white hover:bg-slate-50/70 rounded-xl p-7 text-center cursor-pointer transition-all shadow-xs mb-6 group"
              >
                <input type="file" accept="application/pdf,image/png,image/jpeg" className="absolute inset-0 h-full w-full cursor-pointer opacity-0" onChange={(event) => void handleCertificateUpload(event.target.files?.[0])} />
                <div className="w-10 h-10 mx-auto rounded-lg bg-slate-100/90 border border-slate-200/80 flex items-center justify-center text-slate-700 group-hover:scale-105 transition-transform mb-2.5">
                  <Upload className="w-5 h-5 stroke-[1.8]" />
                </div>
                <p className="text-sm font-semibold text-slate-900">
                  {isUploading ? 'Uploading certificate securely…' : 'Choose a certificate to upload'}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  PDF, PNG, or JPG, up to 10 MB each. Verification is pending until reviewed.
                </p>
              </div>

              {/* Uploaded items list */}
              <div className="border border-slate-200/90 rounded-xl bg-white shadow-xs overflow-hidden mb-6 divide-y divide-slate-100">
                <div className="px-4 py-2.5 bg-slate-50/80 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Uploaded certificates ({uploadedEvidence.length})
                </div>
                {uploadedEvidence.map((item) => (
                  <div key={item.id} className="flex items-center justify-between px-4 py-3.5 text-sm">
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 shrink-0 mt-0.5">
                        <FileText className="w-4 h-4 stroke-[1.8]" />
                      </div>
                      <div>
                        <p className="font-medium text-slate-900 text-sm">{item.fileName}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {item.provider} · {item.year}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`px-2.5 py-0.5 text-xs font-medium rounded-full ${
                        item.evidenceCheck === 'Verified'
                          ? 'bg-[#e7f7ee] text-[#15803d]'
                          : item.evidenceCheck === 'Pending'
                          ? 'bg-[#fff1e0] text-[#b45309]'
                          : 'bg-[#fde8ea] text-[#b91c1c]'
                      }`}
                    >
                      {item.evidenceCheck}
                    </span>
                  </div>
                ))}
              </div>

              {/* DigiLocker OIDC & Certificate Verification */}
              <DigiLockerStepPanel
                latestEvidenceId={uploadedEvidence[0]?.id}
                showToast={showToast}
                onVerificationUpdated={() => void refreshTraineeData()}
              />

              {/* Navigation buttons */}
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={isNavigatingBack || isStartingDiagnostic}
                  onClick={() => void handleStepChange(1)}
                  className="w-1/3 bg-white hover:bg-slate-50 active:bg-slate-100 disabled:opacity-60 text-slate-900 border border-slate-200/90 py-3 rounded-lg font-medium text-sm transition-all shadow-xs cursor-pointer text-center flex items-center justify-center gap-1.5"
                >
                  {isNavigatingBack ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Back'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleStep2Continue()}
                  disabled={isUploading || isStartingDiagnostic}
                  className="w-2/3 bg-[#1f5eff] hover:bg-blue-700 active:bg-blue-800 disabled:opacity-60 text-white py-3 rounded-lg font-medium text-sm transition-all shadow-xs cursor-pointer text-center flex items-center justify-center gap-2"
                >
                  {isStartingDiagnostic ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Starting diagnostic...</span>
                    </>
                  ) : (
                    <>
                      <span>Continue</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: Pre-assessment (03-pre-assessment) */}
          {currentStep === 3 && (
            <div className="animate-in fade-in duration-200">
              {/* Icon */}
              <div className="w-10 h-10 rounded-lg border border-slate-200/90 bg-white flex items-center justify-center text-slate-800 shadow-xs mb-6">
                <HelpCircle className="w-4 h-4 stroke-[1.8]" />
              </div>

              {/* Title block */}
              <div className="mb-6">
                <div className="flex items-center justify-between gap-3 mb-2">
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Question {diagnostic ? questionIndex + 1 : 0} of {diagnostic?.questions.length || 10}
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
                    <Clock className="w-3.5 h-3.5 text-slate-500" />
                    <span>{timeLeftSeconds === 0 ? 'Time expired · submitting saved answers' : `${formatTimer(timeLeftSeconds)} left`}</span>
                  </span>
                </div>
                <h1 className="text-[30px] sm:text-[32px] font-bold text-slate-900 tracking-tight leading-tight">
                  Pre-assessment
                </h1>
                <p className="text-[15px] text-slate-500 mt-2 font-normal leading-relaxed">
                  This diagnostic quiz maps your baseline competency to recommend personalized courses.
                </p>
              </div>

              {/* Progress bar */}
              <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden mb-6">
                <div className="bg-[#1f5eff] h-1.5 rounded-full transition-all duration-300" style={{ width: `${diagnostic?.questions.length ? ((questionIndex + 1) / diagnostic.questions.length) * 100 : 0}%` }} />
              </div>

              {/* Question container */}
              <div className="border border-slate-200/90 rounded-xl bg-white shadow-xs p-5 sm:p-6 mb-6">
                {diagnostic?.questions[questionIndex] ? <>
                  <p className="text-base font-semibold text-slate-900 mb-4 leading-snug">
                    {diagnostic.questions[questionIndex].prompt}
                  </p>

                  <div className="space-y-2.5">
                  {diagnostic.questions[questionIndex].options.map((option, idx) => {
                    const isSelected = answers[diagnostic.questions[questionIndex].id] === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        disabled={isSavingAnswer || isSubmittingAssessment}
                        onClick={() => void handleSelectOption(diagnostic.questions[questionIndex].id, option.id)}
                        className={`w-full p-3.5 sm:p-4 rounded-lg text-left text-sm font-medium transition-all flex items-center gap-3.5 cursor-pointer border ${
                          isSelected
                            ? 'bg-slate-50/80 border-slate-900 text-slate-900 ring-1 ring-slate-900 shadow-xs'
                            : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700 hover:bg-slate-50/50'
                        }`}
                      >
                        <span
                          className={`w-4.5 h-4.5 rounded-full border flex items-center justify-center shrink-0 ${
                            isSelected
                              ? 'border-slate-900 bg-slate-900 text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {isSelected && (
                            <span className="w-2 h-2 rounded-full bg-white" />
                          )}
                        </span>
                        <span className="flex-1 text-sm">{String.fromCharCode(65 + idx)}) {option.text}</span>
                      </button>
                    );
                  })}
                  </div>
                </> : <p className="text-sm text-amber-700">Assessment questions are loading. Please try again.</p>}
              </div>

              {/* Navigation buttons */}
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => questionIndex > 0 ? setQuestionIndex((index) => index - 1) : void handleStepChange(2)}
                  className="w-1/2 bg-white hover:bg-slate-50 active:bg-slate-100 text-slate-900 border border-slate-200/90 py-3 rounded-lg font-medium text-sm transition-all shadow-xs cursor-pointer text-center"
                >
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() => timeLeftSeconds === 0 ? void submitAssessment(true) : void handleAssessmentNext()}
                  disabled={isSavingAnswer || isSubmittingAssessment || !diagnostic}
                  className="w-1/2 bg-[#1f5eff] hover:bg-blue-700 active:bg-blue-800 disabled:opacity-60 text-white py-3 rounded-lg font-medium text-sm transition-all shadow-xs cursor-pointer text-center flex items-center justify-center gap-2"
                >
                  {isSubmittingAssessment && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{isSubmittingAssessment ? 'Submitting…' : timeLeftSeconds === 0 && autoSubmitAttempted ? 'Retry submission' : questionIndex === (diagnostic?.questions.length || 1) - 1 ? 'Submit assessment' : 'Next'}</span>
                  {!isSubmittingAssessment && <ArrowRight className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          {/* STEP 4: Your starting competency (04-pre-assessment-result) */}
          {currentStep === 4 && (
            <div className="animate-in fade-in duration-200">
              {/* Icon */}
              <div className="w-10 h-10 rounded-lg border border-slate-200/90 bg-white flex items-center justify-center text-slate-800 shadow-xs mb-6">
                <CheckCircle2 className="w-4 h-4 stroke-[1.8] text-green-600" />
              </div>

              {/* Title block */}
              <div className="mb-6">
                <h1 className="text-[30px] sm:text-[32px] font-bold text-slate-900 tracking-tight leading-tight">
                  Your starting competency
                </h1>
                <p className="text-[15px] text-slate-500 mt-2 font-normal leading-relaxed">
                  Diagnostic score: <strong className="font-semibold text-slate-900">{results?.percentage ?? 0}%</strong> · {diagnostic?.questions.length || 10} of {diagnostic?.questions.length || 10} answered. Your baseline and course recommendations are based on your responses.
                </p>
              </div>

              {/* Competency levels card */}
              <div className="border border-slate-200/90 rounded-xl bg-white shadow-xs p-5 sm:p-6 mb-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-sm font-semibold text-slate-900">Baseline Competency Index</h2>
                  <span className="text-xs text-slate-500">{results?.competencies.length || 0} areas assessed</span>
                </div>
                <div className="space-y-4">
                  {(results?.competencies || []).map((item) => (
                    <div key={item.name} className="space-y-1.5">
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-medium text-slate-800">{item.name}</span>
                        <span className="font-semibold text-slate-900">{item.score}%</span>
                      </div>
                      <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                        <div
                          className="bg-[#1f5eff] h-2 rounded-full transition-all duration-500"
                          style={{ width: `${item.score}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Recommended courses card */}
              <div className="border border-slate-200/90 rounded-xl bg-white shadow-xs overflow-hidden mb-6 divide-y divide-slate-100">
                <div className="px-4 py-3 bg-slate-50/80 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Recommended for You
                  </span>
                  <span className="text-xs text-slate-500">Based on diagnostic gaps</span>
                </div>
                {(results?.recommendations || []).map((course) => (
                  <div key={course.id} className="p-4 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{course.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{course.subject} · {course.trainer}</p>
                    </div>
                  </div>
                ))}
                {!results?.recommendations?.length && <p className="p-4 text-sm text-slate-500">No published courses currently match your diagnostic gaps.</p>}
              </div>

              {/* Enter portal button */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => void handleComplete()}
                  disabled={!results || isCompleting}
                  className="w-full bg-[#1f5eff] hover:bg-blue-700 active:bg-blue-800 disabled:opacity-60 text-white py-3.5 rounded-lg font-medium text-sm transition-all shadow-xs cursor-pointer flex items-center justify-center gap-2"
                >
                  {isCompleting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Completing setup...</span>
                    </>
                  ) : (
                    <>
                      <span>Complete profile & enter portal</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Footer matching Authentication Pages */}
      <Footer />
    </div>
  );
};
