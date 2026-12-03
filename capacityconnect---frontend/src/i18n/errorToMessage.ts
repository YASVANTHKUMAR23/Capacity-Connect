import i18n from './index';

export interface StructuredApiError {
  code?: string;
  message?: string;
  params?: Record<string, unknown>;
}

export function errorToMessage(err: unknown): string {
  if (!err) return i18n.t('errors:GENERIC');

  const anyErr = err as StructuredApiError;
  if (anyErr.code) {
    const key = `errors:${anyErr.code}`;
    if (i18n.exists(key)) {
      return i18n.t(key, anyErr.params || {});
    }
  }

  if (anyErr instanceof TypeError && anyErr.message?.toLowerCase().includes('fetch')) {
    return i18n.t('errors:NETWORK_ERROR');
  }

  return i18n.t('errors:GENERIC');
}
