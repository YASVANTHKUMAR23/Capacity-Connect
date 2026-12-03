export type SupportedLocaleCode = 'en' | 'hi';

export interface LocaleConfig {
  code: SupportedLocaleCode;
  englishName: string;
  nativeName: string;
  dir: 'ltr' | 'rtl';
  numberingSystem: 'latn' | 'deva';
  fontStack: string;
}

export const SUPPORTED_LOCALES: Record<SupportedLocaleCode, LocaleConfig> = {
  en: {
    code: 'en',
    englishName: 'English',
    nativeName: 'English',
    dir: 'ltr',
    numberingSystem: 'latn',
    fontStack: "'Plus Jakarta Sans', 'Noto Sans Devanagari', system-ui, -apple-system, sans-serif",
  },
  hi: {
    code: 'hi',
    englishName: 'Hindi',
    nativeName: 'हिन्दी',
    dir: 'ltr',
    numberingSystem: 'latn',
    fontStack: "'Plus Jakarta Sans', 'Noto Sans Devanagari', 'Kohinoor Devanagari', system-ui, sans-serif",
  },
};

export const SUPPORTED_LOCALE_LIST: LocaleConfig[] = Object.values(SUPPORTED_LOCALES);

export function normalizeLocale(input?: string | null): SupportedLocaleCode {
  if (!input) return 'en';
  const lower = input.trim().toLowerCase();
  if (lower === 'hi' || lower === 'hindi' || lower.startsWith('hi-')) {
    return 'hi';
  }
  return 'en';
}
