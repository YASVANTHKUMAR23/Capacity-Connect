import React, { useState, useCallback } from 'react';
import { Eye, EyeOff, Shield, CloudSun } from 'lucide-react';
import { Screen, UserAccount } from '../../types';
import { authApi } from '../../services/authApi';
import { traineeApi } from '../../services/traineeApi';
import { trainerApi } from '../../services/trainerApi';
import { TurnstileWidget } from '../common/TurnstileWidget';

interface SignInScreenProps {
  onNavigate: (screen: Screen) => void;
  currentUser: UserAccount | null;
  setCurrentUser: (user: UserAccount | null) => void;
  showToast: (msg: string) => void;
  setVerificationEmail?: (email: string) => void;
}

export const SignInScreen: React.FC<SignInScreenProps> = ({
  onNavigate,
  setCurrentUser,
  showToast,
  setVerificationEmail,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [keepSignedIn, setKeepSignedIn] = useState(false);
  const [captchaToken, setCaptchaToken] = useState('1x00000000000000000000AA');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleTurnstileVerify = useCallback((token: string) => {
    setCaptchaToken(token);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim()) {
      setError('Please enter your email address');
      return;
    }
    if (!password) {
      setError('Please enter your password');
      return;
    }

    setIsLoading(true);

    try {
      // 100% Real Backend Authentication
      const response = await authApi.login({
        email: email.trim(),
        password,
        captchaToken,
        keepSignedIn,
      });

      const user = response.user;
      const role = user?.role?.toLowerCase() || 'trainee';

      const account: UserAccount = {
        firstName: user?.fullName?.split(' ')[0] || 'User',
        lastName: user?.fullName?.split(' ').slice(1).join(' ') || '',
        email: user?.email || email.trim(),
        organization: user?.organization || 'India Meteorological Department',
        role: role as any,
        status: user?.accountStatus?.toLowerCase() === 'active' ? 'approved' : 'pending',
        submittedDate: 'Active',
      };

      setCurrentUser(account);

      // 1. Admin Direct Login
      if (role === 'admin') {
        showToast('Welcome, Administrator. Logged into Admin Portal.');
        onNavigate('admin-portal');
        return;
      }

      // 2. Trainer Login
      if (role === 'trainer') {
        try {
          const trainerOnboarding = await trainerApi.getOnboardingState();
          if (trainerOnboarding.completed) {
            showToast(`Welcome, ${account.firstName}. Logged into Trainer Portal.`);
            onNavigate('trainer-portal');
          } else {
            showToast(`Welcome, ${account.firstName}! Complete your trainer onboarding to continue.`);
            onNavigate('trainer-setup');
          }
        } catch {
          showToast(`Welcome, ${account.firstName}. Logged into Trainer Portal.`);
          onNavigate('trainer-portal');
        }
        return;
      }

      // 3. Trainee login routes from persisted server onboarding status.
      let onboarding: { completed: boolean };
      try {
        onboarding = await traineeApi.getOnboardingState();
      } catch (onboardingErr: any) {
        setError(onboardingErr?.message || 'Unable to verify onboarding status. Please try again.');
        return;
      }
      if (onboarding.completed) {
        showToast(`Welcome back, ${account.firstName}. Logged into Trainee Portal.`);
        onNavigate('trainee-portal');
      } else {
        showToast(`Welcome, ${account.firstName}! Continue your profile setup.`);
        onNavigate('trainee-setup');
      }
    } catch (err: any) {
      // Handle strict backend error codes
      if (err?.code === 'EMAIL_NOT_VERIFIED') {
        if (typeof window !== 'undefined') {
          sessionStorage.setItem('cc_verify_email', email.trim());
        }
        if (setVerificationEmail) {
          setVerificationEmail(email.trim());
        }
        showToast('Your email is not verified. Please enter the 6-digit OTP code.');
        onNavigate('verify-otp');
        return;
      }

      if (err?.code === 'ACCOUNT_PENDING_APPROVAL') {
        setCurrentUser({
          firstName: 'Officer',
          lastName: 'IMD',
          email: email.trim(),
          organization: 'India Meteorological Department',
          role: 'trainee',
          status: 'pending',
          submittedDate: 'Pending Review',
        });
        showToast('Your account is awaiting administrator approval.');
        onNavigate('pending-approval');
        return;
      }

      if (err?.code === 'ACCOUNT_REJECTED') {
        setError('This account registration request was declined by the administrator.');
        return;
      }

      if (err?.code === 'ACCOUNT_SUSPENDED') {
        setError('Your account has been suspended by an administrator.');
        return;
      }

      if (err?.code === 'INVALID_CREDENTIALS') {
        setError('Invalid email or password. Please verify your credentials.');
        return;
      }

      setError(err?.message || 'Authentication failed. Please check your credentials.');
    } finally {
      setIsLoading(false);
    }
  };

  const fillCredentials = (userEmail: string, userPass: string) => {
    setEmail(userEmail);
    setPassword(userPass);
    setError(null);
  };

  return (
    <div className="w-full max-w-[420px] mx-auto px-4">
      {/* Title block */}
      <div className="mb-7">
        <h1 className="text-[32px] font-bold text-slate-900 tracking-tight leading-tight">
          Sign in
        </h1>
        <p className="text-[15px] text-slate-500 mt-2 font-normal leading-relaxed">
          Access the IMD Capacity Building & Training Portal with your credentials.
        </p>
      </div>

      {/* Error alert */}
      {error && (
        <div className="mb-5 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Form */}
      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label 
            htmlFor="email" 
            className="block text-sm font-medium text-slate-800 mb-1.5"
          >
            Official Email
          </label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@imd.gov.in"
            className="w-full px-3.5 py-2.5 bg-white border border-blue-600/80 rounded-lg text-slate-900 text-sm placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 transition-all shadow-xs"
            autoComplete="email"
          />
        </div>

        <div>
          <label 
            htmlFor="password" 
            className="block text-sm font-medium text-slate-800 mb-1.5"
          >
            Password
          </label>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full px-3.5 py-2.5 pr-10 bg-white border border-slate-300 rounded-lg text-slate-900 text-sm placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 transition-all shadow-xs"
              autoComplete="current-password"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 focus:outline-hidden"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* Checkbox and Forgot password */}
        <div className="flex items-center justify-between pt-0.5">
          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={keepSignedIn}
              onChange={(e) => setKeepSignedIn(e.target.checked)}
              className="w-4 h-4 rounded text-slate-900 bg-white border-slate-300 focus:ring-slate-900 focus:ring-offset-0 accent-slate-900 cursor-pointer"
            />
            <span className="text-sm text-slate-700">Keep me signed in</span>
          </label>

          <button
            type="button"
            onClick={() => onNavigate('forgot-password')}
            className="text-sm font-medium text-blue-600 hover:text-blue-700 focus:outline-hidden hover:underline transition-colors"
          >
            Forgot password?
          </button>
        </div>

        {/* Cloudflare Turnstile Captcha Widget */}
        <TurnstileWidget onVerify={handleTurnstileVerify} />

        {/* Submit button */}
        <button
          type="submit"
          disabled={isLoading}
          className="w-full bg-[#181c24] hover:bg-[#242b38] active:bg-[#12151b] text-white py-3 rounded-lg font-medium text-sm transition-all shadow-xs cursor-pointer disabled:opacity-60 flex items-center justify-center"
        >
          {isLoading ? (
            <span className="inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            'Sign in'
          )}
        </button>
      </form>

      {/* Footer link */}
      <div className="text-center mt-7 text-sm text-slate-600 font-normal">
        New to Capacity Connect?{' '}
        <button
          type="button"
          onClick={() => onNavigate('signup')}
          className="text-blue-600 hover:text-blue-700 font-medium hover:underline focus:outline-hidden transition-colors"
        >
          Create an account
        </button>
      </div>

    
      {/* Development-only Role Pre-fill Helpers */}
      {import.meta.env.DEV && (
        <div className="mt-8 pt-5 border-t border-slate-200/80 flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => fillCredentials('admin@imd.gov.in', 'Admin@Capacity2026!')}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-medium text-xs transition-colors cursor-pointer"
          >
            <Shield className="w-3.5 h-3.5 text-slate-600" />
            <span>Fill Admin: admin@imd.gov.in</span>
          </button>
          <button
            type="button"
            onClick={() => fillCredentials('ravi.menon@imd.gov.in', 'Trainer@Capacity2026!')}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-blue-200 bg-blue-50/80 hover:bg-blue-100/90 text-blue-900 font-semibold text-xs transition-colors cursor-pointer shadow-2xs"
          >
            <CloudSun className="w-3.5 h-3.5 text-blue-600" />
            <span>Fill Trainer: ravi.menon@imd.gov.in</span>
          </button>
          <button
            type="button"
            onClick={() => fillCredentials('asha.verma@imd.gov.in', 'Trainee@Capacity2026!')}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-indigo-200 bg-indigo-50/90 hover:bg-indigo-100 text-indigo-900 font-semibold text-xs transition-colors cursor-pointer shadow-2xs"
          >
            <span className="w-2 h-2 rounded-full bg-indigo-600" />
            <span>Fill Trainee: asha.verma@imd.gov.in</span>
          </button>
          <button
            type="button"
            onClick={() => fillCredentials('new.trainee@imd.gov.in', 'Trainee@Capacity2026!')}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-emerald-200 bg-emerald-50/90 hover:bg-emerald-100 text-emerald-900 font-semibold text-xs transition-colors cursor-pointer shadow-2xs"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-600" />
            <span>Fill Trainee Onboarding: new.trainee@imd.gov.in</span>
          </button>
        </div>
      )}
</div>
  );
};
