import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { SUPPORTED_LOCALES, SupportedLocaleCode } from './supportedLocales';

const TIME_ZONE = 'Asia/Kolkata';

export function useFormatters() {
  const { i18n, t } = useTranslation('common');
  const locale = (i18n.language === 'hi' ? 'hi' : 'en') as SupportedLocaleCode;
  const config = SUPPORTED_LOCALES[locale] || SUPPORTED_LOCALES.en;
  const intlLocale = locale === 'hi' ? `hi-IN-u-nu-${config.numberingSystem}` : 'en-IN';

  return useMemo(() => {
    const toDate = (value: Date | string | number | null | undefined): Date | null => {
      if (value === null || value === undefined || value === '') return null;
      const d = value instanceof Date ? value : new Date(value);
      return Number.isNaN(d.getTime()) ? null : d;
    };

    const formatDate = (
      value: Date | string | number | null | undefined,
      options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' },
    ): string => {
      const d = toDate(value);
      if (!d) return '';
      return new Intl.DateTimeFormat(intlLocale, { timeZone: TIME_ZONE, ...options }).format(d);
    };

    const formatDateTime = (
      value: Date | string | number | null | undefined,
      options: Intl.DateTimeFormatOptions = {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      },
    ): string => {
      const d = toDate(value);
      if (!d) return '';
      return new Intl.DateTimeFormat(intlLocale, { timeZone: TIME_ZONE, ...options }).format(d);
    };

    const formatTime = (
      value: Date | string | number | null | undefined,
      options: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' },
    ): string => {
      const d = toDate(value);
      if (!d) return '';
      return new Intl.DateTimeFormat(intlLocale, { timeZone: TIME_ZONE, ...options }).format(d);
    };

    const formatRelativeTime = (value: Date | string | number | null | undefined): string => {
      const d = toDate(value);
      if (!d) return '';
      const diffSec = Math.round((d.getTime() - Date.now()) / 1000);
      const rtf = new Intl.RelativeTimeFormat(intlLocale, { numeric: 'auto' });
      const absSec = Math.abs(diffSec);
      if (absSec < 60) return rtf.format(diffSec, 'second');
      const diffMin = Math.round(diffSec / 60);
      if (Math.abs(diffMin) < 60) return rtf.format(diffMin, 'minute');
      const diffHr = Math.round(diffMin / 60);
      if (Math.abs(diffHr) < 24) return rtf.format(diffHr, 'hour');
      const diffDay = Math.round(diffHr / 24);
      if (Math.abs(diffDay) < 30) return rtf.format(diffDay, 'day');
      const diffMonth = Math.round(diffDay / 30);
      if (Math.abs(diffMonth) < 12) return rtf.format(diffMonth, 'month');
      return rtf.format(Math.round(diffMonth / 12), 'year');
    };

    const formatNumber = (value: number | null | undefined, options?: Intl.NumberFormatOptions): string => {
      if (value === null || value === undefined || Number.isNaN(value)) return '0';
      return new Intl.NumberFormat(intlLocale, options).format(value);
    };

    const formatPercent = (value: number | null | undefined, maximumFractionDigits = 0): string => {
      if (value === null || value === undefined || Number.isNaN(value)) return '0%';
      return new Intl.NumberFormat(intlLocale, {
        style: 'percent',
        maximumFractionDigits,
      }).format(value / 100);
    };

    const formatCompactNumber = (value: number | null | undefined): string => {
      if (value === null || value === undefined || Number.isNaN(value)) return '0';
      return new Intl.NumberFormat(intlLocale, { notation: 'compact', maximumFractionDigits: 1 }).format(value);
    };

    const formatDuration = (minutes: number | null | undefined): string => {
      if (!minutes || minutes <= 0) return t('duration.zero', { defaultValue: '0 min' });
      const hrs = Math.floor(minutes / 60);
      const mins = Math.round(minutes % 60);
      if (hrs > 0 && mins > 0) {
        return t('duration.hoursMinutes', { hours: formatNumber(hrs), minutes: formatNumber(mins), defaultValue: `${hrs} hr ${mins} min` });
      }
      if (hrs > 0) {
        return t('duration.hoursOnly', { count: hrs, hours: formatNumber(hrs), defaultValue: `${hrs} hr` });
      }
      return t('duration.minutesOnly', { count: mins, minutes: formatNumber(mins), defaultValue: `${mins} min` });
    };

    const formatList = (items: string[], type: 'conjunction' | 'disjunction' = 'conjunction'): string => {
      if (!items.length) return '';
      return new Intl.ListFormat(intlLocale, { style: 'long', type }).format(items);
    };

    const formatOrdinal = (n: number): string => {
      if (locale === 'hi') {
        return `${formatNumber(n)}`;
      }
      const pr = new Intl.PluralRules('en', { type: 'ordinal' });
      const suffixes: Record<string, string> = { one: 'st', two: 'nd', few: 'rd', other: 'th' };
      const rule = pr.select(n);
      return `${n}${suffixes[rule] || 'th'}`;
    };

    const collator = new Intl.Collator(intlLocale, { sensitivity: 'base', numeric: true });

    return {
      locale,
      intlLocale,
      formatDate,
      formatDateTime,
      formatTime,
      formatRelativeTime,
      formatNumber,
      formatPercent,
      formatCompactNumber,
      formatDuration,
      formatList,
      formatOrdinal,
      collator,
    };
  }, [intlLocale, locale, t]);
}
