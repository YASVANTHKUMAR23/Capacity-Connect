import React from 'react';
import { Globe } from 'lucide-react';
import { PortalLanguageOption } from '../../context/createPortalTranslationContext';

interface PortalLanguageDropdownProps {
  language: string;
  languages: PortalLanguageOption[];
  onChange: (lang: string) => void;
  className?: string;
}

export const PortalLanguageDropdown: React.FC<PortalLanguageDropdownProps> = ({
  language,
  languages,
  onChange,
  className = '',
}) => {
  return (
    <div
      data-no-translate="true"
      className={`inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-1 text-xs shadow-xs ${className}`}
      role="group"
      aria-label="Portal language selector"
    >
      <Globe className="w-3.5 h-3.5 text-slate-500 shrink-0" />
      <select
        value={language}
        onChange={(e) => onChange(e.target.value)}
        className="bg-transparent text-slate-700 font-semibold focus:outline-none cursor-pointer pr-1"
        aria-label="Language"
      >
        {languages.map((item) => (
          <option key={item.code} value={item.code}>
            {item.nativeLabel}
          </option>
        ))}
      </select>
    </div>
  );
};
