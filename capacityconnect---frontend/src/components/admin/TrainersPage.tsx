import { AdminConfirmModal } from './AdminConfirmModal';
import React, { useState } from 'react';
import { Search, ChevronDown, SlidersHorizontal, ChevronLeft, ChevronRight, Loader2, Trash2, X, BookOpen, Users, CheckCircle2, User as UserIcon } from 'lucide-react';
import { adminApi } from '../../services/adminApi';
import { useAdminData } from '../../context/AdminDataContext';
import { ScrollDrivenTable } from './ScrollDrivenTable';
import { TableSkeleton } from '../common/Skeleton';
import { useRowActionLoading } from '../../hooks/useRowActionLoading';

interface TrainersPageProps {
  showToast?: (msg: string) => void;
}

export const TrainersPage: React.FC<TrainersPageProps> = ({ showToast }) => {
  const PAGE_SIZE = 20;
  const [currentPage, setCurrentPage] = useState(1);
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    mode: 'status' | 'delete-user';
    id: string;
    title: string;
    message: string;
    checkboxLabel: string;
    confirmLabel: string;
    isDanger?: boolean;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const { trainers, updateTrainer, deleteTrainer, isLoading } = useAdminData();
  const { isRowProcessing, executeRowAction } = useRowActionLoading();
  const [activeTab, setActiveTab] = useState<'All' | 'Active' | 'Inactive'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('All');
  const [divisionFilter, setDivisionFilter] = useState('All');
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [trainerDetail, setTrainerDetail] = useState<any>(null);

  const handleOpenDetails = async (id: string) => {
    setDetailModalOpen(true);
    setDetailLoading(true);
    setDetailError(null);
    setTrainerDetail(null);
    try {
      const detail = await adminApi.getTrainerDetails(id);
      setTrainerDetail(detail);
    } catch (err: any) {
      setDetailError(err?.message || 'Failed to load trainer details.');
    } finally {
      setDetailLoading(false);
    }
  };

  const allCount = trainers.length;
  const activeCount = trainers.filter((t) => t.status === 'Active').length;
  const inactiveCount = trainers.filter((t) => t.status === 'Inactive').length;

  const expertises = Array.from(new Set(trainers.map((t) => t.expertise))).filter(Boolean);

  const filteredTrainers = trainers.filter((t) => {
    if (activeTab !== 'All' && t.status !== activeTab) return false;
    if (
      searchQuery &&
      !t.name.toLowerCase().includes(searchQuery.toLowerCase()) &&
      !t.expertise.toLowerCase().includes(searchQuery.toLowerCase())
    )
      return false;
    if (subjectFilter !== 'All' && t.expertise !== subjectFilter) return false;
    return true;
  });

  const handleToggleTrainerStatus = (id: string, currentStatus: string, trainerName: string) => {
    const nextStatus = currentStatus === 'Active' ? 'Inactive' : 'Active';
    setConfirmModal({
      isOpen: true,
      mode: 'status',
      id,
      title: 'Change Trainer Status?',
      message: `Are you sure you want to change the status of ${trainerName}? An email notification will be sent to this trainer's registered email address.`,
      checkboxLabel: `I confirm ${nextStatus === 'Inactive' ? 'deactivating' : 'activating'} this trainer`,
      confirmLabel: 'Confirm Status Change',
      isDanger: nextStatus === 'Inactive',
      onConfirm: async () => {
        await executeRowAction(id, 'toggle-status', async () => {
          await updateTrainer(id, { status: nextStatus as any });
        });
        showToast?.(
          nextStatus === 'Active'
            ? 'Trainer activated successfully. Activation email accepted by the SMTP server.'
            : 'Trainer deactivated successfully. Deactivation email accepted by the SMTP server.'
        );
      },
    });
  };

  const handleDeleteTrainer = (id: string, trainerName: string, trainerEmail: string) => {
    setConfirmModal({
      isOpen: true,
      mode: 'delete-course',
      id,
      title: 'Delete Trainer?',
      message: `Are you sure you want to delete ${trainerName} (${trainerEmail})? An email notification will be sent to this trainer's registered email address regarding the account deletion.`,
      checkboxLabel: 'I confirm deleting this trainer',
      confirmLabel: 'Confirm Deletion',
      isDanger: true,
      onConfirm: async () => {
        await executeRowAction(id, 'delete', async () => {
          await deleteTrainer(id);
        });
        showToast?.('Trainer deletion completed successfully. Deletion email accepted by the SMTP server.');
      },
    });
  };

  if (isLoading) {
    return (
      <div className="space-y-4 sm:space-y-6">
        <div className="flex justify-between items-center">
          <div className="space-y-1.5">
            <div className="h-7 w-36 bg-slate-200/80 rounded-xl animate-pulse" />
            <div className="h-4 w-52 bg-slate-200/80 rounded-xl animate-pulse" />
          </div>
          <div className="h-9 w-28 bg-slate-200/80 rounded-xl animate-pulse" />
        </div>
        <TableSkeleton rows={6} cols={6} />
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Filter Tabs matching 03-trainers.png (Desktop preserved) */}
      <div className="hidden sm:flex items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('All')}
          className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'All'
              ? 'bg-blue-600 text-white shadow-2xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80'
          }`}
        >
          All <span className="opacity-80 ml-1">{allCount}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('Active')}
          className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'Active'
              ? 'bg-blue-600 text-white shadow-2xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80'
          }`}
        >
          Active <span className="opacity-80 ml-1">{activeCount}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('Inactive')}
          className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'Inactive'
              ? 'bg-blue-600 text-white shadow-2xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80'
          }`}
        >
          Inactive <span className="opacity-80 ml-1">{inactiveCount}</span>
        </button>
      </div>

      {/* Desktop Search and Filters row (hidden sm:flex) */}
      <div className="hidden sm:flex items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search trainers"
            className="w-full pl-9 pr-3.5 py-2 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-600/30 shadow-2xs"
          />
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <select
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="appearance-none bg-white border border-slate-200/90 rounded-xl px-3.5 py-2 pr-8 text-xs font-medium text-slate-700 shadow-2xs focus:outline-hidden cursor-pointer"
            >
              <option value="All">Subject: All</option>
              <option value="Cyclone tracking">Cyclone tracking</option>
              <option value="Numerical models">Numerical models</option>
              <option value="Climate data">Climate data</option>
              <option value="Instrumentation">Instrumentation</option>
              <option value="Radar analysis">Radar analysis</option>
              <option value="Agromet advisory">Agromet advisory</option>
              <option value="Ocean forecasting">Ocean forecasting</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          <div className="relative">
            <select
              value={divisionFilter}
              onChange={(e) => setDivisionFilter(e.target.value)}
              className="appearance-none bg-white border border-slate-200/90 rounded-xl px-3.5 py-2 pr-8 text-xs font-medium text-slate-700 shadow-2xs focus:outline-hidden cursor-pointer"
            >
              <option value="All">Division: All</option>
              <option value="Delhi HQ">Delhi HQ</option>
              <option value="Pune">Pune</option>
              <option value="Chennai">Chennai</option>
              <option value="Kolkata">Kolkata</option>
              <option value="Mumbai">Mumbai</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>
      </div>

      {/* Trainers / Members list Table Card */}
      <div className="w-full max-w-full min-w-0 bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs overflow-hidden">
        {/* Mobile Heading and Search+Filter row strictly matching image_e0a499b4.png */}
        <div className="sm:hidden mb-3">
          <h2 className="font-bold text-slate-900 text-base mb-3">Members list</h2>
          <div className="flex items-center gap-2.5 mb-1">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search"
                className="w-full pl-9 pr-3.5 py-2.5 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-600/30 shadow-2xs"
              />
            </div>
            <button
              type="button"
              className="px-3.5 py-2.5 rounded-xl border border-slate-200/90 bg-white text-xs font-semibold text-slate-700 flex items-center gap-1.5 shadow-2xs shrink-0 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4 text-slate-600" />
              <span>Filter</span>
            </button>
          </div>
        </div>

        {/* Scroll-Driven Table with Mobile Scroll Progress Bar */}
        <ScrollDrivenTable minWidth="min-w-[840px]">
          <table className="w-full text-left text-[13px] min-w-[840px]">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400 font-semibold text-[13px]">
                
                <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[240px]">Client</th>
                <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[200px]">Subject expertise</th>
                <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[120px]">Courses</th>
                <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[120px]">Trainees</th>
                <th className="py-3.5 pl-5 sm:pl-6 pr-2 font-medium whitespace-nowrap">Status</th>
                <th className="py-3.5 pl-2 pr-5 sm:pr-6 font-medium text-center w-20">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTrainers.map((t) => (
                <tr
                  key={t.id}
                  onClick={() => handleOpenDetails(t.id)}
                  className="hover:bg-slate-50/70 transition-colors cursor-pointer"
                >
                  
                  <td className="py-4 px-5 sm:px-6 whitespace-nowrap">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-full bg-blue-100 text-blue-700 font-bold text-[11px] flex items-center justify-center shrink-0">
                        {t.name
                          .split(' ')
                          .map((n) => n[0])
                          .slice(0, 2)
                          .join('')}
                      </div>
                      <div>
                        <div className="font-semibold text-slate-900 text-[13px]">{t.name}</div>
                        <div className="text-slate-400 text-xs font-normal">
                          {t.email}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-4 px-5 sm:px-6 whitespace-nowrap text-slate-700 font-medium text-[13px]">{t.expertise}</td>
                  <td className="py-4 px-5 sm:px-6 whitespace-nowrap text-slate-800 font-semibold tabular-nums text-[13px]">
                    {t.coursesCount}
                  </td>
                  <td className="py-4 px-5 sm:px-6 whitespace-nowrap text-slate-800 font-semibold tabular-nums text-[13px]">
                    {t.traineesCount}
                  </td>
                  <td className="py-4 px-5 sm:px-6 whitespace-nowrap">
                    {(() => {
                      const isUpdating = isRowProcessing(t.id, 'toggle-status');
                      return (
                        <button
                          type="button"
                          disabled={isUpdating}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleTrainerStatus(t.id, t.status, t.name);
                          }}
                          className={`inline-flex items-center gap-1.5 font-semibold text-xs px-2.5 py-1 rounded-full cursor-pointer transition-colors ${
                            isUpdating
                              ? 'opacity-80 cursor-wait bg-slate-100 text-slate-500'
                              : t.status === 'Active'
                              ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                              : 'text-slate-600 bg-slate-100 hover:bg-slate-200'
                          }`}
                          title={isUpdating ? 'Updating trainer status in database...' : 'Click to toggle status in DB'}
                        >
                          {isUpdating ? (
                            <Loader2 className="w-3 h-3 animate-spin text-slate-500" />
                          ) : (
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                t.status === 'Active' ? 'bg-emerald-500' : 'bg-slate-400'
                              }`}
                            />
                          )}
                          <span>{isUpdating ? 'Saving...' : t.status}</span>
                        </button>
                      );
                    })()}
                  </td>
                  <td className='py-4 pl-2 pr-5 sm:pr-6 whitespace-nowrap text-center'>
                        <button
                          type="button"
                          disabled={isRowProcessing(t.id, 'delete')}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteTrainer(t.id, t.name, t.email);
                          }}
                          aria-label={`Delete trainer ${t.name}`}
                          title="Delete trainer"
                          className="ml-2 p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {isRowProcessing(t.id, 'delete') ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-500" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollDrivenTable>

        {/* Mobile Pagination strictly matching image_e0a499b4.png */}
        <div className="sm:hidden flex items-center justify-between pt-4 mt-2 border-t border-slate-100">
          <button
            type="button"
            className="w-9 h-9 rounded-xl border border-slate-200/90 bg-white flex items-center justify-center text-slate-400 hover:text-slate-700 shadow-2xs cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <button
              type="button"
              className="w-8 h-8 rounded-xl bg-slate-950 text-white flex items-center justify-center shadow-xs cursor-pointer"
            >
              1
            </button>
            <button
              type="button"
              className="w-8 h-8 rounded-xl text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
            >
              2
            </button>
            <span className="text-slate-400 px-1">...</span>
            <button
              type="button"
              className="w-8 h-8 rounded-xl text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
            >
              10
            </button>
          </div>
          <button
            type="button"
            className="w-9 h-9 rounded-xl border border-slate-200/90 bg-white flex items-center justify-center text-slate-600 hover:text-slate-900 shadow-2xs cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Desktop Pagination (preserved for non-mobile views) */}
        <div className="hidden sm:flex items-center justify-between pt-5 border-t border-slate-100 text-xs text-slate-500">
          <span>Showing 1-{filteredTrainers.length} of {filteredTrainers.length}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="px-3 py-1.5 border border-slate-200 rounded-xl hover:bg-slate-50 font-medium cursor-pointer"
            >
              Previous
            </button>
            <button
              type="button"
              className="px-3 py-1.5 border border-slate-200 rounded-xl hover:bg-slate-50 font-medium cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      </div>
      {detailModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setDetailModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-5 shadow-xl border border-slate-200 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <UserIcon className="w-5 h-5 text-blue-600" />
                Trainer Details
              </h3>
              <button
                type="button"
                onClick={() => setDetailModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {detailLoading ? (
              <div className="py-12 flex items-center justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
              </div>
            ) : detailError || !trainerDetail ? (
              <div className="py-8 text-center text-sm text-rose-600">
                {detailError || 'Trainer details unavailable.'}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm bg-slate-50 p-4 rounded-xl border border-slate-100">
                  <div>
                    <span className="text-slate-400 block text-xs">Full Name</span>
                    <strong className="text-slate-900">{trainerDetail.name}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-xs">Email</span>
                    <strong className="text-slate-900">{trainerDetail.email}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-xs">Division</span>
                    <strong className="text-slate-900">{trainerDetail.division}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-xs">Specialization</span>
                    <strong className="text-slate-900">{trainerDetail.specialization}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-xs">Role Title</span>
                    <strong className="text-slate-900">{trainerDetail.roleTitle}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-xs">Status</span>
                    <strong className="text-slate-900">{trainerDetail.status}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-xs">Joined Date</span>
                    <strong className="text-slate-900">
                      {new Date(trainerDetail.joinedAt).toLocaleDateString()}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-xs">Last Login</span>
                    <strong className="text-slate-900">
                      {trainerDetail.lastLoginAt
                        ? new Date(trainerDetail.lastLoginAt).toLocaleString()
                        : 'Never'}
                    </strong>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-100 text-center">
                    <BookOpen className="w-4 h-4 text-blue-600 mx-auto mb-1" />
                    <p className="text-lg font-bold text-slate-900">
                      {trainerDetail.summary.totalCourses}
                    </p>
                    <p className="text-[11px] text-slate-500">Assigned Courses</p>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-100 text-center">
                    <Users className="w-4 h-4 text-emerald-600 mx-auto mb-1" />
                    <p className="text-lg font-bold text-slate-900">
                      {trainerDetail.summary.totalTrainees}
                    </p>
                    <p className="text-[11px] text-slate-500">Enrolled Trainees</p>
                  </div>
                  <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-100 text-center">
                    <CheckCircle2 className="w-4 h-4 text-amber-600 mx-auto mb-1" />
                    <p className="text-lg font-bold text-slate-900">
                      {trainerDetail.summary.avgCourseCompletion}%
                    </p>
                    <p className="text-[11px] text-slate-500">Avg Completion</p>
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="text-sm font-semibold text-slate-900">Assigned Courses</h4>
                  {trainerDetail.courses.length === 0 ? (
                    <p className="text-xs text-slate-500 italic py-4 text-center">
                      No courses assigned to this trainer.
                    </p>
                  ) : (
                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-500">
                          <tr>
                            <th className="py-2.5 px-3 font-medium">Course</th>
                            <th className="py-2.5 px-3 font-medium">Category</th>
                            <th className="py-2.5 px-3 font-medium">Trainees</th>
                            <th className="py-2.5 px-3 font-medium">Avg Progress</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {trainerDetail.courses.map((c: any) => (
                            <tr key={c.id}>
                              <td className="py-2.5 px-3 font-medium text-slate-900">{c.title}</td>
                              <td className="py-2.5 px-3 text-slate-600">{c.category}</td>
                              <td className="py-2.5 px-3 text-slate-600">{c.enrolledCount}</td>
                              <td className="py-2.5 px-3">{c.avgCompletion}%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {confirmModal && (
        <AdminConfirmModal
          isOpen={confirmModal.isOpen}
          mode={confirmModal.mode}
          title={confirmModal.title}
          message={confirmModal.message}
          checkboxLabel={confirmModal.checkboxLabel}
          confirmLabel={confirmModal.confirmLabel}
          isDanger={confirmModal.isDanger}
          onConfirm={confirmModal.onConfirm}
          onClose={() => setConfirmModal(null)}
        />
      )}
    </div>
  );
};