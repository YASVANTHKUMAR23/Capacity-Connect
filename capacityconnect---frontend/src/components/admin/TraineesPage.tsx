import { AdminConfirmModal } from './AdminConfirmModal';
import React, { useEffect, useState } from 'react';
import {
  Search,
  ChevronDown,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Eye,
  Trash2,
  Power,
  X,
  BookOpen,
  CheckCircle2,
  Clock,
  User as UserIcon,
} from 'lucide-react';
import { useAdminData } from '../../context/AdminDataContext';
import { adminApi } from '../../services/adminApi';
import { TraineeItem } from '../../types';
import { ScrollDrivenTable } from './ScrollDrivenTable';
import { TableSkeleton } from '../common/Skeleton';
import { useRowActionLoading } from '../../hooks/useRowActionLoading';

interface TraineesPageProps {
  showToast?: (msg: string) => void;
}

export const TraineesPage: React.FC<TraineesPageProps> = ({ showToast }) => {
  const PAGE_SIZE = 20;
  const { divisions, courses, updateTrainee, deleteTrainee, isLoading: contextLoading } = useAdminData();
  const { isRowProcessing, executeRowAction } = useRowActionLoading();

  const [activeTab, setActiveTab] = useState<'All' | 'Active' | 'Inactive'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [divisionFilter, setDivisionFilter] = useState('All');
  const [courseFilter, setCourseFilter] = useState('All');
  const [enrollmentStatusFilter, setEnrollmentStatusFilter] = useState('All');
  const [sortOption, setSortOption] = useState('createdAt_desc');
  const [currentPage, setCurrentPage] = useState(1);

  const [rows, setRows] = useState<TraineeItem[]>([]);
  const [counts, setCounts] = useState({ all: 0, active: 0, inactive: 0 });
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_SIZE,
    totalRecords: 0,
    totalPages: 1,
  });
  const [isFetching, setIsFetching] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);

  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [traineeDetail, setTraineeDetail] = useState<any>(null);

  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    mode: 'status' | 'delete-course';
    id: string;
    title: string;
    message: string;
    checkboxLabel: string;
    confirmLabel: string;
    isDanger?: boolean;
    onConfirm: () => Promise<void>;
  } | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setCurrentPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchTrainees = async (pageToLoad = currentPage) => {
    setIsFetching(true);
    setFetchError(null);
    const [sortBy, sortOrder] = sortOption.split('_') as [string, 'asc' | 'desc'];
    try {
      const res = await adminApi.getTraineesPaginated({
        page: pageToLoad,
        limit: PAGE_SIZE,
        search: debouncedSearch || undefined,
        status: activeTab,
        division: divisionFilter,
        courseId: courseFilter,
        enrollmentStatus: enrollmentStatusFilter,
        sortBy,
        sortOrder,
      });
      setRows(res.data);
      setCounts(res.counts);
      setPagination(res.pagination);
    } catch (err: any) {
      setFetchError(err?.message || 'Failed to load trainees.');
    } finally {
      setIsFetching(false);
    }
  };

  useEffect(() => {
    fetchTrainees(currentPage);
  }, [
    currentPage,
    activeTab,
    debouncedSearch,
    divisionFilter,
    courseFilter,
    enrollmentStatusFilter,
    sortOption,
  ]);

  const handleOpenDetails = async (id: string) => {
    setDetailModalOpen(true);
    setDetailLoading(true);
    setTraineeDetail(null);
    try {
      const detail = await adminApi.getTraineeDetails(id);
      setTraineeDetail(detail);
    } catch {
      showToast?.('Failed to load trainee details.');
      setDetailModalOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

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
        await fetchTrainees(currentPage);
      },
    });
  };

  const handleDeactivateAccess = (id: string, traineeName: string) => {
    setConfirmModal({
      isOpen: true,
      mode: 'delete-course',
      id,
      title: 'Deactivate Trainee Account?',
      message: `Are you sure you want to deactivate ${traineeName}? An email notification will be sent to the trainee's registered email address. The trainee will lose portal access, but their learning history will be preserved.`,
      checkboxLabel: 'I confirm deactivating this trainee account',
      confirmLabel: 'Confirm Deactivation',
      isDanger: true,
      onConfirm: async () => {
        await executeRowAction(id, 'delete', async () => {
          await deleteTrainee(id);
        });
        showToast?.('Trainee deletion completed and email accepted by SMTP.');
        const nextPage = rows.length === 1 && currentPage > 1 ? currentPage - 1 : currentPage;
        setCurrentPage(nextPage);
        await fetchTrainees(nextPage);
      },
    });
  };

  const handleClearFilters = () => {
    setSearchQuery('');
    setDebouncedSearch('');
    setDivisionFilter('All');
    setCourseFilter('All');
    setEnrollmentStatusFilter('All');
    setSortOption('createdAt_desc');
    setCurrentPage(1);
  };

  if (contextLoading && rows.length === 0) {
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
    <div className="space-y-4 sm:space-y-6 w-full max-w-full min-w-0">
      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {(['All', 'Active', 'Inactive'] as const).map((tab) => {
            const count =
              tab === 'All' ? counts.all : tab === 'Active' ? counts.active : counts.inactive;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setActiveTab(tab);
                  setCurrentPage(1);
                }}
                className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                  activeTab === tab
                    ? 'bg-blue-600 text-white'
                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80'
                }`}
              >
                {tab} ({count})
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setIsMobileFilterOpen(true)}
          className="sm:hidden inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          Filter
        </button>
      </div>

      {/* Desktop Search & Filters */}
      <div className="hidden sm:flex flex-wrap items-center gap-3 bg-white p-4 rounded-2xl border border-slate-200/90">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, email, or division..."
            className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <select
          value={divisionFilter}
          onChange={(e) => {
            setDivisionFilter(e.target.value);
            setCurrentPage(1);
          }}
          aria-label="Filter by division"
          className="px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-700"
        >
          <option value="All">All Divisions</option>
          {divisions.map((d) => (
            <option key={d.id} value={d.name}>
              {d.name}
            </option>
          ))}
        </select>

        <select
          value={courseFilter}
          onChange={(e) => {
            setCourseFilter(e.target.value);
            setCurrentPage(1);
          }}
          aria-label="Filter by course"
          className="px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-700 max-w-[200px]"
        >
          <option value="All">All Courses</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>

        <select
          value={enrollmentStatusFilter}
          onChange={(e) => {
            setEnrollmentStatusFilter(e.target.value);
            setCurrentPage(1);
          }}
          aria-label="Filter by enrollment status"
          className="px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-700"
        >
          <option value="All">Enrollment: All</option>
          <option value="ENROLLED">Enrolled</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="COMPLETED">Completed</option>
          <option value="DROPPED">Dropped</option>
        </select>

        <select
          value={sortOption}
          onChange={(e) => {
            setSortOption(e.target.value);
            setCurrentPage(1);
          }}
          aria-label="Sort trainees"
          className="px-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-700"
        >
          <option value="createdAt_desc">Recently Joined</option>
          <option value="createdAt_asc">Oldest Joined</option>
          <option value="name_asc">Name: A–Z</option>
          <option value="name_desc">Name: Z–A</option>
          <option value="lastLoginAt_desc">Recently Active</option>
        </select>

        <button
          type="button"
          onClick={handleClearFilters}
          className="px-3 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          Clear
        </button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-2xs">
        {fetchError ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm text-rose-600 font-medium">{fetchError}</p>
            <button
              type="button"
              onClick={() => fetchTrainees(currentPage)}
              className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold"
            >
              Retry
            </button>
          </div>
        ) : isFetching ? (
          <div className="p-6">
            <TableSkeleton rows={5} cols={6} />
          </div>
        ) : rows.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-800">No trainees found</p>
            <p className="text-xs text-slate-500">
              Try adjusting your search or filter criteria.
            </p>
          </div>
        ) : (
          <ScrollDrivenTable minWidth="min-w-[820px]">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-slate-400 font-semibold text-[13px]">
                  <th className="py-3.5 px-5 sm:px-6 font-medium">Trainee</th>
                  <th className="py-3.5 px-5 sm:px-6 font-medium">Division</th>
                  <th className="py-3.5 px-5 sm:px-6 font-medium">Enrolled</th>
                  <th className="py-3.5 px-5 sm:px-6 font-medium">Avg Progress</th>
                  <th className="py-3.5 pl-5 sm:pl-6 pr-2 font-medium">Status</th>
                  <th className="py-3.5 pl-2 pr-5 sm:pr-6 font-medium text-center w-20">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {rows.map((t) => {
                  const isUpdating = isRowProcessing(t.id, 'toggle-status');
                  const isDeleting = isRowProcessing(t.id, 'delete');
                  return (
                    <tr
                      key={t.id}
                      onClick={() => handleOpenDetails(t.id)}
                      className="hover:bg-slate-50/70 transition-colors cursor-pointer"
                    >
                      <td className="py-4 px-5 sm:px-6 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${t.avatarBg}`}
                          >
                            {t.initials}
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900">{t.name}</p>
                            <p className="text-xs text-slate-500">{t.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-4 px-5 sm:px-6 text-slate-600 whitespace-nowrap">
                        {t.division}
                      </td>
                      <td className="py-4 px-5 sm:px-6 text-slate-700 font-medium whitespace-nowrap">
                        {t.enrolledCourses}
                      </td>
                      <td className="py-4 px-5 sm:px-6 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <div className="w-20 h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-blue-600 rounded-full"
                              style={{ width: `${t.progress}%` }}
                            />
                          </div>
                          <span className="text-xs font-medium text-slate-600">
                            {t.progress}%
                          </span>
                        </div>
                      </td>
                      <td className="py-4 pl-5 sm:pl-6 pr-2 whitespace-nowrap">
                        <button
                          type="button"
                          disabled={isUpdating}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleTraineeStatus(t.id, t.status, t.name);
                          }}
                          title={isUpdating ? 'Updating status...' : 'Click to toggle status'}
                          className={`inline-flex items-center gap-1.5 font-semibold text-xs px-2.5 py-1 rounded-full cursor-pointer transition-colors disabled:opacity-60 ${
                            t.status === 'Active'
                              ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                              : 'text-slate-600 bg-slate-100 hover:bg-slate-200'
                          }`}
                        >
                          {isUpdating ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                t.status === 'Active' ? 'bg-emerald-500' : 'bg-slate-400'
                              }`}
                            />
                          )}
                          {isUpdating ? 'Saving...' : t.status}
                        </button>
                      </td>
                      <td className="py-4 pl-2 pr-5 sm:pr-6 whitespace-nowrap text-center">
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeactivateAccess(t.id, t.name);
                          }}
                          title="Deactivate / Remove Access"
                          aria-label={`Deactivate account for ${t.name}`}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {isDeleting ? (
                            <Loader2 className="w-4 h-4 animate-spin text-rose-500" />
                          ) : (
                            <Trash2 className="w-4 h-4" />
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </ScrollDrivenTable>
        )}

        {/* Server-side 20-per-page Pagination */}
        <div className="px-5 py-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 bg-slate-50/40">
          <span>
            {pagination.totalRecords === 0
              ? 'Showing 0 trainees'
              : `Showing ${(pagination.page - 1) * PAGE_SIZE + 1}–${Math.min(
                  pagination.page * PAGE_SIZE,
                  pagination.totalRecords
                )} of ${pagination.totalRecords} trainees`}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1 || isFetching}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-medium hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Previous
            </button>
            <span className="font-medium text-slate-700">
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages || isFetching}
              onClick={() => setCurrentPage((p) => Math.min(pagination.totalPages, p + 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-medium hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Next
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Filter Drawer */}
      {isMobileFilterOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-end sm:hidden"
          onClick={() => setIsMobileFilterOpen(false)}
        >
          <div
            className="bg-white w-full rounded-t-2xl p-5 space-y-4 max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-base">Filter Trainees</h3>
              <button
                type="button"
                onClick={() => setIsMobileFilterOpen(false)}
                className="p-1 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, email, division..."
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl"
            />
            <select
              value={divisionFilter}
              onChange={(e) => setDivisionFilter(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl"
            >
              <option value="All">All Divisions</option>
              {divisions.map((d) => (
                <option key={d.id} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>
            <select
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl"
            >
              <option value="All">All Courses</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
            <select
              value={enrollmentStatusFilter}
              onChange={(e) => setEnrollmentStatusFilter(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl"
            >
              <option value="All">Enrollment: All</option>
              <option value="ENROLLED">Enrolled</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="COMPLETED">Completed</option>
              <option value="DROPPED">Dropped</option>
            </select>
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  handleClearFilters();
                  setIsMobileFilterOpen(false);
                }}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700"
              >
                Clear Filters
              </button>
              <button
                type="button"
                onClick={() => {
                  setCurrentPage(1);
                  setIsMobileFilterOpen(false);
                }}
                className="flex-1 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold"
              >
                Apply Filters
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Trainee Detail Modal */}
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
                Trainee Details
              </h3>
              <button
                type="button"
                onClick={() => setDetailModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {detailLoading || !traineeDetail ? (
              <div className="py-12 flex items-center justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm bg-slate-50 p-4 rounded-xl border border-slate-100">
                  <div>
                    <span className="text-slate-400 block text-xs">Full Name</span>
                    <strong className="text-slate-900">{traineeDetail.name}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-xs">Email</span>
                    <strong className="text-slate-900">{traineeDetail.email}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-xs">Division</span>
                    <strong className="text-slate-900">{traineeDetail.division}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-xs">Status</span>
                    <strong className="text-slate-900">{traineeDetail.status}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-xs">Joined Date</span>
                    <strong className="text-slate-900">
                      {new Date(traineeDetail.joinedAt).toLocaleDateString()}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-xs">Last Login</span>
                    <strong className="text-slate-900">
                      {traineeDetail.lastLoginAt
                        ? new Date(traineeDetail.lastLoginAt).toLocaleString()
                        : 'Never'}
                    </strong>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-100 text-center">
                    <BookOpen className="w-4 h-4 text-blue-600 mx-auto mb-1" />
                    <p className="text-lg font-bold text-slate-900">
                      {traineeDetail.summary.totalEnrolled}
                    </p>
                    <p className="text-[11px] text-slate-500">Enrolled</p>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-100 text-center">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 mx-auto mb-1" />
                    <p className="text-lg font-bold text-slate-900">
                      {traineeDetail.summary.completedCourses}
                    </p>
                    <p className="text-[11px] text-slate-500">Completed</p>
                  </div>
                  <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-100 text-center">
                    <Clock className="w-4 h-4 text-amber-600 mx-auto mb-1" />
                    <p className="text-lg font-bold text-slate-900">
                      {traineeDetail.summary.inProgressCourses}
                    </p>
                    <p className="text-[11px] text-slate-500">In Progress</p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-center">
                    <p className="text-lg font-bold text-slate-900 mt-1">
                      {traineeDetail.summary.averageProgress}%
                    </p>
                    <p className="text-[11px] text-slate-500">Avg Progress</p>
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="text-sm font-semibold text-slate-900">Enrolled Courses</h4>
                  {traineeDetail.enrollments.length === 0 ? (
                    <p className="text-xs text-slate-500 italic py-4 text-center">
                      No course enrollments found.
                    </p>
                  ) : (
                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-500">
                          <tr>
                            <th className="py-2.5 px-3 font-medium">Course</th>
                            <th className="py-2.5 px-3 font-medium">Trainer</th>
                            <th className="py-2.5 px-3 font-medium">Status</th>
                            <th className="py-2.5 px-3 font-medium">Progress</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {traineeDetail.enrollments.map((enr: any) => (
                            <tr key={enr.id}>
                              <td className="py-2.5 px-3 font-medium text-slate-900">
                                {enr.courseTitle}
                              </td>
                              <td className="py-2.5 px-3 text-slate-600">{enr.trainerName}</td>
                              <td className="py-2.5 px-3 text-slate-600">{enr.status}</td>
                              <td className="py-2.5 px-3">
                                <div className="flex items-center gap-2">
                                  <div className="w-16 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                    <div
                                      className="h-full bg-blue-600 rounded-full"
                                      style={{ width: `${enr.completionPercentage}%` }}
                                    />
                                  </div>
                                  <span>{enr.completionPercentage}%</span>
                                </div>
                              </td>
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
