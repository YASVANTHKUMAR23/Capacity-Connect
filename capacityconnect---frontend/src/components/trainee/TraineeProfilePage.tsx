import React, { useEffect, useState } from 'react';
import { useTraineeData } from '../../context/TraineeDataContext';
import { TraineeTab } from '../../types';
import { X, Plus, Trash2 } from 'lucide-react';
import { ProfileSkeleton } from '../common/Skeleton';

interface TraineeProfilePageProps {
  onSelectTab: (tab: TraineeTab) => void;
  showToast: (msg: string) => void;
}

function getInitials(name?: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '—';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const TraineeProfilePage: React.FC<TraineeProfilePageProps> = ({
  showToast,
}) => {
  const { profile, updateProfile, isLoading } = useTraineeData();
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editField, setEditField] = useState<
    'general' | 'qualifications' | 'experience' | 'skills' | 'interests'
  >('general');
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Editable modal states loaded from actual profile (zero hardcoded defaults)
  const [editedName, setEditedName] = useState('');
  const [editedLocation, setEditedLocation] = useState('');
  const [editedPhone, setEditedPhone] = useState('');
  const [editedQuals, setEditedQuals] = useState<
    { id?: string; degree: string; institution: string; year: string }[]
  >([]);
  const [editedExp, setEditedExp] = useState<
    { id?: string; role: string; organization: string; duration: string }[]
  >([]);
  const [editedSkills, setEditedSkills] = useState<string[]>([]);
  const [newSkillInput, setNewSkillInput] = useState('');
  const [editedInterests, setEditedInterests] = useState<string[]>([]);
  const [newInterestInput, setNewInterestInput] = useState('');

  useEffect(() => {
    if (editModalOpen) {
      setFormError(null);
      setEditedName(profile.name || '');
      setEditedLocation(profile.location || '');
      setEditedPhone(profile.phone || '');
      setEditedQuals(
        (profile.qualifications || []).map((q) => ({
          id: q.id,
          degree: q.degree || '',
          institution: q.institution || '',
          year: q.year || '',
        })),
      );
      setEditedExp(
        (profile.workExperience || []).map((w) => ({
          id: w.id,
          role: w.role || '',
          organization: w.organization || '',
          duration: w.duration || '',
        })),
      );
      setEditedSkills([...(profile.skills || [])]);
      setEditedInterests([...(profile.interests || [])]);
      setNewSkillInput('');
      setNewInterestInput('');
    }
  }, [editModalOpen, profile]);

  const handleSave = async () => {
    setFormError(null);
    let payload: Record<string, unknown> = {};

    if (editField === 'general') {
      if (!editedName.trim()) {
        setFormError('Full name is required.');
        return;
      }
      if (editedPhone.trim() && !/^[0-9+\-\s()]{7,20}$/.test(editedPhone.trim())) {
        setFormError('Please enter a valid contact phone number (7–20 digits/characters).');
        return;
      }
      payload = {
        name: editedName.trim(),
        location: editedLocation.trim(),
        phone: editedPhone.trim(),
      };
    } else if (editField === 'qualifications') {
      const maxYr = new Date().getFullYear() + 5;
      for (const q of editedQuals) {
        if (!q.degree.trim()) {
          setFormError('Each qualification requires a degree title.');
          return;
        }
        if (q.year.trim()) {
          const yNum = Number(q.year.trim());
          if (!/^\d{4}$/.test(q.year.trim()) || yNum < 1950 || yNum > maxYr) {
            setFormError(`Year "${q.year}" must be a valid 4-digit year (1950–${maxYr}).`);
            return;
          }
        }
      }
      payload = {
        qualifications: editedQuals.map((q) => ({
          ...(q.id ? { id: q.id } : {}),
          degree: q.degree.trim(),
          institution: q.institution.trim(),
          year: q.year.trim(),
        })),
      };
    } else if (editField === 'experience') {
      for (const w of editedExp) {
        if (!w.role.trim() || !w.organization.trim()) {
          setFormError('Each experience entry requires both role and organization.');
          return;
        }
      }
      payload = {
        workExperience: editedExp.map((w) => ({
          ...(w.id ? { id: w.id } : {}),
          role: w.role.trim(),
          organization: w.organization.trim(),
          duration: w.duration.trim(),
        })),
      };
    } else if (editField === 'skills') {
      payload = { skills: editedSkills };
    } else if (editField === 'interests') {
      payload = { interests: editedInterests };
    }

    setIsSaving(true);
    try {
      await updateProfile(payload);
      setEditModalOpen(false);
      showToast('Profile details updated successfully');
    } catch (error: any) {
      setFormError(error?.message || 'Unable to save profile details.');
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return <ProfileSkeleton />;
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#1c2333] tracking-tight">
            My profile
          </h1>
          <p className="text-xs sm:text-sm text-[#5b6478] mt-1">
            Your details used for competency mapping
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditField('general');
            setEditModalOpen(true);
          }}
          className="h-10 px-5 rounded-xl bg-[#1f5eff] hover:bg-blue-600 text-white font-semibold text-xs sm:text-sm transition-all shadow-xs cursor-pointer"
        >
          Edit profile
        </button>
      </div>

      {/* Identity Card */}
      <div className="p-6 rounded-[14px] bg-white border border-[#e6e9f2] shadow-2xs flex items-center gap-4">
        <div className="w-14 h-14 rounded-full bg-[#e8efff] text-[#1d4ed8] font-bold text-lg flex items-center justify-center shrink-0">
          {getInitials(profile.name)}
        </div>
        <div>
          <h2 className="text-lg font-bold text-[#1c2333]">
            {profile.name || 'Not provided'}
          </h2>
          <p className="text-xs sm:text-sm text-[#5b6478] mt-0.5">
            {profile.email || 'Not provided'} · {profile.location || 'Not provided'} ·{' '}
            {profile.role || 'Trainee'}
            {profile.phone ? ` · ${profile.phone}` : ''}
          </p>
        </div>
      </div>

      {/* Grid of details */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Qualifications */}
        <div className="p-6 rounded-[14px] bg-white border border-[#e6e9f2] shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#1c2333]">Qualifications</h3>
            <button
              type="button"
              onClick={() => {
                setEditField('qualifications');
                setEditModalOpen(true);
              }}
              className="text-xs font-semibold text-[#1f5eff] hover:underline cursor-pointer"
            >
              Edit
            </button>
          </div>

          <div className="space-y-3 pt-1">
            {profile.qualifications.length === 0 ? (
              <p className="text-xs text-[#5b6478]">Not provided</p>
            ) : (
              profile.qualifications.map((q, idx) => (
                <div
                  key={q.id || idx}
                  className="border-b border-slate-100 last:border-none pb-3 last:pb-0"
                >
                  <p className="text-xs sm:text-sm font-bold text-[#1c2333]">
                    {q.degree || 'Not provided'}
                  </p>
                  <p className="text-xs text-[#5b6478] mt-0.5">
                    {q.institution || 'Institution not provided'}
                    {q.year ? ` · ${q.year}` : ''}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Work experience */}
        <div className="p-6 rounded-[14px] bg-white border border-[#e6e9f2] shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#1c2333]">Work experience</h3>
            <button
              type="button"
              onClick={() => {
                setEditField('experience');
                setEditModalOpen(true);
              }}
              className="text-xs font-semibold text-[#1f5eff] hover:underline cursor-pointer"
            >
              Edit
            </button>
          </div>

          <div className="space-y-3 pt-1">
            {profile.workExperience.length === 0 ? (
              <p className="text-xs text-[#5b6478]">Not provided</p>
            ) : (
              profile.workExperience.map((w, idx) => (
                <div
                  key={w.id || idx}
                  className="border-b border-slate-100 last:border-none pb-3 last:pb-0"
                >
                  <p className="text-xs sm:text-sm font-bold text-[#1c2333]">
                    {w.role || 'Not provided'}
                  </p>
                  <p className="text-xs text-[#5b6478] mt-0.5">
                    {w.organization || 'Not provided'}
                    {w.duration ? ` · ${w.duration}` : ''}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Interests */}
        <div className="p-6 rounded-[14px] bg-white border border-[#e6e9f2] shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#1c2333]">Interests</h3>
            <button
              type="button"
              onClick={() => {
                setEditField('interests');
                setEditModalOpen(true);
              }}
              className="text-xs font-semibold text-[#1f5eff] hover:underline cursor-pointer"
            >
              Edit
            </button>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            {profile.interests.length === 0 ? (
              <span className="text-xs text-[#5b6478]">Not provided</span>
            ) : (
              profile.interests.map((item, idx) => (
                <span
                  key={idx}
                  className="px-3 py-1 rounded-full text-xs font-semibold bg-[#e8efff] text-[#1d4ed8]"
                >
                  {item}
                </span>
              ))
            )}
          </div>
        </div>

        {/* Skills */}
        <div className="p-6 rounded-[14px] bg-white border border-[#e6e9f2] shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#1c2333]">Skills</h3>
            <button
              type="button"
              onClick={() => {
                setEditField('skills');
                setEditModalOpen(true);
              }}
              className="text-xs font-semibold text-[#1f5eff] hover:underline cursor-pointer"
            >
              Edit
            </button>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            {profile.skills.length === 0 ? (
              <span className="text-xs text-[#5b6478]">Not provided</span>
            ) : (
              profile.skills.map((item, idx) => (
                <span
                  key={idx}
                  className="px-3 py-1 rounded-full text-xs font-semibold bg-[#e8efff] text-[#1d4ed8]"
                >
                  {item}
                </span>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Edit Modal */}
      {editModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 max-h-[85vh] flex flex-col animate-in zoom-in-95 duration-150">
            <div className="flex items-start justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-[#1c2333]">
                {editField === 'general' && 'Edit Profile Details'}
                {editField === 'qualifications' && 'Edit Qualifications'}
                {editField === 'experience' && 'Edit Work Experience'}
                {editField === 'skills' && 'Edit Skills'}
                {editField === 'interests' && 'Edit Interests'}
              </h3>
              <button
                type="button"
                onClick={() => setEditModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="mt-3 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                {formError}
              </div>
            )}

            <div className="mt-4 space-y-3 text-xs sm:text-sm overflow-y-auto pr-1">
              {editField === 'general' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-[#1c2333] mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      value={editedName}
                      onChange={(e) => setEditedName(e.target.value)}
                      placeholder="Enter your full name"
                      className="w-full p-2.5 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#1c2333] mb-1">
                      Posting / Station Location
                    </label>
                    <input
                      type="text"
                      value={editedLocation}
                      onChange={(e) => setEditedLocation(e.target.value)}
                      placeholder="Enter your posting or station"
                      className="w-full p-2.5 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#1c2333] mb-1">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      value={editedPhone}
                      onChange={(e) => setEditedPhone(e.target.value)}
                      placeholder="e.g. +91 9876543210"
                      className="w-full p-2.5 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                </>
              )}

              {editField === 'qualifications' && (
                <div className="space-y-3">
                  {editedQuals.map((q, idx) => (
                    <div key={q.id || idx} className="p-3 rounded-xl border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-[#5b6478]">
                          Qualification #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditedQuals((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-rose-600 hover:text-rose-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <input
                        type="text"
                        value={q.degree}
                        onChange={(e) =>
                          setEditedQuals((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, degree: e.target.value } : item)),
                          )
                        }
                        placeholder="Degree (required)"
                        className="w-full p-2 rounded-lg border border-slate-200 text-xs"
                      />
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={q.institution}
                          onChange={(e) =>
                            setEditedQuals((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, institution: e.target.value } : item,
                              ),
                            )
                          }
                          placeholder="Institution"
                          className="col-span-2 p-2 rounded-lg border border-slate-200 text-xs"
                        />
                        <input
                          type="text"
                          value={q.year}
                          onChange={(e) =>
                            setEditedQuals((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, year: e.target.value } : item)),
                            )
                          }
                          placeholder="Year (YYYY)"
                          className="p-2 rounded-lg border border-slate-200 text-xs"
                        />
                      </div>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setEditedQuals((prev) => [...prev, { degree: '', institution: '', year: '' }])
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1f5eff] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add qualification</span>
                  </button>
                </div>
              )}

              {editField === 'experience' && (
                <div className="space-y-3">
                  {editedExp.map((w, idx) => (
                    <div key={w.id || idx} className="p-3 rounded-xl border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-[#5b6478]">
                          Experience #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditedExp((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-rose-600 hover:text-rose-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <input
                        type="text"
                        value={w.role}
                        onChange={(e) =>
                          setEditedExp((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, role: e.target.value } : item)),
                          )
                        }
                        placeholder="Role (required)"
                        className="w-full p-2 rounded-lg border border-slate-200 text-xs"
                      />
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={w.organization}
                          onChange={(e) =>
                            setEditedExp((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, organization: e.target.value } : item,
                              ),
                            )
                          }
                          placeholder="Organization (required)"
                          className="col-span-2 p-2 rounded-lg border border-slate-200 text-xs"
                        />
                        <input
                          type="text"
                          value={w.duration}
                          onChange={(e) =>
                            setEditedExp((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, duration: e.target.value } : item,
                              ),
                            )
                          }
                          placeholder="Duration"
                          className="p-2 rounded-lg border border-slate-200 text-xs"
                        />
                      </div>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setEditedExp((prev) => [...prev, { role: '', organization: '', duration: '' }])
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1f5eff] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add work experience</span>
                  </button>
                </div>
              )}

              {editField === 'skills' && (
                <div className="space-y-3">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newSkillInput}
                      onChange={(e) => setNewSkillInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const val = newSkillInput.trim();
                          if (val && !editedSkills.some((s) => s.toLowerCase() === val.toLowerCase())) {
                            setEditedSkills((prev) => [...prev, val]);
                            setNewSkillInput('');
                          }
                        }
                      }}
                      placeholder="Add a skill..."
                      className="flex-1 p-2 rounded-xl border border-slate-200 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const val = newSkillInput.trim();
                        if (val && !editedSkills.some((s) => s.toLowerCase() === val.toLowerCase())) {
                          setEditedSkills((prev) => [...prev, val]);
                          setNewSkillInput('');
                        }
                      }}
                      className="px-3 py-2 rounded-xl bg-[#1f5eff] text-white text-xs font-semibold cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {editedSkills.map((sk) => (
                      <span
                        key={sk}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#e8efff] text-[#1d4ed8] text-xs font-semibold"
                      >
                        <span>{sk}</span>
                        <button
                          type="button"
                          onClick={() => setEditedSkills((prev) => prev.filter((s) => s !== sk))}
                          className="cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {editField === 'interests' && (
                <div className="space-y-3">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newInterestInput}
                      onChange={(e) => setNewInterestInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const val = newInterestInput.trim();
                          if (
                            val &&
                            !editedInterests.some((s) => s.toLowerCase() === val.toLowerCase())
                          ) {
                            setEditedInterests((prev) => [...prev, val]);
                            setNewInterestInput('');
                          }
                        }
                      }}
                      placeholder="Add an interest..."
                      className="flex-1 p-2 rounded-xl border border-slate-200 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const val = newInterestInput.trim();
                        if (
                          val &&
                          !editedInterests.some((s) => s.toLowerCase() === val.toLowerCase())
                        ) {
                          setEditedInterests((prev) => [...prev, val]);
                          setNewInterestInput('');
                        }
                      }}
                      className="px-3 py-2 rounded-xl bg-[#1f5eff] text-white text-xs font-semibold cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {editedInterests.map((item) => (
                      <span
                        key={item}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#e8efff] text-[#1d4ed8] text-xs font-semibold"
                      >
                        <span>{item}</span>
                        <button
                          type="button"
                          onClick={() => setEditedInterests((prev) => prev.filter((s) => s !== item))}
                          className="cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6 pt-3 border-t border-slate-100 flex justify-end gap-2.5">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setEditModalOpen(false)}
                className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => void handleSave()}
                className="px-5 py-2 bg-[#1f5eff] hover:bg-blue-600 disabled:opacity-60 text-white text-xs font-semibold rounded-xl shadow-xs cursor-pointer"
              >
                {isSaving ? 'Saving...' : 'Save changes'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
