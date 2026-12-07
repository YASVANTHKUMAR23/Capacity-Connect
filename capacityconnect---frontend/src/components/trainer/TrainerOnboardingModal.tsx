import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, Loader2, Plus, X } from 'lucide-react';
import { Footer } from '../Footer';
import { trainerApi } from '../../services/trainerApi';

interface TrainerOnboardingModalProps {
  onComplete: () => void;
  onSignOut: () => void;
  showToast: (msg: string) => void;
}

export const TrainerOnboardingModal: React.FC<TrainerOnboardingModalProps> = ({
  onComplete,
  onSignOut,
  showToast,
}) => {
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const [trainerName, setTrainerName] = useState('');
  const [trainerEmail, setTrainerEmail] = useState('');
  const [qualification, setQualification] = useState('');
  const [degreeSpecialization, setDegreeSpecialization] = useState('');
  const [yearsExperience, setYearsExperience] = useState<string>('0');
  const [organization, setOrganization] = useState('India Meteorological Department');
  const [designation, setDesignation] = useState('');

  const [subjectExpertise, setSubjectExpertise] = useState<string[]>([]);
  const [newExpertise, setNewExpertise] = useState('');
  const [technicalSkills, setTechnicalSkills] = useState<string[]>([]);
  const [newTechnicalSkill, setNewTechnicalSkill] = useState('');
  const [relevantSkills, setRelevantSkills] = useState<string[]>([]);
  const [newRelevantSkill, setNewRelevantSkill] = useState('');

  const [courseName, setCourseName] = useState('');
  const [courseCategoryId, setCourseCategoryId] = useState('');
  const [categories, setCategories] = useState<{ id: string; name: string; code: string }[]>([]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const state = await trainerApi.getOnboardingState();
        if (!active) return;
        const p = state.profile;
        setTrainerName(p.name || '');
        setTrainerEmail(p.email || '');
        setQualification(p.qualifications?.[0]?.degree || '');
        setDegreeSpecialization(p.degreeSpecialization || p.specialization || '');
        setYearsExperience(String(p.yearsExperience ?? 0));
        setOrganization(p.organization || 'India Meteorological Department');
        setDesignation(p.designation || p.roleTitle || '');
        setSubjectExpertise(Array.isArray(p.subjectExpertise) ? p.subjectExpertise : []);
        setTechnicalSkills(Array.isArray(p.technicalSkills) ? p.technicalSkills : []);
        setRelevantSkills(Array.isArray(p.relevantSkills) ? p.relevantSkills : []);
        setCourseName(p.primaryCourseName || '');
        setCategories(state.categories || []);
        setCourseCategoryId(
          p.primaryCourseCategoryId || state.categories?.[0]?.id || '',
        );
      } catch (err: any) {
        if (active) showToast(err?.message || 'Unable to load trainer onboarding details.');
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [showToast]);

  const addChip = (
    value: string,
    list: string[],
    setList: React.Dispatch<React.SetStateAction<string[]>>,
    clearInput: () => void,
  ) => {
    const clean = value.trim();
    if (!clean) return;
    if (!list.some((item) => item.toLowerCase() === clean.toLowerCase())) {
      setList([...list, clean]);
    }
    clearInput();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    if (!qualification.trim() || !degreeSpecialization.trim() || !organization.trim() || !designation.trim()) {
      showToast('Please complete all required professional information fields.');
      return;
    }
    if (subjectExpertise.length === 0) {
      showToast('Please add at least one subject expertise.');
      return;
    }
    if (!courseName.trim() || !courseCategoryId) {
      showToast('Please provide a course name and select a course category.');
      return;
    }

    setIsSaving(true);
    try {
      await trainerApi.saveOnboarding({
        qualification: qualification.trim(),
        degreeSpecialization: degreeSpecialization.trim(),
        yearsExperience: Number(yearsExperience) || 0,
        organization: organization.trim(),
        designation: designation.trim(),
        subjectExpertise,
        technicalSkills,
        relevantSkills,
        courseName: courseName.trim(),
        courseCategoryId,
      });
      showToast('Trainer onboarding saved and competency profile initialized.');
      onComplete();
    } catch (err: any) {
      showToast(err?.message || 'Unable to save trainer onboarding.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#fafbfc] flex flex-col justify-between font-sans text-slate-900">
      <header className="w-full h-16 px-4 sm:px-8 border-b border-slate-200/80 bg-white flex items-center justify-between sticky top-0 z-20">
        <div className="flex items-center space-x-2.5">
          <img src="/Capacity_connect_Logo.png" alt="Capacity Connect" className="h-9 w-9 object-contain" />
          <span className="font-semibold text-base tracking-tight text-slate-900">Capacity Connect</span>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="text-xs sm:text-sm font-medium text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
        >
          Sign out
        </button>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-4 py-10">
        <div className="w-full max-w-[560px] mx-auto">
          <div className="w-10 h-10 rounded-lg border border-slate-200/90 bg-white flex items-center justify-center text-slate-800 shadow-xs mb-5">
            <Award className="w-4 h-4 stroke-[1.8]" />
          </div>

          <div className="mb-6">
            <h1 className="text-[28px] sm:text-[32px] font-bold text-slate-900 tracking-tight leading-tight">
              Trainer Onboarding
            </h1>
            <p className="text-sm text-slate-500 mt-1.5 leading-relaxed">
              Provide your professional background, subject expertise, and primary course subject to enable competency matching.
            </p>
          </div>

          {trainerName && (
            <div className="border border-slate-200/90 rounded-xl bg-white shadow-xs overflow-hidden mb-6 divide-y divide-slate-100">
              <div className="flex items-center justify-between px-4 py-2.5 text-sm">
                <span className="text-slate-500">Trainer</span>
                <span className="font-medium text-slate-900">{trainerName}</span>
              </div>
              <div className="flex items-center justify-between px-4 py-2.5 text-sm">
                <span className="text-slate-500">Email</span>
                <span className="font-medium text-slate-900">{trainerEmail}</span>
              </div>
            </div>
          )}

          {isLoading ? (
            <div className="bg-white border border-slate-200/90 rounded-2xl p-8 flex items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
              <span>Loading trainer profile...</span>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs space-y-5">
              <div className="space-y-4">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Professional Information
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1.5">
                      Educational Qualification
                    </label>
                    <input
                      type="text"
                      required
                      value={qualification}
                      onChange={(e) => setQualification(e.target.value)}
                      placeholder="e.g. Ph.D. in Atmospheric Sciences"
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1.5">
                      Degree / Specialization
                    </label>
                    <input
                      type="text"
                      required
                      value={degreeSpecialization}
                      onChange={(e) => setDegreeSpecialization(e.target.value)}
                      placeholder="e.g. Radar & Tropical Meteorology"
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1.5">
                      Experience (Years)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      required
                      value={yearsExperience}
                      onChange={(e) => setYearsExperience(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1.5">
                      Organization
                    </label>
                    <input
                      type="text"
                      required
                      value={organization}
                      onChange={(e) => setOrganization(e.target.value)}
                      placeholder="e.g. India Meteorological Department"
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1.5">
                      Designation
                    </label>
                    <input
                      type="text"
                      required
                      value={designation}
                      onChange={(e) => setDesignation(e.target.value)}
                      placeholder="e.g. Senior Scientist"
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 space-y-4">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Expertise Information
                </h2>

                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1.5">
                    Subject Expertise
                  </label>
                  <div className="flex gap-2 mb-2">
                    <input
                      type="text"
                      value={newExpertise}
                      onChange={(e) => setNewExpertise(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addChip(newExpertise, subjectExpertise, setSubjectExpertise, () => setNewExpertise(''));
                        }
                      }}
                      placeholder="Add subject expertise (e.g. Doppler Radar Analysis)"
                      className="flex-1 px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-600/30"
                    />
                    <button
                      type="button"
                      onClick={() => addChip(newExpertise, subjectExpertise, setSubjectExpertise, () => setNewExpertise(''))}
                      className="px-3.5 py-2 bg-slate-900 text-white rounded-lg text-xs font-semibold hover:bg-slate-800 cursor-pointer flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {subjectExpertise.map((item) => (
                      <span key={item} className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-[#1f5eff] text-white">
                        <span>{item}</span>
                        <button type="button" onClick={() => setSubjectExpertise(subjectExpertise.filter((x) => x !== item))} className="hover:text-slate-200 cursor-pointer">
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1.5">
                    Technical Skills
                  </label>
                  <div className="flex gap-2 mb-2">
                    <input
                      type="text"
                      value={newTechnicalSkill}
                      onChange={(e) => setNewTechnicalSkill(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addChip(newTechnicalSkill, technicalSkills, setTechnicalSkills, () => setNewTechnicalSkill(''));
                        }
                      }}
                      placeholder="Add technical skill (e.g. WRF Modeling, Python)"
                      className="flex-1 px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-600/30"
                    />
                    <button
                      type="button"
                      onClick={() => addChip(newTechnicalSkill, technicalSkills, setTechnicalSkills, () => setNewTechnicalSkill(''))}
                      className="px-3.5 py-2 bg-slate-100 text-slate-800 rounded-lg text-xs font-semibold hover:bg-slate-200 cursor-pointer flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {technicalSkills.map((item) => (
                      <span key={item} className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-800 border border-slate-200">
                        <span>{item}</span>
                        <button type="button" onClick={() => setTechnicalSkills(technicalSkills.filter((x) => x !== item))} className="text-slate-500 hover:text-slate-800 cursor-pointer">
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1.5">
                    Relevant Professional Skills (Optional)
                  </label>
                  <div className="flex gap-2 mb-2">
                    <input
                      type="text"
                      value={newRelevantSkill}
                      onChange={(e) => setNewRelevantSkill(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addChip(newRelevantSkill, relevantSkills, setRelevantSkills, () => setNewRelevantSkill(''));
                        }
                      }}
                      placeholder="Add professional skill (e.g. Curriculum Facilitation)"
                      className="flex-1 px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-600/30"
                    />
                    <button
                      type="button"
                      onClick={() => addChip(newRelevantSkill, relevantSkills, setRelevantSkills, () => setNewRelevantSkill(''))}
                      className="px-3.5 py-2 bg-slate-100 text-slate-800 rounded-lg text-xs font-semibold hover:bg-slate-200 cursor-pointer flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {relevantSkills.map((item) => (
                      <span key={item} className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200">
                        <span>{item}</span>
                        <button type="button" onClick={() => setRelevantSkills(relevantSkills.filter((x) => x !== item))} className="text-emerald-600 hover:text-emerald-900 cursor-pointer">
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 space-y-4">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Course Information
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1.5">
                      Course Name
                    </label>
                    <input
                      type="text"
                      required
                      value={courseName}
                      onChange={(e) => setCourseName(e.target.value)}
                      placeholder="e.g. Doppler Radar Interpretation"
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1.5">
                      Course Category
                    </label>
                    <select
                      required
                      value={courseCategoryId}
                      onChange={(e) => setCourseCategoryId(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                    >
                      <option value="">Select category</option>
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSaving}
                className="w-full bg-[#1f5eff] hover:bg-blue-700 disabled:opacity-60 text-white py-3 rounded-lg font-semibold text-sm transition-all shadow-xs cursor-pointer flex items-center justify-center gap-2"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Saving onboarding...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Complete Onboarding & Enter Trainer Portal</span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
};
