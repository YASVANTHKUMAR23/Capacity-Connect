import React, { useEffect, useState } from 'react';
import {
  Check,
  X,
  Search,
  ChevronDown,
  ShieldCheck,
  AlertTriangle,
  ArrowRight,
  UserCheck,
  Shield,
  FileText,
  CheckCircle2,
  Building,
  Mail,
  Phone,
  Calendar,
  GraduationCap,
  Info,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  Loader2,
  ExternalLink,
  XCircle,
} from 'lucide-react';
import { useAdminData } from '../../context/AdminDataContext';
import { PendingApprovalItem, UserDirectoryItem } from '../../types';
import { ScrollDrivenTable } from './ScrollDrivenTable';
import { CardSkeleton, TableSkeleton } from '../common/Skeleton';
import { useRowActionLoading } from '../../hooks/useRowActionLoading';
import { AdminUserVerificationSummary, digilockerApi } from '../../services/digilockerApi';
import { adminApi } from '../../services/adminApi';

interface RoleManagementPageProps {
  showToast: (msg: string) => void;
}

export const RoleManagementPage: React.FC<RoleManagementPageProps> = ({ showToast }) => {
  const { pendingApprovals, approveUser, retryApprovalEmail, rejectUser, rejectedRecords, userDirectory, updateUserRole, isLoading } =
    useAdminData();
  const { isRowProcessing, executeRowAction } = useRowActionLoading();

  const [searchQuery, setSearchQuery] = useState('');

  // Tailgrids-style Approval Dialog
  const [selectedApprovalUser, setSelectedApprovalUser] = useState<PendingApprovalItem | null>(null);

  // Rejection with Reason Modal state
  const [rejectionTargetUser, setRejectionTargetUser] = useState<PendingApprovalItem | null>(null);
  const [selectedRejectionReason, setSelectedRejectionReason] = useState<string>(
    'Official IMD / MoES department email required'
  );
  const [customRejectionNote, setCustomRejectionNote] = useState<string>('');
  const [showRejectedLogModal, setShowRejectedLogModal] = useState<boolean>(false);

  // Role Change Drawer state
  const [roleDrawerUser, setRoleDrawerUser] = useState<UserDirectoryItem | null>(null);
  const [drawerTargetRole, setDrawerTargetRole] = useState<'Trainee' | 'Trainer' | null>(null);
  const [drawerConfirmed, setDrawerConfirmed] = useState(false);
  const [drawerReason, setDrawerReason] = useState('Routine departmental reassignment');

  // DigiLocker Verification Summary inside Approval Modal
  const [verificationSummary, setVerificationSummary] = useState<AdminUserVerificationSummary | null>(null);
  const [isLoadingVerification, setIsLoadingVerification] = useState(false);

  useEffect(() => {
    if (!selectedApprovalUser) {
      setVerificationSummary(null);
      return;
    }
    let active = true;
    const loadSummary = async () => {
      setIsLoadingVerification(true);
      try {
        const data = await adminApi.getUserVerificationSummary(selectedApprovalUser.id);
        if (active) setVerificationSummary(data);
      } catch {
        if (active) setVerificationSummary(null);
      } finally {
        if (active) setIsLoadingVerification(false);
      }
    };
    void loadSummary();
    const onRealtime = () => void loadSummary();
    window.addEventListener('cc_digilocker_updated', onRealtime);
    return () => {
      active = false;
      window.removeEventListener('cc_digilocker_updated', onRealtime);
    };
  }, [selectedApprovalUser]);

  const confirmApprove = async (p: PendingApprovalItem) => {
    try {
      let result: { emailSent: boolean; message?: string } | undefined;
      await executeRowAction(p.id, 'approve', async () => {
        result = await approveUser(p.id);
      });
      if (result?.emailSent) {
        showToast(`Approved ${p.name} as ${p.roleRequested}. Portal access granted and notification email sent.`);
      } else {
        showToast(
          `Approved ${p.name} as ${p.roleRequested}, but the approval email failed to send. You can retry from the User Directory.`,
        );
      }
      setSelectedApprovalUser(null);
    } catch {
      showToast(`Failed to approve ${p.name}.`);
    }
  };

  const handleRetryApprovalEmail = async (userId: string, name: string) => {
    try {
      let result: { emailSent: boolean; message?: string } | undefined;
      await executeRowAction(userId, 'retry-email', async () => {
        result = await retryApprovalEmail(userId);
      });
      if (result?.emailSent) {
        showToast(`Approval email sent to ${name}.`);
      } else {
        showToast(`Failed to send approval email to ${name}: ${result?.message || 'SMTP error'}`);
      }
    } catch {
      showToast(`Failed to retry approval email for ${name}.`);
    }
  };

  const handleOpenReject = (p: PendingApprovalItem) => {
    setRejectionTargetUser(p);
    setSelectedRejectionReason('Official IMD / MoES department email required');
    setCustomRejectionNote('');
  };

  const handleConfirmRejectionWithReason = async () => {
    if (!rejectionTargetUser) return;
    const finalReason =
      selectedRejectionReason === 'Other' && customRejectionNote.trim()
        ? customRejectionNote.trim()
        : selectedRejectionReason;

    try {
      await executeRowAction(rejectionTargetUser.id, 'reject', async () => {
        await rejectUser(rejectionTargetUser.id, finalReason);
      });
      showToast(`Rejected registration for ${rejectionTargetUser.name}. Reason: ${finalReason}`);
      setRejectionTargetUser(null);
      setCustomRejectionNote('');
    } catch {
      showToast(`Failed to reject registration for ${rejectionTargetUser.name}.`);
    }
  };

  const handleConfirmDrawerRoleChange = async () => {
    if (!roleDrawerUser || !drawerTargetRole) return;
    try {
      await executeRowAction(roleDrawerUser.id, 'change-role', async () => {
        await updateUserRole(roleDrawerUser.id, drawerTargetRole);
      });
      showToast(`Role updated: ${roleDrawerUser.name} is now assigned as ${drawerTargetRole}.`);
      setRoleDrawerUser(null);
      setDrawerTargetRole(null);
      setDrawerConfirmed(false);
    } catch {
      showToast(`Failed to update role for ${roleDrawerUser.name}.`);
    }
  };

  const filteredDirectory = userDirectory.filter(
    (u) =>
      u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.role.toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (isLoading) {
    return (
      <div className="w-full max-w-full min-w-0 space-y-4 sm:space-y-6">
        <TableSkeleton rows={5} cols={5} />
        <TableSkeleton rows={6} cols={6} />
      </div>
    );
  }

  return (
    <div className="w-full max-w-full min-w-0 space-y-4 sm:space-y-6">
      {/* 1. Pending Approvals Card */}
      <div className="w-full max-w-full min-w-0 bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs overflow-hidden">
        <div className="flex items-center justify-between mb-4 sm:mb-5">
          <div className="flex items-center gap-3">
            <h2 className="font-bold text-slate-900 text-base">Pending approvals</h2>
            <span className="text-xs font-semibold text-slate-500">
              {pendingApprovals.length > 0
                ? `${pendingApprovals.length} waiting`
                : '0 waiting'}
            </span>
          </div>
          {rejectedRecords.length > 0 && (
            <button
              type="button"
              onClick={() => setShowRejectedLogModal(true)}
              className="text-xs font-medium text-slate-500 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <span>Rejected log ({rejectedRecords.length})</span>
            </button>
          )}
        </div>

        {pendingApprovals.length === 0 ? (
          <div className="text-center py-8 text-xs text-slate-400">
            All pending account approvals have been reviewed.
          </div>
        ) : (
          <ScrollDrivenTable minWidth="min-w-[720px]">
            <table className="w-full text-left text-xs min-w-[720px]">
              <thead>
                <tr className="border-b border-slate-100 text-slate-400 font-semibold">
                  <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[220px]">User</th>
                  <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[150px]">Division</th>
                  <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[150px]">Role requested</th>
                  <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[130px]">Submitted</th>
                  <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[170px] text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pendingApprovals.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/50">
                    <td className="py-4 px-5 sm:px-6 whitespace-nowrap">
                      <div>
                        <div className="font-semibold text-slate-900">{p.name}</div>
                        <div className="text-slate-400 text-[11px] font-normal">
                          {p.email}
                        </div>
                      </div>
                    </td>
                    <td className="py-4 px-5 sm:px-6 whitespace-nowrap text-slate-700 font-medium">{p.division}</td>
                    <td className="py-4 px-5 sm:px-6 whitespace-nowrap">
                      <span className="px-3 py-1 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700">
                        {p.roleRequested}
                      </span>
                    </td>
                    <td className="py-4 px-5 sm:px-6 whitespace-nowrap text-slate-500 font-medium">{p.submitted}</td>
                    <td className="py-4 px-5 sm:px-6 whitespace-nowrap text-right">
                      {(() => {
                        const isApproving = isRowProcessing(p.id, 'approve');
                        const isRejecting = isRowProcessing(p.id, 'reject');
                        const isBusy = isApproving || isRejecting;

                        return (
                          <div className="flex items-center justify-end gap-2">
                            {/* Clicking Approve triggers the Profile Summary Pop-up */}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setSelectedApprovalUser(p)}
                              className={`flex items-center gap-1.5 font-semibold px-3 py-1.5 rounded-xl text-xs transition-colors cursor-pointer shadow-2xs ${
                                isApproving
                                  ? 'bg-blue-400 text-white cursor-wait'
                                  : 'bg-blue-600 hover:bg-blue-700 text-white'
                              }`}
                              title={isApproving ? 'Approving registration...' : 'Review profile summary and approve'}
                            >
                              {isApproving ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Check className="w-3.5 h-3.5" />
                              )}
                              <span>{isApproving ? 'Approving...' : 'Approve'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleOpenReject(p)}
                              className={`font-semibold px-3 py-1.5 rounded-xl text-xs transition-colors cursor-pointer ${
                                isRejecting
                                  ? 'text-rose-400 bg-rose-50 cursor-wait'
                                  : 'text-rose-600 hover:text-rose-700 hover:bg-rose-50'
                              }`}
                              title={isRejecting ? 'Rejecting...' : 'Reject with administrative reason'}
                            >
                              {isRejecting ? (
                                <span className="flex items-center gap-1">
                                  <Loader2 className="w-3 h-3 animate-spin text-rose-500" />
                                  <span>Rejecting...</span>
                                </span>
                              ) : (
                                'Reject'
                              )}
                            </button>
                          </div>
                        );
                      })()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollDrivenTable>
        )}
      </div>

      {/* 2. All Users / Members list Card (Scroll-Driven Table on mobile) */}
      <div className="w-full max-w-full min-w-0 bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs overflow-hidden">
        {/* Mobile Heading and Search+Filter row strictly matching reference image */}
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

        {/* Desktop Title & Search bar preserved for non-mobile views */}
        <div className="hidden sm:flex items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="font-bold text-slate-900 text-base">All users</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Role transitions require administrative verification before taking effect.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search users"
              className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-600/30"
            />
          </div>
        </div>

        {/* Scroll-Driven Users Table */}
        <ScrollDrivenTable minWidth="min-w-[840px]">
          <table className="w-full text-left text-[13px] min-w-[840px]">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400 font-semibold text-[13px]">
                <th className="py-3.5 pl-3 pr-2 w-10">
                  <input
                    type="checkbox"
                    className="rounded border-slate-300 text-blue-600 focus:ring-0 w-4 h-4 cursor-pointer"
                  />
                </th>
                <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[240px]">Client</th>
                <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[140px]">Role</th>
                <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[120px]">Status</th>
                <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[130px]">Joined</th>
                <th className="py-3.5 px-5 sm:px-6 font-medium whitespace-nowrap min-w-[160px] text-right">Change role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredDirectory.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/50">
                  <td className="py-4 pl-3 pr-2">
                    <input
                      type="checkbox"
                      className="rounded border-slate-300 text-blue-600 focus:ring-0 w-4 h-4 cursor-pointer"
                    />
                  </td>
                  <td className="py-4 px-5 sm:px-6 whitespace-nowrap">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-full bg-blue-100 text-blue-700 font-bold text-[11px] flex items-center justify-center shrink-0">
                        {u.name
                          .split(' ')
                          .map((n) => n[0])
                          .slice(0, 2)
                          .join('')}
                      </div>
                      <div>
                        <div className="font-semibold text-slate-900 text-[13px]">{u.name}</div>
                        <div className="text-slate-400 text-xs font-normal">
                          {u.email}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-4 px-5 sm:px-6 whitespace-nowrap">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700">
                      {u.role}
                    </span>
                  </td>
                  <td className="py-4 px-5 sm:px-6 whitespace-nowrap">
                    {u.status === 'Active' ? (
                      <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold text-xs bg-emerald-50 px-2.5 py-1 rounded-full">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        Active
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-rose-700 font-semibold text-xs bg-rose-50 px-2.5 py-1 rounded-full">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                        Suspended
                      </span>
                    )}
                  </td>
                  <td className="py-4 px-5 sm:px-6 whitespace-nowrap text-slate-500 font-medium text-xs">{u.joined}</td>
                  <td className="py-4 px-5 sm:px-6 whitespace-nowrap text-right">
                    {(() => {
                      const isChanging = isRowProcessing(u.id, 'change-role');
                      return (
                        <button
                          type="button"
                          disabled={isChanging}
                          onClick={() => {
                            setRoleDrawerUser(u);
                            setDrawerTargetRole(u.role === 'Trainer' ? 'Trainee' : 'Trainer');
                            setDrawerConfirmed(false);
                            setDrawerReason('Routine departmental role reassignment');
                          }}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 border rounded-xl text-xs font-semibold shadow-2xs transition-all cursor-pointer ${
                            isChanging
                              ? 'bg-blue-50 border-blue-200 text-blue-600 cursor-wait'
                              : 'bg-white border-slate-200/90 hover:border-blue-300 hover:bg-blue-50/70 text-slate-700 hover:text-blue-700'
                          }`}
                          title={isChanging ? 'Updating user role...' : 'Open role change drawer'}
                        >
                          {isChanging ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
                          ) : (
                            <Shield className="w-3.5 h-3.5 text-blue-600" />
                          )}
                          <span>{isChanging ? 'Updating...' : 'Change role'}</span>
                        </button>
                      );
                    })()}
                    {u.approvalEmailStatus === 'FAILED' && (
                      <button
                        type="button"
                        disabled={isRowProcessing(u.id, 'retry-email')}
                        onClick={() => handleRetryApprovalEmail(u.id, u.name)}
                        title={u.approvalEmailError || 'Retry sending approval email'}
                        className="ml-2 inline-flex items-center gap-1.5 px-3 py-1.5 border border-amber-200 bg-amber-50 hover:bg-amber-100 disabled:opacity-50 disabled:cursor-wait text-amber-800 rounded-xl text-xs font-semibold transition-all cursor-pointer"
                      >
                        {isRowProcessing(u.id, 'retry-email') && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-700" />
                        )}
                        <span>{isRowProcessing(u.id, 'retry-email') ? 'Retrying...' : 'Retry Email'}</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollDrivenTable>

        {/* Mobile Pagination strictly matching reference image */}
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
          <span>Showing 1-{filteredDirectory.length} of {filteredDirectory.length}</span>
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

      {/* ======================================================== */}
      {/* 1. TAILGRIDS-STYLE APPROVAL DIALOG (on User Approval)     */}
      {/* ======================================================== */}
      {/* ======================================================== */}
      {/* 1. TAILGRIDS-STYLE APPROVAL DIALOG (on User Approval)     */}
      {/* ======================================================== */}
      {selectedApprovalUser && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl sm:rounded-2xl max-w-md sm:max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150">
            {/* Dialog Header */}
            <div className="p-4 sm:p-6 pb-3 sm:pb-4 border-b border-slate-100 shrink-0">
              <div className="flex items-center gap-2.5 sm:gap-3">
                <span className="flex size-9 sm:size-10 items-center justify-center rounded-full bg-blue-50 text-blue-600 shrink-0">
                  <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5" />
                </span>
                <div className="min-w-0">
                  <h3 className="font-bold text-slate-900 text-sm sm:text-base truncate">Approve User Profile</h3>
                  <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5 leading-snug">
                    A new account request is pending. Review profile details before granting portal access.
                  </p>
                </div>
              </div>
            </div>

            {/* Dialog Body */}
            <div className="p-3.5 sm:p-6 space-y-3 sm:space-y-4 text-xs overflow-y-auto flex-1">
              {/* Profile Card */}
              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 sm:p-4">
                <div className="flex items-center gap-3 mb-2.5 sm:mb-3">
                  <div
                    className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center font-bold text-xs sm:text-sm shrink-0 ${
                      selectedApprovalUser.avatarBg || 'bg-blue-100 text-blue-800'
                    }`}
                  >
                    {selectedApprovalUser.initials}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <h4 className="font-bold text-slate-900 text-xs sm:text-sm truncate">
                        {selectedApprovalUser.name}
                      </h4>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-600 text-white self-start sm:self-auto">
                        Requested: {selectedApprovalUser.roleRequested}
                      </span>
                    </div>
                    <p className="text-[11px] sm:text-xs text-slate-500 truncate mt-0.5">{selectedApprovalUser.email}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:gap-3 pt-2.5 sm:pt-3 border-t border-slate-200/60 text-xs">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Division</span>
                    <span className="font-semibold text-slate-700 text-[11px] sm:text-xs">{selectedApprovalUser.division}</span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Submitted</span>
                    <span className="font-semibold text-slate-700 text-[11px] sm:text-xs">{selectedApprovalUser.submitted}</span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Employee ID</span>
                    <span className="font-semibold text-slate-700 text-[11px] sm:text-xs truncate block">
                      IMD-2026-{selectedApprovalUser.id.replace('app-', '').toUpperCase().padStart(4, '0')}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Security Clearance</span>
                    <span className="font-semibold text-emerald-600 flex items-center gap-1 text-[11px] sm:text-xs">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> Level 2 Verified
                    </span>
                  </div>
                </div>
              </div>

              {/* Tailgrids-styled Summary Checklist */}
              <div className="rounded-xl bg-blue-50/60 border border-blue-100 p-3 sm:p-4">
                <h4 className="mb-1.5 sm:mb-2 text-xs sm:text-sm font-semibold text-slate-900">
                  Profile Details & Verification Checklist
                </h4>
                <ul className="list-inside list-disc space-y-1 sm:space-y-1.5 text-[11px] sm:text-xs text-slate-600">
                  <li>Official Government email domain verified (<b>@imd.gov.in</b>)</li>
                  <li>Scientific Officer credential verified by Head of Division</li>
                  <li>National Meteorology Center security clearance completed</li>
                  <li>Orientation and data compliance acknowledgement signed</li>
                </ul>
              </div>

              {/* DigiLocker & Certificate Verification Report Section */}
              <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-blue-600" />
                    <h4 className="text-xs sm:text-sm font-semibold text-slate-900">
                      Certificate &amp; DigiLocker Verification Report
                    </h4>
                  </div>
                  {verificationSummary?.latestReport ? (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        verificationSummary.latestReport.status.startsWith('VERIFIED')
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : verificationSummary.latestReport.status === 'ISSUER_RECORD_MISSING'
                          ? 'bg-amber-50 text-amber-800 border border-amber-200'
                          : 'bg-rose-50 text-rose-700 border border-rose-200'
                      }`}
                    >
                      {verificationSummary.latestReport.status}
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600">
                      {verificationSummary?.digiLockerConnection?.status || 'NOT_CONNECTED'}
                    </span>
                  )}
                </div>

                {isLoadingVerification ? (
                  <div className="flex items-center gap-2 text-xs text-slate-500 py-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Loading certificate verification evidence...</span>
                  </div>
                ) : !verificationSummary ? (
                  <p className="text-xs text-slate-500">No verification metadata available.</p>
                ) : (
                  <div className="space-y-3">
                    {/* 1. Trainee Uploaded Certificate */}
                    <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-200/70">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                        1. Trainee Uploaded Certificates ({verificationSummary.evidences.length})
                      </span>
                      {verificationSummary.evidences.length === 0 ? (
                        <span className="text-[11px] text-amber-700 font-medium">No certificate uploaded by trainee.</span>
                      ) : (
                        <div className="space-y-1.5">
                          {verificationSummary.evidences.map((ev) => (
                            <div key={ev.id} className="flex items-center justify-between gap-2 text-[11px]">
                              <div className="min-w-0">
                                <span className="font-medium text-slate-800 block truncate">{ev.fileName}</span>
                                <span className="text-[10px] text-slate-500">
                                  Uploaded: {new Date(ev.createdAt).toLocaleDateString()} · Status:{' '}
                                  <strong
                                    className={
                                      ev.verificationStatus === 'VERIFIED'
                                        ? 'text-emerald-700'
                                        : ev.verificationStatus === 'REJECTED'
                                        ? 'text-rose-700'
                                        : 'text-amber-700'
                                    }
                                  >
                                    {ev.verificationStatus}
                                  </strong>
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  void digilockerApi
                                    .openProtectedFile(`/admin/trainee-evidence/${ev.id}/download`)
                                    .catch((e: any) => showToast(e?.message || 'Unable to open uploaded file'))
                                }
                                className="inline-flex items-center gap-1 text-blue-600 hover:underline shrink-0 cursor-pointer"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>View Upload</span>
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* 2. DigiLocker Information */}
                    {(() => {
                      const selectedDoc =
                        verificationSummary.digiLockerDocuments.find((d) => d.isSelected) ||
                        verificationSummary.digiLockerDocuments[0] ||
                        null;
                      const conn = verificationSummary.digiLockerConnection;
                      return (
                        <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-200/70 space-y-1.5">
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">
                            2. DigiLocker Information
                          </span>
                          {!conn || conn.status === 'NOT_CONNECTED' ? (
                            <span className="text-[11px] text-amber-700">DigiLocker account not connected.</span>
                          ) : (
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                              <div>
                                <span className="text-[10px] text-slate-400 block">Connected Account</span>
                                <strong className="text-slate-800">{conn.providerEmail || conn.providerSubject || 'Connected'}</strong>
                              </div>
                              <div>
                                <span className="text-[10px] text-slate-400 block">Provider Name</span>
                                <strong className="text-slate-800">{conn.providerName || 'Mock DigiLocker'}</strong>
                              </div>
                              <div>
                                <span className="text-[10px] text-slate-400 block">Retrieved Certificate</span>
                                <strong className="text-slate-800">{selectedDoc?.name || 'None selected'}</strong>
                              </div>
                              <div>
                                <span className="text-[10px] text-slate-400 block">Certificate Number</span>
                                <strong className="text-slate-800">{selectedDoc?.certificateId || verificationSummary.latestReport?.certificateNumber || 'N/A'}</strong>
                              </div>
                              <div>
                                <span className="text-[10px] text-slate-400 block">Issuer Name</span>
                                <strong className="text-slate-800">{selectedDoc?.issuerName || verificationSummary.latestReport?.issuerName || 'N/A'}</strong>
                              </div>
                              <div>
                                <span className="text-[10px] text-slate-400 block">Issue Date</span>
                                <strong className="text-slate-800">{selectedDoc?.issueDate ? selectedDoc.issueDate.slice(0, 10) : 'N/A'}</strong>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* 3, 4 & 5. Verification Results, Independent Issuer Info & Summary */}
                    {verificationSummary.latestReport ? (
                      <div className="space-y-2.5">
                        {/* 4. Independent Issuer Information */}
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] bg-slate-50 rounded-lg p-2.5 border border-slate-200/70">
                          <div>
                            <span className="text-[10px] uppercase text-slate-400 block">4. Issuer Record</span>
                            <strong className={verificationSummary.latestReport.issuerRecordPresent ? 'text-emerald-700' : 'text-amber-700'}>
                              {verificationSummary.latestReport.issuerRecordPresent ? 'Available' : 'Missing'}
                            </strong>
                          </div>
                          <div>
                            <span className="text-[10px] uppercase text-slate-400 block">Issuer Cert Status</span>
                            <strong className={verificationSummary.latestReport.issuerRecordStatus === 'ISSUED' ? 'text-emerald-700' : 'text-rose-700'}>
                              {verificationSummary.latestReport.issuerRecordStatus || 'UNAVAILABLE'}
                            </strong>
                          </div>
                          <div>
                            <span className="text-[10px] uppercase text-slate-400 block">Revocation Status</span>
                            <strong className={verificationSummary.latestReport.revocationStatus === 'REVOKED' ? 'text-rose-700' : 'text-emerald-700'}>
                              {verificationSummary.latestReport.revocationStatus || 'UNKNOWN'}
                            </strong>
                          </div>
                        </div>

                        {/* 3. PDF Hash Comparisons */}
                        {verificationSummary.latestReport.evidenceRefs && (
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] bg-slate-50 rounded-lg p-2.5 border border-slate-200/70">
                            <div>
                              <span className="text-[10px] uppercase text-slate-400 block">Uploaded vs DigiLocker PDF</span>
                              <strong className={verificationSummary.latestReport.evidenceRefs.uploadedVsDigiLockerPdfMatch ? 'text-emerald-700' : 'text-amber-700'}>
                                {verificationSummary.latestReport.evidenceRefs.uploadedVsDigiLockerPdfMatch ? 'Exact Hash Match' : 'Hashes Differ'}
                              </strong>
                            </div>
                            <div>
                              <span className="text-[10px] uppercase text-slate-400 block">Uploaded vs Issuer PDF</span>
                              <strong className={
                                verificationSummary.latestReport.evidenceRefs.uploadedVsIssuerPdfMatch === true
                                  ? 'text-emerald-700'
                                  : verificationSummary.latestReport.evidenceRefs.uploadedVsIssuerPdfMatch === false
                                  ? 'text-amber-700'
                                  : 'text-slate-500'
                              }>
                                {verificationSummary.latestReport.evidenceRefs.uploadedVsIssuerPdfMatch === true
                                  ? 'Exact Hash Match'
                                  : verificationSummary.latestReport.evidenceRefs.uploadedVsIssuerPdfMatch === false
                                  ? 'Hashes Differ'
                                  : 'Unavailable'}
                              </strong>
                            </div>
                            <div>
                              <span className="text-[10px] uppercase text-slate-400 block">DigiLocker vs Issuer PDF</span>
                              <strong className={
                                verificationSummary.latestReport.evidenceRefs.digiLockerVsIssuerPdfMatch === true
                                  ? 'text-emerald-700'
                                  : verificationSummary.latestReport.evidenceRefs.digiLockerVsIssuerPdfMatch === false
                                  ? 'text-rose-700'
                                  : 'text-slate-500'
                              }>
                                {verificationSummary.latestReport.evidenceRefs.digiLockerVsIssuerPdfMatch === true
                                  ? 'Exact Hash Match'
                                  : verificationSummary.latestReport.evidenceRefs.digiLockerVsIssuerPdfMatch === false
                                  ? 'Hash Mismatch'
                                  : 'Unavailable'}
                              </strong>
                            </div>
                          </div>
                        )}

                        {/* 5. Verification Summary */}
                        <div className="bg-slate-50 border border-slate-200/70 rounded-lg p-2.5 space-y-1.5 text-[11px]">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <span className="text-[10px] font-bold uppercase text-slate-400">5. Verification Summary</span>
                            <div className="flex items-center gap-2">
                              <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold">
                                Matched: {verificationSummary.latestReport.matchedFieldsCount}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 font-semibold">
                                Mismatched: {verificationSummary.latestReport.mismatchedFieldsCount}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 font-semibold">
                                Missing: {verificationSummary.latestReport.missingFieldsCount}
                              </span>
                            </div>
                          </div>
                          <p className="text-slate-700">{verificationSummary.latestReport.summary}</p>
                        </div>

                        {verificationSummary.latestReport.digiLockerDocumentId && (
                          <div className="flex items-center gap-3 text-[11px]">
                            <button
                              type="button"
                              onClick={() =>
                                void digilockerApi
                                  .openProtectedFile(`/integrations/digilocker/documents/${verificationSummary.latestReport!.digiLockerDocumentId}/pdf`)
                                  .catch((e: any) => showToast(e?.message || 'Unable to open DigiLocker PDF'))
                              }
                              className="inline-flex items-center gap-1 text-blue-600 hover:underline font-semibold cursor-pointer"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>View DigiLocker PDF</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void digilockerApi
                                  .openProtectedFile(`/integrations/digilocker/documents/${verificationSummary.latestReport!.digiLockerDocumentId}/xml`)
                                  .catch((e: any) => showToast(e?.message || 'Unable to open DigiLocker XML'))
                              }
                              className="inline-flex items-center gap-1 text-blue-600 hover:underline font-semibold cursor-pointer"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>View Academic XML</span>
                            </button>
                          </div>
                        )}

                        {verificationSummary.latestReport.fieldResults &&
                          verificationSummary.latestReport.fieldResults.length > 0 && (
                            <div className="overflow-x-auto">
                              <table className="w-full text-[11px] border-collapse border border-slate-200 rounded">
                                <thead>
                                  <tr className="bg-slate-100 text-slate-600 text-left">
                                    <th className="px-2 py-1">Field</th>
                                    <th className="px-2 py-1">Uploaded</th>
                                    <th className="px-2 py-1">DigiLocker PDF</th>
                                    <th className="px-2 py-1">Issuer / XML</th>
                                    <th className="px-2 py-1">Match</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {verificationSummary.latestReport.fieldResults.map((f) => (
                                    <tr key={f.id}>
                                      <td className="px-2 py-1 font-medium text-slate-800">{f.fieldLabel}</td>
                                      <td className="px-2 py-1 text-slate-600">{f.uploadedValue || '—'}</td>
                                      <td className="px-2 py-1 text-slate-600">{f.digiLockerPdfValue || '—'}</td>
                                      <td className="px-2 py-1 text-slate-600">{f.issuerRecordValue || f.digiLockerXmlValue || '—'}</td>
                                      <td className="px-2 py-1">
                                        <span
                                          className={`px-1.5 py-0.5 rounded font-semibold ${
                                            f.status === 'MATCHED'
                                              ? 'bg-emerald-50 text-emerald-700'
                                              : f.status === 'MISMATCHED'
                                              ? 'bg-rose-50 text-rose-700'
                                              : 'bg-amber-50 text-amber-800'
                                          }`}
                                        >
                                          {f.status}
                                        </span>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                      </div>
                    ) : (
                      <p className="text-[11px] text-amber-700">
                        No DigiLocker verification report has been generated for this trainee yet.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Dialog Footer */}
            <div className="px-4 py-3 sm:px-6 sm:py-4 border-t border-slate-100 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2 sm:gap-0 bg-slate-50/50 shrink-0">
              <button
                type="button"
                onClick={() => setSelectedApprovalUser(null)}
                className="px-3.5 py-2 sm:px-4 sm:py-2 border border-slate-200 hover:bg-slate-100 text-slate-600 font-semibold rounded-xl text-xs transition-colors cursor-pointer text-center"
              >
                Remind Me Later
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    handleOpenReject(selectedApprovalUser);
                    setSelectedApprovalUser(null);
                  }}
                  className="flex-1 sm:flex-initial px-3 py-2 text-rose-600 hover:bg-rose-50 font-semibold rounded-xl text-xs transition-colors cursor-pointer text-center"
                >
                  Reject
                </button>
                <button
                  type="button"
                  disabled={isRowProcessing(selectedApprovalUser.id, 'approve')}
                  onClick={() => confirmApprove(selectedApprovalUser)}
                  className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-2 sm:px-4 sm:py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold rounded-xl text-xs transition-colors cursor-pointer shadow-xs"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{isRowProcessing(selectedApprovalUser.id, 'approve') ? 'Approving...' : 'Update & Approve'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 2. ROLE CHANGE DRAWER (2 Options: Trainee / Trainer)     */}
      {/* ======================================================== */}
      {roleDrawerUser && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
            onClick={() => setRoleDrawerUser(null)}
          />

          {/* Sliding Drawer */}
          <div className="fixed inset-y-0 right-0 w-full sm:max-w-md sm:w-[460px] bg-white shadow-2xl flex flex-col justify-between border-l border-slate-200 animate-in slide-in-from-right duration-200 z-50">
            {/* Drawer Header */}
            <div className="p-4 sm:p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/60 shrink-0">
              <div className="flex items-center gap-2.5 sm:gap-3">
                <span className="flex size-9 sm:size-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 shrink-0">
                  <Shield className="w-4 h-4 sm:w-5 sm:h-5" />
                </span>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm sm:text-base">Change User Role</h3>
                  <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                    Modify portal authorization and role permissions
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRoleDrawerUser(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                title="Close drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Drawer Content */}
            <div className="p-4 sm:p-6 overflow-y-auto space-y-3.5 sm:space-y-5 text-xs flex-1">
              {/* User Profile Card */}
              <div className="p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center gap-3">
                <div
                  className={`w-9 h-9 sm:w-11 sm:h-11 rounded-full flex items-center justify-center font-bold text-xs sm:text-sm shrink-0 shadow-2xs ${
                    roleDrawerUser.avatarBg || 'bg-blue-100 text-blue-800'
                  }`}
                >
                  {roleDrawerUser.initials}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <h4 className="font-bold text-slate-900 text-xs sm:text-sm truncate">{roleDrawerUser.name}</h4>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200/80 text-slate-700 shrink-0">
                      Current: {roleDrawerUser.role}
                    </span>
                  </div>
                  <p className="text-slate-500 text-[11px] sm:text-xs truncate mt-0.5">{roleDrawerUser.email}</p>
                  <p className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5">Joined: {roleDrawerUser.joined}</p>
                </div>
              </div>

              {/* 2 Role Options: Trainee and Trainer only */}
              <div className="space-y-2.5 sm:space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Select New Role (2 Options)
                  </span>
                  <span className="text-[11px] text-slate-400 font-medium">Trainee / Trainer</span>
                </div>

                {/* Option 1: Trainee */}
                <button
                  type="button"
                  onClick={() => {
                    setDrawerTargetRole('Trainee');
                    setDrawerConfirmed(false);
                  }}
                  className={`w-full text-left p-3 sm:p-4 rounded-xl sm:rounded-2xl border-2 transition-all cursor-pointer flex items-start gap-3 ${
                    drawerTargetRole === 'Trainee'
                      ? 'border-blue-600 bg-blue-50/40 shadow-xs'
                      : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/60'
                  }`}
                >
                  <div
                    className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      drawerTargetRole === 'Trainee'
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <GraduationCap className="w-4 h-4 sm:w-5 sm:h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-0.5 sm:mb-1">
                      <span className="font-bold text-slate-900 text-xs sm:text-sm">Trainee</span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                        Learner Track
                      </span>
                    </div>
                    <p className="text-[11px] sm:text-xs text-slate-500 leading-relaxed">
                      Access training modules, radar & synoptic weather quizzes, track competency gaps, and participate in divisional sessions.
                    </p>
                  </div>
                </button>

                {/* Option 2: Trainer */}
                <button
                  type="button"
                  onClick={() => {
                    setDrawerTargetRole('Trainer');
                    setDrawerConfirmed(false);
                  }}
                  className={`w-full text-left p-3 sm:p-4 rounded-xl sm:rounded-2xl border-2 transition-all cursor-pointer flex items-start gap-3 ${
                    drawerTargetRole === 'Trainer'
                      ? 'border-blue-600 bg-blue-50/40 shadow-xs'
                      : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/60'
                  }`}
                >
                  <div
                    className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      drawerTargetRole === 'Trainer'
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <UserCheck className="w-4 h-4 sm:w-5 sm:h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-0.5 sm:mb-1">
                      <span className="font-bold text-slate-900 text-xs sm:text-sm">Trainer</span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">
                        Instructor Track
                      </span>
                    </div>
                    <p className="text-[11px] sm:text-xs text-slate-500 leading-relaxed">
                      Manage course curriculums, organize live simulations, score assignments, evaluate trainees, and oversee competency metrics.
                    </p>
                  </div>
                </button>
              </div>

              {/* Confirmation Step */}
              {drawerTargetRole && (
                <div className="space-y-3 pt-3 border-t border-slate-200/80 animate-in fade-in duration-150">
                  {/* Transition visual */}
                  <div className="p-3 bg-blue-50/60 border border-blue-200/80 rounded-xl sm:rounded-2xl flex items-center justify-between">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-500 block">From</span>
                      <span className="font-bold text-slate-800 text-xs">{roleDrawerUser.role}</span>
                    </div>
                    <div className="flex items-center gap-1 text-blue-600 font-bold text-xs">
                      <ArrowRight className="w-4 h-4" />
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] uppercase font-bold text-blue-600 block">To</span>
                      <span className="font-bold text-blue-700 text-xs">{drawerTargetRole}</span>
                    </div>
                  </div>

                  {/* Justification input */}
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1 text-[11px] sm:text-xs">
                      Administrative Reason (Audit Log Reference)
                    </label>
                    <input
                      type="text"
                      value={drawerReason}
                      onChange={(e) => setDrawerReason(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-hidden focus:ring-2 focus:ring-blue-600/30"
                      placeholder="e.g., Routine departmental role reassignment"
                    />
                  </div>

                  {/* Verification Checkbox */}
                  <label className="flex items-start gap-2.5 p-2.5 sm:p-3 rounded-xl border border-slate-200 bg-slate-50/80 hover:bg-slate-50 cursor-pointer transition-colors">
                    <input
                      type="checkbox"
                      checked={drawerConfirmed}
                      onChange={(e) => setDrawerConfirmed(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                    <span className="text-[11px] sm:text-[11.5px] font-medium text-slate-700 leading-snug">
                      I confirm that as an Administrator, I have verified the credentials and authorization to modify <b>{roleDrawerUser.name}</b>'s role to <b>{drawerTargetRole}</b>.
                    </span>
                  </label>
                </div>
              )}
            </div>

            {/* Drawer Footer */}
            <div className="p-4 sm:p-6 border-t border-slate-100 flex items-center justify-end gap-2 bg-slate-50/50 shrink-0">
              <button
                type="button"
                onClick={() => setRoleDrawerUser(null)}
                className="px-3.5 py-2 sm:px-4 sm:py-2 border border-slate-200 hover:bg-slate-100 text-slate-600 font-semibold rounded-xl text-xs transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!drawerTargetRole || !drawerConfirmed}
                onClick={handleConfirmDrawerRoleChange}
                className="flex items-center gap-1.5 px-3.5 py-2 sm:px-4 sm:py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold rounded-xl text-xs transition-colors cursor-pointer shadow-xs"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Confirm Role</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. Rejection with Reason Modal */}
      {rejectionTargetUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-5 sm:p-6 pb-4 border-b border-slate-100 flex items-start justify-between bg-rose-50/40">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">
                    Reject {rejectionTargetUser.roleRequested} Registration
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {rejectionTargetUser.name} · {rejectionTargetUser.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRejectionTargetUser(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 sm:p-6 space-y-4 text-xs">
              <div className="p-3 bg-amber-50 border border-amber-200/80 rounded-xl text-amber-800 text-xs flex items-start gap-2.5">
                <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <p>
                  Please specify the departmental reason for rejection. This notification is archived in the IMD administration log and forwarded to the regional coordinator.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-2">
                  Select Administrative Reason
                </label>
                <div className="space-y-2">
                  {[
                    'Official IMD / MoES department email required',
                    'Incomplete educational or meteorological training credentials',
                    'Division designation mismatch with regional training roster',
                    'Duplicate registration request detected',
                    'Other',
                  ].map((reason) => (
                    <label
                      key={reason}
                      className={`flex items-center gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                        selectedRejectionReason === reason
                          ? 'border-rose-400 bg-rose-50/50 text-slate-900 font-medium'
                          : 'border-slate-200 bg-slate-50/40 hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <input
                        type="radio"
                        name="rejectionReason"
                        value={reason}
                        checked={selectedRejectionReason === reason}
                        onChange={(e) => setSelectedRejectionReason(e.target.value)}
                        className="text-rose-600 focus:ring-rose-500 cursor-pointer"
                      />
                      <span>{reason}</span>
                    </label>
                  ))}
                </div>
              </div>

              {selectedRejectionReason === 'Other' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Specific Reason / Directive Note
                  </label>
                  <textarea
                    rows={3}
                    value={customRejectionNote}
                    onChange={(e) => setCustomRejectionNote(e.target.value)}
                    placeholder="Provide specific justification (e.g. Jurisdiction reassigned to New Delhi HQ)..."
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-rose-500/30"
                  />
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 sm:p-6 pt-3 border-t border-slate-100 flex items-center justify-end gap-2 bg-slate-50/50">
              <button
                type="button"
                onClick={() => setRejectionTargetUser(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl border border-slate-200 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRejectionWithReason}
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <X className="w-3.5 h-3.5" />
                <span>Confirm Rejection</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. Rejected Applications Log Modal */}
      {showRejectedLogModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="p-5 sm:p-6 pb-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900 text-base">Rejected Registrations Log</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Audit trail of declined trainer and trainee applications with stated reasons
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRejectedLogModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6 max-h-[60vh] overflow-y-auto divide-y divide-slate-100 text-xs">
              {rejectedRecords.length === 0 ? (
                <div className="text-center py-8 text-slate-400">No rejected applications recorded.</div>
              ) : (
                rejectedRecords.map((r) => (
                  <div key={r.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900">{r.name}</span>
                        <span className="text-[11px] text-slate-400">({r.email})</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-700">
                          {r.roleRequested}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400">{r.rejectedDate}</span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-slate-700">
                      <span className="font-semibold text-slate-800">Reason:</span> {r.reason}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="p-4 sm:p-6 pt-3 border-t border-slate-100 flex items-center justify-end bg-slate-50/50">
              <button
                type="button"
                onClick={() => setShowRejectedLogModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-xl border border-slate-200 transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
