import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  applyDocumentLocale,
  i18nReady,
  isPseudoMode,
  resolveInitialLocale,
  setAppLanguage,
} from './index';
import {
  LocaleConfig,
  SUPPORTED_LOCALE_LIST,
  SupportedLocaleCode,
} from './supportedLocales';

interface I18nContextValue {
  locale: SupportedLocaleCode;
  setLocale: (locale: SupportedLocaleCode) => Promise<void>;
  supportedLocales: LocaleConfig[];
  isReady: boolean;
}

const I18nContext = createContext<I18nContextValue | undefined>(undefined);

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { t } = useTranslation('common');
  const [locale, setLocaleState] = useState<SupportedLocaleCode>(() => resolveInitialLocale());
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    i18nReady.then(() => setIsReady(true));
  }, []);

  useEffect(() => {
    applyDocumentLocale(locale);
    if (isReady) {
      const title = t('meta.title', { defaultValue: 'Capacity Connect · IMD' });
      document.title = title;
      const metaDesc = document.querySelector('meta[name="description"]');
      if (metaDesc) {
        metaDesc.setAttribute(
          'content',
          t('meta.description', {
            defaultValue: 'Capacity Connect — Meteorological Training & Competency Portal',
          }),
        );
      }
    }
  }, [locale, isReady, t]);

  const setLocale = useCallback(async (next: SupportedLocaleCode) => {
    setLocaleState(next);
    await setAppLanguage(next);
    if (isPseudoMode()) {
      applyDocumentLocale(next);
    }
  }, []);

  return (
    <I18nContext.Provider
      value={{
        locale,
        setLocale,
        supportedLocales: SUPPORTED_LOCALE_LIST,
        isReady,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
};

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within I18nProvider');
  }
  return ctx;
}
