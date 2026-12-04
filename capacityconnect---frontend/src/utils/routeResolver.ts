import { AdminTab, Screen, TraineeTab, TrainerTab } from '../types';

export const VALID_SCREENS: Screen[] = [
  'login',
  'signup',
  'verify-otp',
  'forgot-password',
  'check-email',
  'reset-password',
  'pending-approval',
  'access-denied',
  'trainer-portal',
  'admin-portal',
  'trainee-portal',
  'trainee-setup',
  'trainee-take-assessment',
];

export const PROTECTED_SCREENS: Screen[] = [
  'trainer-portal',
  'admin-portal',
  'trainee-portal',
  'trainee-setup',
  'trainee-take-assessment',
];

export const ADMIN_TABS: AdminTab[] = [
  'dashboard',
  'courses',
  'trainers',
  'trainees',
  'role-management',
  'announcements',
  'analytics',
  'competency',
  'settings',
  'profile',
];

export const TRAINER_TABS: TrainerTab[] = [
  'dashboard',
  'my-courses',
  'assessments',
  'trainees',
  'trainer-library',
  'feedback',
  'notifications',
  'profile',
];

export const TRAINEE_TABS: TraineeTab[] = [
  'dashboard',
  'my-courses',
  'course-catalog',
  'course-detail',
  'course-player',
  'course-feedback',
  'assessments',
  'assessment-result',
  'my-competency',
  'mentors',
  'library',
  'certificates',
  'notifications',
  'profile',
];

export function getStoredUserRole(): string | null {
  try {
    const raw =
      localStorage.getItem('cc_user') ||
      localStorage.getItem('user') ||
      localStorage.getItem('auth_user');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.role) return String(parsed.role).toUpperCase();
    }
    const token = localStorage.getItem('cc_access_token') || localStorage.getItem('accessToken');
    if (token && token.split('.').length === 3) {
      const payload = JSON.parse(atob(token.split('.')[1]));
      if (payload?.role) return String(payload.role).toUpperCase();
    }
  } catch {
    // ignore
  }
  return null;
}

export function resolveRouteFromLocation(
  pathname: string,
  search: string,
  hasToken: boolean,
  role: string | null,
): {
  screen: Screen;
  tab: string | null;
  unauthorizedRedirect: boolean;
} {
  const rawPath = pathname.replace(/^\//, '').split('/')[0];
  const searchParams = new URLSearchParams(search);
  const tabParam = searchParams.get('tab');

  let screen: Screen =
    rawPath && VALID_SCREENS.includes(rawPath as Screen)
      ? (rawPath as Screen)
      : hasToken
      ? ((localStorage.getItem('cc_active_screen') as Screen) || 'login')
      : 'login';

  let unauthorizedRedirect = false;

  if (PROTECTED_SCREENS.includes(screen) && !hasToken) {
    return { screen: 'login', tab: null, unauthorizedRedirect: true };
  }

  if (hasToken && role && PROTECTED_SCREENS.includes(screen)) {
    if (role === 'ADMIN' && screen !== 'admin-portal') {
      screen = 'admin-portal';
      unauthorizedRedirect = true;
    } else if (role === 'TRAINER' && screen !== 'trainer-portal') {
      screen = 'trainer-portal';
      unauthorizedRedirect = true;
    } else if (
      role === 'TRAINEE' &&
      !['trainee-portal', 'trainee-setup', 'trainee-take-assessment'].includes(screen)
    ) {
      screen = 'trainee-portal';
      unauthorizedRedirect = true;
    }
  }

  let tab: string | null = null;
  if (screen === 'admin-portal') {
    tab = tabParam && ADMIN_TABS.includes(tabParam as AdminTab) ? tabParam : 'dashboard';
  } else if (screen === 'trainer-portal') {
    tab = tabParam && TRAINER_TABS.includes(tabParam as TrainerTab) ? tabParam : 'dashboard';
  } else if (screen === 'trainee-portal') {
    tab = tabParam && TRAINEE_TABS.includes(tabParam as TraineeTab) ? tabParam : 'dashboard';
  }

  return { screen, tab, unauthorizedRedirect };
}
