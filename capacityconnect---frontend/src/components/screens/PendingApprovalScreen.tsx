import React, { useState } from 'react';
import { Clock, CheckCircle2, ArrowRight, Loader2 } from 'lucide-react';
import { Screen, UserAccount } from '../../types';
import { authApi } from '../../services/authApi';
import { traineeApi } from '../../services/traineeApi';

interface PendingApprovalScreenProps {
  onNavigate: (screen: Screen) => void;
  currentUser: UserAccount | null;
  showToast: (msg: string) => void;
}

export const PendingApprovalScreen: React.FC<PendingApprovalScreenProps> = ({
  onNavigate,
  currentUser,
  showToast,
}) => {
  const isApproved = currentUser?.status === 'approved';
  const name = `${currentUser?.firstName || ''} ${currentUser?.lastName || ''}`.trim() || 'Account holder';
  const role = currentUser?.role || 'trainee';
  const roleDisplay = role ? (role.charAt(0).toUpperCase() + role.slice(1)) : 'Trainee';
  const [isEntering, setIsEntering] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const submittedDate = currentUser?.submittedDate || '—';

  const handleSignOut = async () => {
    if (isSigningOut) return;
    setIsSigningOut(true);
    try {
      await authApi.logout();
      showToast('Signed out successfully.');
      onNavigate('login');
    } finally {
      setIsSigningOut(false);
    }
  };

  const handleEnterDashboard = async () => {
    if (isEntering) return;
    if (role === 'admin') {
      onNavigate('admin-portal');
      return;
    }
    if (role === 'trainer') {
      showToast(`Welcome to Trainer Portal, ${name}!`);
      onNavigate('trainer-portal');
      return;
    }
    setIsEntering(true);
    try {
      const onboarding = await traineeApi.getOnboardingState();
      if (onboarding.completed) {
        showToast(`Welcome to Trainee Portal, ${name}!`);
        onNavigate('trainee-portal');
      } else {
        showToast(`Welcome, ${name}! Let's complete your initial profile details.`);
        onNavigate('trainee-setup');
      }
    } catch (err: any) {
      showToast(err?.message || 'Unable to verify onboarding status. Please try again.');
    } finally {
      setIsEntering(false);
    }
  };

  return (
    <div className="w-full max-w-[420px] mx-auto px-4">
      {/* Icon */}
      {isApproved ? (
        <div className="w-10 h-10 rounded-lg border border-emerald-200 bg-emerald-50 flex items-center justify-center text-emerald-600 shadow-xs mb-6">
          <CheckCircle2 className="w-5 h-5 stroke-[2]" />
        </div>
      ) : (
        <div className="w-10 h-10 rounded-lg border border-slate-200/90 bg-white flex items-center justify-center text-slate-800 shadow-xs mb-6">
          <Clock className="w-4 h-4 stroke-[1.8]" />
        </div>
      )}

      {/* Title */}
      <div className="mb-6">
        <h1 className="text-[32px] font-bold text-slate-900 tracking-tight leading-tight">
          {isApproved ? 'Your account has been approved!' : 'Your account is awaiting approval'}
        </h1>
        <p className="text-[15px] text-slate-500 mt-2 font-normal leading-relaxed">
          {isApproved
            ? 'An administrator has approved your profile. You can now access your dashboard and explore all learning resources.'
            : 'An admin is reviewing your request. When the administrator approves your profile, you will be granted access to the dashboard and learning resources.'}
        </p>
      </div>

      {/* Info Card */}
      <div className="border border-slate-200/90 rounded-xl bg-white shadow-xs overflow-hidden mb-6 divide-y divide-slate-100">
        <div className="flex items-center justify-between px-4 py-3 text-sm">
          <span className="text-slate-500">Name</span>
          <span className="font-medium text-slate-900">{name}</span>
        </div>

        <div className="flex items-center justify-between px-4 py-3 text-sm">
          <span className="text-slate-500">Role requested</span>
          <span className="font-medium text-slate-900">{roleDisplay}</span>
        </div>

        <div className="flex items-center justify-between px-4 py-3 text-sm">
          <span className="text-slate-500">Submitted</span>
          <span className="font-medium text-slate-900">{submittedDate}</span>
        </div>

        <div className="flex items-center justify-between px-4 py-3 text-sm">
          <span className="text-slate-500">Status</span>
          {isApproved ? (
            <span className="px-3 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
              Approved
            </span>
          ) : (
            <span className="px-3 py-0.5 rounded-full text-xs font-medium bg-[#eef2ff] text-[#4338ca]">
              Pending review
            </span>
          )}
        </div>
      </div>

      {/* Action buttons */}
      <div className="space-y-2.5">
        {isApproved ? (
          <button
            type="button"
            disabled={isEntering}
            onClick={() => void handleEnterDashboard()}
            className="w-full bg-slate-900 hover:bg-slate-800 active:bg-black disabled:opacity-60 text-white py-2.5 rounded-lg font-medium text-sm transition-all shadow-xs cursor-pointer flex items-center justify-center gap-2"
          >
            {isEntering ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Entering...</span>
              </>
            ) : (
              <>
                <span>Enter {roleDisplay} Dashboard</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        ) : null}

        <button
          type="button"
          disabled={isSigningOut}
          onClick={() => void handleSignOut()}
          className="w-full bg-white hover:bg-slate-50 active:bg-slate-100 disabled:opacity-60 text-slate-900 border border-slate-200/90 py-2.5 rounded-lg font-medium text-sm transition-all shadow-xs cursor-pointer flex items-center justify-center gap-2"
        >
          {isSigningOut ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Signing out...</span>
            </>
          ) : (
            'Sign out'
          )}
        </button>
      </div>
    </div>
  );
};
