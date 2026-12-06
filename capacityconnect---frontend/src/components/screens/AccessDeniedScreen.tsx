import React, { useState } from 'react';
import { Lock, Loader2 } from 'lucide-react';
import { Screen, UserAccount } from '../../types';
import { authApi } from '../../services/authApi';

interface AccessDeniedScreenProps {
  onNavigate: (screen: Screen) => void;
  currentUser: UserAccount | null;
  setCurrentUser: (user: UserAccount | null) => void;
  showToast: (msg: string) => void;
}

export const AccessDeniedScreen: React.FC<AccessDeniedScreenProps> = ({
  onNavigate,
  currentUser,
  setCurrentUser,
  showToast,
}) => {
  const userRole = currentUser?.role || 'trainee';
  const [isSwitching, setIsSwitching] = useState(false);

  const handleGoToDashboard = () => {
    if (!currentUser) {
      onNavigate('login');
      return;
    }
    if (currentUser.role === 'admin') {
      onNavigate('admin-portal');
    } else if (currentUser.role === 'trainer') {
      onNavigate('trainer-portal');
    } else {
      onNavigate('trainee-portal');
    }
  };

  const handleSwitchAccount = async () => {
    if (isSwitching) return;
    setIsSwitching(true);
    try {
      await authApi.logout();
      setCurrentUser(null);
      showToast('Signed out. Please sign in with an authorized account.');
      onNavigate('login');
    } finally {
      setIsSwitching(false);
    }
  };

  return (
    <div className="w-full max-w-[420px] mx-auto px-4">
      {/* Icon */}
      <div className="w-10 h-10 rounded-lg border border-slate-200/90 bg-white flex items-center justify-center text-slate-800 shadow-xs mb-6">
        <Lock className="w-4 h-4 stroke-[1.8]" />
      </div>

      {/* Title */}
      <div className="mb-8">
        <h1 className="text-[32px] font-bold text-slate-900 tracking-tight leading-tight">
          You don't have access to this page
        </h1>
        <p className="text-[15px] text-slate-500 mt-2 font-normal leading-relaxed">
          Your account is signed in as a {userRole} and does not have permission to view this section.
        </p>
      </div>

      {/* Actions */}
      <div className="space-y-3">
        <button
          type="button"
          onClick={handleGoToDashboard}
          className="w-full bg-[#181c24] hover:bg-[#242b38] active:bg-[#12151b] text-white py-3 rounded-lg font-medium text-sm transition-all shadow-xs cursor-pointer flex items-center justify-center"
        >
          Go to my dashboard
        </button>

        <button
          type="button"
          disabled={isSwitching}
          onClick={() => void handleSwitchAccount()}
          className="w-full bg-white hover:bg-slate-50 active:bg-slate-100 disabled:opacity-60 text-slate-900 border border-slate-200/90 py-2.5 rounded-lg font-medium text-sm transition-all shadow-xs cursor-pointer flex items-center justify-center gap-2"
        >
          {isSwitching ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Signing out...</span>
            </>
          ) : (
            'Switch account'
          )}
        </button>
      </div>
    </div>
  );
};
