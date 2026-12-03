import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { normalizeLocale, SUPPORTED_LOCALES, SupportedLocaleCode } from './supportedLocales';

export const STORAGE_KEY = 'cc_language';

export const NAMESPACES = [
  'common',
  'auth',
  'layout',
  'dashboard',
  'courses',
  'courseDetail',
  'coursePlayer',
  'assessments',
  'assessmentRun',
  'competency',
  'mentors',
  'library',
  'certificates',
  'profile',
  'onboarding',
  'notifications',
  'assistant',
  'errors',
  'validation',
  'enums',
  'charts',
] as const;

export type I18nNamespace = (typeof NAMESPACES)[number];

const localeModules = import.meta.glob('./locales/**/*.json');

function toPseudo(str: string): string {
  const map: Record<string, string> = {
    a: 'á', b: 'ƀ', c: 'ç', d: 'ď', e: 'é', f: 'ƒ', g: 'ĝ', h: 'ĥ',
    i: 'î', j: 'ĵ', k: 'ķ', l: 'ļ', m: 'ɱ', n: 'ñ', o: 'ö', p: 'þ',
    q: 'q', r: 'ŕ', s: 'š', t: 'ţ', u: 'û', v: 'ṽ', w: 'ŵ', x: 'ẋ',
    y: 'ý', z: 'ž', A: 'Á', B: 'Ɓ', C: 'Ç', D: 'Ď', E: 'É', F: 'Ƒ',
    G: 'Ĝ', H: 'Ĥ', I: 'Î', J: 'Ĵ', K: 'Ķ', L: 'Ļ', M: 'M', N: 'Ñ',
    O: 'Ö', P: 'Þ', Q: 'Q', R: 'Ŕ', S: 'Š', T: 'Ţ', U: 'Û', V: 'Ṽ',
    W: 'Ŵ', X: 'Ẋ', Y: 'Ý', Z: 'Ž',
  };
  const transformed = str.replace(/\{\{[^}]+\}\}|[a-zA-Z]/g, (m) =>
    m.startsWith('{{') ? m : map[m] || m,
  );
  return `[!! ${transformed} !!]`;
}

function pseudoTransformObj(obj: unknown): unknown {
  if (typeof obj === 'string') return toPseudo(obj);
  if (Array.isArray(obj)) return obj.map(pseudoTransformObj);
  if (obj && typeof obj === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      out[k] = pseudoTransformObj(v);
    }
    return out;
  }
  return obj;
}

const lazyBackend = {
  type: 'backend' as const,
  init() {},
  read(language: string, namespace: string, callback: (err: any, data?: any) => void) {
    const isPseudo = language === 'pseudo';
    const targetLang = isPseudo ? 'en' : normalizeLocale(language);
    const key = `./locales/${targetLang}/${namespace}.json`;
    const loader = localeModules[key];
    if (!loader) {
      callback(null, {});
      return;
    }
    loader()
      .then((mod: any) => {
        const data = mod?.default ?? mod ?? {};
        callback(null, isPseudo ? pseudoTransformObj(data) : data);
      })
      .catch((err) => callback(err, {}));
  },
};

export function isPseudoMode(): boolean {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('lang') === 'pseudo';
  } catch {
    return false;
  }
}

export function resolveInitialLocale(userPreferredLocale?: string | null, portalDefault?: string | null): SupportedLocaleCode {
  try {
    const params = new URLSearchParams(window.location.search);
    const queryLang = params.get('lang');
    if (queryLang && queryLang !== 'pseudo') {
      return normalizeLocale(queryLang);
    }
  } catch {}

  if (userPreferredLocale) {
    return normalizeLocale(userPreferredLocale);
  }

  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return normalizeLocale(saved);
  } catch {}

  if (typeof navigator !== 'undefined' && navigator.language) {
    if (navigator.language.toLowerCase().startsWith('hi')) return 'hi';
  }

  if (portalDefault) {
    return normalizeLocale(portalDefault);
  }

  return 'en';
}

export function applyDocumentLocale(locale: SupportedLocaleCode) {
  const cfg = SUPPORTED_LOCALES[locale] || SUPPORTED_LOCALES.en;
  document.documentElement.lang = cfg.code;
  document.documentElement.dir = cfg.dir;
  document.documentElement.style.setProperty('--app-font-family', cfg.fontStack);
}

const initialLng = isPseudoMode() ? 'pseudo' : resolveInitialLocale();
applyDocumentLocale(initialLng === 'pseudo' ? 'en' : initialLng);

export const i18nReady = i18n
  .use(lazyBackend)
  .use(initReactI18next)
  .init({
    lng: initialLng,
    fallbackLng: 'en',
    ns: NAMESPACES as unknown as string[],
    defaultNS: 'common',
    partialBundledLanguages: true,
    saveMissing: import.meta.env.DEV,
    missingKeyHandler: import.meta.env.DEV
      ? (lngs, ns, key) => {
          console.warn(`[i18n] Missing key: ${ns}:${key} for [${lngs.join(', ')}]`);
        }
      : undefined,
    interpolation: {
      escapeValue: false,
    },
    react: {
      useSuspense: false,
    },
  });

export function setAppLanguage(lang: SupportedLocaleCode) {
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {}
  applyDocumentLocale(lang);
  return i18n.changeLanguage(isPseudoMode() ? 'pseudo' : lang);
}

export default i18n;
