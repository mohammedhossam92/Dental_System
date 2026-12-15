import { translations, type Language } from './translations';
import { uiStringsAr, uiStringsEn } from './uiStrings';

export function currentLanguage(): Language {
  const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('language') : null;
  return saved === 'ar' ? 'ar' : 'en';
}

/**
 * Looks a key up in the language tables. Keys may be short ids ('addStudent')
 * or the English sentence itself ('Student updated'), in which case English
 * falls back to the key and Arabic comes from the UI string table.
 */
export function translate(key: string, language: Language = currentLanguage()): string {
  if (!key) return key;
  const dict = translations[language] as Record<string, string>;
  const en = translations.en as Record<string, string>;
  if (language === 'ar') return dict[key] || uiStringsAr[key] || en[key] || uiStringsEn[key] || key;
  return dict[key] || uiStringsEn[key] || key;
}
