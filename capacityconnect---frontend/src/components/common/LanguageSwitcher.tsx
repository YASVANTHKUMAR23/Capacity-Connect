import React from 'react';
import { Globe } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { SupportedLocaleCode } from '../../i18n/supportedLocales';

interface LanguageSwitcherProps {
  className?: string;
  onLanguageChange?: (lang: 'English' | 'Hindi') => void;
  showToast?: (msg: string) => void;
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({
  className = '',
  onLanguageChange,
}) => {
  const { locale, setLocale, supportedLocales } = useI18n();

  const handleChange = (next: SupportedLocaleCode) => {
    setLocale(next);
    if (onLanguageChange) {
      onLanguageChange(next === 'hi' ? 'Hindi' : 'English');
    }
  };

  return (
    <div
      className={`inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-1 text-xs shadow-xs ${className}`}
      role="group"
      aria-label="Language selector"
    >
      <Globe className="w-3.5 h-3.5 text-slate-500 shrink-0" />
      <select
        value={locale}
        onChange={(e) => handleChange(e.target.value as SupportedLocaleCode)}
        className="bg-transparent text-slate-700 font-semibold focus:outline-none cursor-pointer pr-1"
        aria-label="Language"
      >
        {supportedLocales.map((item) => (
          <option key={item.code} value={item.code}>
            {item.nativeName}
          </option>
        ))}
      </select>
    </div>
  );
};
