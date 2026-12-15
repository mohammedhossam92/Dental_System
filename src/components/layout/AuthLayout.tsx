import React, { useState } from 'react';
import { useDarkMode } from '../../context/DarkModeContext';
import { Eye, EyeOff, Languages, Moon, Sun } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { BrandMark } from './AppShell';

/** Shared frame for the sign-in and sign-up screens. */
export function AuthLayout({ title, subtitle, children, footer }: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const { language, setLanguage, tr } = useLanguage();
  const { darkMode: dark, toggleDarkMode: toggleDark } = useDarkMode();

  return (
    <div className="relative flex min-h-screen flex-col bg-gray-50 dark:bg-gray-950">
      {/* Soft brand wash behind the card */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-brand-100/70 to-transparent dark:from-brand-950/50" />

      <header className="relative flex items-center justify-between px-4 py-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <BrandMark />
          <div className="leading-tight">
            <p className="text-sm font-semibold text-gray-900 dark:text-white">{tr('Dental Clinic', 'عيادة الأسنان')}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400">{tr('Management system', 'نظام الإدارة')}</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setLanguage(language === 'en' ? 'ar' : 'en')}
            className="btn btn-ghost btn-sm"
          >
            <Languages className="h-4 w-4" />
            {language === 'en' ? 'العربية' : 'English'}
          </button>
          <button type="button" onClick={toggleDark} className="icon-btn" aria-label={tr('Toggle dark mode', 'تبديل الوضع الداكن')}>
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      <main className="relative flex flex-1 items-start justify-center px-4 pb-12 pt-6 sm:items-center sm:pt-0">
        <div className="w-full max-w-sm">
          <div className="mb-6 text-center">
            <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">{title}</h1>
            {subtitle && <p className="mt-1.5 text-sm text-gray-500 dark:text-gray-400">{subtitle}</p>}
          </div>
          <div className="card p-5 shadow-card sm:p-6">{children}</div>
          {footer && <div className="mt-5 text-center text-sm text-gray-600 dark:text-gray-400">{footer}</div>}
        </div>
      </main>
    </div>
  );
}

/** Password input with a show/hide toggle. */
export function PasswordInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const { tr } = useLanguage();
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input {...props} type={visible ? 'text' : 'password'} className="input pe-10" />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute inset-y-0 end-0 grid w-10 place-items-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
        aria-label={visible ? tr('Hide password', 'إخفاء كلمة المرور') : tr('Show password', 'إظهار كلمة المرور')}
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

export function FormError({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return (
    <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
      {children}
    </div>
  );
}
