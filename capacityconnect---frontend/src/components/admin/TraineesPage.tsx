import { AdminConfirmModal } from './AdminConfirmModal';
import React, { useState } from 'react';
import { Search, ChevronDown, SlidersHorizontal, ChevronLeft, ChevronRight, Loader2, Trash2 } from 'lucide-react';
import { useAdminData } from '../../context/AdminDataContext';
import { ScrollDrivenTable } from './ScrollDrivenTable';
import { TableSkeleton } from '../common/Skeleton';
import { useRowActionLoading } from '../../hooks/useRowActionLoading';

interface TraineesPageProps {
  showToast?: (msg: string) => void;
}

export const TraineesPage: React.FC<TraineesPageProps> = ({ showToast }) => {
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
  const { trainees, updateTrainee, deleteTrainee, isLoading } = useAdminData();
  const { isRowProcessing, executeRowAction } = useRowActionLoading();
  const [activeTab, setActiveTab] = useState<'All' | 'Active' | 'Inactive'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [divisionFilter, setDivisionFilter] = useState('All');
  const [courseFilter, setCourseFilter] = useState('All');

  const nonPendingTrainees = trainees.filter((t) => t.status?.toLowerCase() !== 'pending');
  const allCount = nonPendingTrainees.length;
  const activeCount = nonPendingTrainees.filter((t) => t.status === 'Active').length;
  const inactiveCount = nonPendingTrainees.filter((t) => t.status === 'Inactive').length;

  const filteredTrainees = nonPendingTrainees.filter((t) => {
    if (activeTab !== 'All' && t.status !== activeTab) return false;
    if (
      searchQuery &&
      !t.name.toLowerCase().includes(searchQuery.toLowerCase()) &&
      !t.division.toLowerCase().includes(searchQuery.toLowerCase())
    )
      return false;
    if (divisionFilter !== 'All' && t.division !== divisionFilter) return false;
    return true;
  });

  const handleToggleTraineeStatus = (id: string, currentStatus: string, traineeName: string) => {
    const nextStatus = currentStatus === 'Active' ? 'Inactive' : 'Active';
    setConfirmModal({
      isOpen: true,
      mode: 'status',
      id,
      title: 'Change Trainee Status?',
      message: `Are you sure you want to change the status of ${traineeName}? An email notification will be sent to this trainee's registered email address.`,
      checkboxLabel: `I confirm ${nextStatus === 'Inactive' ? 'deactivating' : 'activating'} this trainee`,
      confirmLabel: 'Confirm Status Change',
      isDanger: nextStatus === 'Inactive',
      onConfirm: async () => {
        await executeRowAction(id, 'toggle-status', async () => {
          await updateTrainee(id, { status: nextStatus as any });
        });
        showToast?.(
          nextStatus === 'Active'
            ? 'Trainee activated and email accepted by SMTP.'
            : 'Trainee deactivated and email accepted by SMTP.'
        );
      },
    });
  };

  const handleDeleteTrainee = (id: string, traineeName: string) => {
    setConfirmModal({
      isOpen: true,
      mode: 'delete-course',
      id,
      title: 'Delete Trainee?',
      message: `Are you sure you want to delete ${traineeName}? An email notification will be sent to this trainee's registered email address regarding the account deletion.`,
      checkboxLabel: 'I confirm deleting this trainee',
      confirmLabel: 'Confirm Deletion',
      isDanger: true,
      onConfirm: async () => {
        await executeRowAction(id, 'delete', async () => {
          await deleteTrainee(id);
        });
        showToast?.('Trainee deletion completed and email accepted by SMTP.');
      },
    });
  };

  if (isLoading) {
    return (
      <div className="w-full max-w-full min-w-0 space-y-4 sm:space-y-6">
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
    <div className="w-full max-w-full min-w-0 space-y-4 sm:space-y-6">
      {/* Filter Tabs matching 04-trainees.png (Desktop preserved) */}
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
            placeholder="Search trainees"
            className="w-full pl-9 pr-3.5 py-2 bg-white border border-slate-200/90 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-600/30 shadow-2xs"
          />
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <select
              value={divisionFilter}
              onChange={(e) => setDivisionFilter(e.target.value)}
              className="appearance-none bg-white border border-slate-200/90 rounded-xl px-3.5 py-2 pr-8 text-xs font-medium text-slate-700 shadow-2xs focus:outline-hidden cursor-pointer"
            >
              <option value="All">Division: All</option>
              <option value="New Delhi">New Delhi</option>
              <option value="Pune">Pune</option>
              <option value="Thiruvananthapuram">Thiruvananthapuram</option>
              <option value="Mumbai">Mumbai</option>
              <option value="Chennai">Chennai</option>
              <option value="Kolkata">Kolkata</option>
              <option value="Nagpur">Nagpur</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          <div className="relative">
            <select
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              className="appearance-none bg-white border border-slate-200/90 rounded-xl px-3.5 py-2 pr-8 text-xs font-medium text-slate-700 shadow-2xs focus:outline-hidden cursor-pointer"
            >
              <option value="All">Course: All</option>
              <option value="Cyclone Track Analysis">Cyclone Track Analysis</option>
              <option value="Numerical Weather Models">Numerical Weather Models</option>
              <option value="Climate Data Handling">Climate Data Handling</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>
      </div>

      {/* Trainees / Members list Table Card */}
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
        <ScrollDrivenTable minWidth="min-w-[860px]">
          <table className="w-full text-left text-[13px] min-w-[860px]">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400 font-semibold text-[13px]">
                
                <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[240px]">Client</th>
                <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[170px]">Division / Role</th>
                <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[130px]">Enrolled</th>
                <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[180px]">Avg. progress</th>
                <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[120px]">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTrainees.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50/50">
                  
                  <td className="py-4 px-5 sm:px-6 whitespace-nowrap">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center shrink-0">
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
                  <td className="py-4 px-5 sm:px-6 whitespace-nowrap text-slate-700 font-medium text-[13px]">{t.division}</td>
                  <td className="py-4 px-5 sm:px-6 whitespace-nowrap text-slate-800 font-semibold tabular-nums text-[13px]">
                    {t.enrolledCount} courses
                  </td>
                  <td className="py-4 px-5 sm:px-6 whitespace-nowrap">
                    <div className="flex items-center gap-2.5">
                      <div className="w-24 h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-blue-600 rounded-full"
                          style={{ width: `${t.avgProgress}%` }}
                        />
                      </div>
                      <span className="text-slate-500 text-xs font-medium tabular-nums">
                        {t.avgProgress}%
                      </span>
                    </div>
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
                            handleToggleTraineeStatus(t.id, t.status, t.name);
                          }}
                          className={`inline-flex items-center gap-1.5 font-semibold text-xs px-2.5 py-1 rounded-full cursor-pointer transition-colors ${
                            isUpdating
                              ? 'opacity-80 cursor-wait bg-slate-100 text-slate-500'
                              : t.status === 'Active'
                              ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                              : 'text-slate-600 bg-slate-100 hover:bg-slate-200'
                          }`}
                          title={isUpdating ? 'Updating trainee status in database...' : 'Click to toggle status in DB'}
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
          <span>Showing 1-{filteredTrainees.length} of {filteredTrainees.length}</span>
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