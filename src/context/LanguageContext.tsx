import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Language } from '../utils/translations';
import { translate } from '../utils/i18n';

type LanguageContextType = {
  language: Language;
  setLanguage: (lang: Language) => void;
  /** Translate a key or an English sentence. */
  t: (key: string) => string;
  /** Inline pair for one-off copy: tr('Save', 'حفظ'). */
  tr: (en: string, ar: string) => string;
  isRtl: boolean;
  /** Locale string for Intl / toLocale* calls. */
  locale: string;
};

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguage] = useState<Language>(() => {
    const saved = localStorage.getItem('language');
    return saved === 'ar' || saved === 'en' ? saved : 'en';
  });

  useEffect(() => {
    localStorage.setItem('language', language);
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = language;
  }, [language]);

  const t = useCallback((key: string) => translate(key, language), [language]);
  const tr = useCallback((en: string, ar: string) => (language === 'ar' ? ar : en), [language]);

  const value = useMemo(
    () => ({ language, setLanguage, t, tr, isRtl: language === 'ar', locale: language === 'ar' ? 'ar-EG' : 'en-GB' }),
    [language, t, tr]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (context === undefined) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
}
