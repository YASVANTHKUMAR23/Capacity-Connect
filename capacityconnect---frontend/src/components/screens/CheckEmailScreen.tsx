import React, { useState, useCallback } from 'react';
import { Mail, Loader2 } from 'lucide-react';
import { Screen } from '../../types';
import { authApi } from '../../services/authApi';
import { TurnstileWidget } from '../common/TurnstileWidget';

interface CheckEmailScreenProps {
  onNavigate: (screen: Screen) => void;
  resetEmail: string;
  setEmailModalOpen: (open: boolean) => void;
  showToast: (msg: string) => void;
}

export const CheckEmailScreen: React.FC<CheckEmailScreenProps> = ({
  onNavigate,
  resetEmail,
  showToast,
}) => {
  const storedEmail =
    typeof window !== 'undefined' ? sessionStorage.getItem('cc_reset_email') || '' : '';
  const targetEmail = resetEmail || storedEmail;
  const displayEmail = targetEmail || 'your official email';
  const [captchaToken, setCaptchaToken] = useState('1x00000000000000000000AA');
  const [isResending, setIsResending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleTurnstileVerify = useCallback((token: string) => {
    setCaptchaToken(token);
  }, []);

  const handleResend = async () => {
    setError(null);
    if (!targetEmail) {
      onNavigate('forgot-password');
      return;
    }
    setIsResending(true);
    try {
      await authApi.forgotPassword(targetEmail, captchaToken);
      showToast(`New reset link has been dispatched to ${targetEmail}`);
    } catch (err: any) {
      setError(err?.message || 'Unable to resend reset link. Please try again.');
    } finally {
      setIsResending(false);
    }
  };

  return (
    <div className="w-full max-w-[420px] mx-auto px-4">
      {/* Icon */}
      <div className="w-10 h-10 rounded-lg border border-slate-200/90 bg-white flex items-center justify-center text-slate-800 shadow-xs mb-6">
        <Mail className="w-4 h-4 stroke-[1.8]" />
      </div>

      {/* Title */}
      <div className="mb-6">
        <h1 className="text-[32px] font-bold text-slate-900 tracking-tight leading-tight">
          Check your email
        </h1>
        <p className="text-[15px] text-slate-500 mt-2 font-normal leading-relaxed">
          We sent a reset link to <span className="font-semibold text-slate-800">{displayEmail}</span>. The link expires in 15 minutes.
        </p>
      </div>

      {error && (
        <div className="mb-5 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Actions */}
      <div className="space-y-3">
        {targetEmail ? (
          <>
            <TurnstileWidget onVerify={handleTurnstileVerify} />
            <button
              type="button"
              disabled={isResending}
              onClick={() => void handleResend()}
              className="w-full bg-[#181c24] hover:bg-[#242b38] active:bg-[#12151b] disabled:opacity-60 text-white py-3 rounded-lg font-medium text-sm transition-all shadow-xs cursor-pointer flex items-center justify-center gap-2"
            >
              {isResending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Sending...</span>
                </>
              ) : (
                'Resend link'
              )}
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => onNavigate('forgot-password')}
            className="w-full bg-[#181c24] hover:bg-[#242b38] text-white py-3 rounded-lg font-medium text-sm transition-all shadow-xs cursor-pointer flex items-center justify-center"
          >
            Enter your email to request a reset link
          </button>
        )}
      </div>

      {/* Back to sign in */}
      <div className="text-center mt-6">
        <button
          type="button"
          onClick={() => onNavigate('login')}
          className="text-sm font-medium text-blue-600 hover:text-blue-700 hover:underline transition-colors focus:outline-hidden"
        >
          Back to sign in
        </button>
      </div>
    </div>
  );
};
