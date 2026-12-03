import { TFunction } from 'i18next';

export function getLocaleCode(lang: string): string {
  return lang === 'hi' || lang === 'Hindi' ? 'hi-IN' : 'en-IN';
}

export function formatLocalizedNumber(value: number, lang: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(getLocaleCode(lang), options).format(value);
}

export function formatLocalizedDate(
  value: string | Date,
  lang: string,
  options: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short', year: 'numeric' },
): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat(getLocaleCode(lang), options).format(date);
}

export function translateStatus(status: string, t: TFunction): string {
  const key = (status || '').trim().toUpperCase().replace(/\s+/g, '_');
  const map: Record<string, string> = {
    ACTIVE: 'status.ACTIVE',
    PUBLISHED: 'status.PUBLISHED',
    DRAFT: 'status.DRAFT',
    INACTIVE: 'status.INACTIVE',
    ARCHIVED: 'status.ARCHIVED',
    COMPLETED: 'status.COMPLETED',
    IN_PROGRESS: 'status.IN_PROGRESS',
    PENDING: 'status.PENDING',
  };
  return map[key] ? t(map[key]) : status;
}

export function translateCategory(category: string, t: TFunction): string {
  const key = (category || '').trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_');
  const map: Record<string, string> = {
    METEOROLOGY: 'categories.METEOROLOGY',
    GENERAL_METEOROLOGY: 'categories.GENERAL_METEOROLOGY',
    TROPICAL_METEOROLOGY: 'categories.TROPICAL_METEOROLOGY',
    OBSERVATIONAL_METEOROLOGY: 'categories.OBSERVATIONAL_METEOROLOGY',
    SYNOPTIC_METEOROLOGY: 'categories.SYNOPTIC_METEOROLOGY',
    REMOTE_SENSING: 'categories.REMOTE_SENSING',
  };
  return map[key] ? t(map[key]) : category;
}
