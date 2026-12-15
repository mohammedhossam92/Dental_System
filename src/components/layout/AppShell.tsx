import React, { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Clock,
  GraduationCap,
  LayoutDashboard,
  Languages,
  LogOut,
  Menu as MenuIcon,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Stethoscope,
  Sun,
  UserRound,
  X,
} from 'lucide-react';
import { useDarkMode } from '../../context/DarkModeContext';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useEscape } from '../../hooks/useDismiss';
import { Avatar, cx } from '../ui';

type NavItem = { path: string; icon: React.ElementType; label: string };

const sections: Array<{ label: string; items: NavItem[] }> = [
  {
    label: 'Clinic',
    items: [
      { path: '/', icon: LayoutDashboard, label: 'dashboard' },
      { path: '/patients', icon: UserRound, label: 'patients' },
      { path: '/waiting-list', icon: Clock, label: 'waitinglisttitle' },
    ],
  },
  {
    label: 'People',
    items: [
      { path: '/students', icon: GraduationCap, label: 'students' },
      { path: '/doctors', icon: Stethoscope, label: 'doctors' },
    ],
  },
  {
    label: 'Insights',
    items: [
      { path: '/reports', icon: BarChart3, label: 'reports' },
      { path: '/settings', icon: Settings, label: 'settings' },
    ],
  },
];

export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cx('inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white', className)}>
      {/* A simple tooth outline */}
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M12 5.5c-1.6-1.3-3.4-2-5-1.4C4.6 5 3.8 7.8 4.5 10.6c.5 2 1.2 3.3 1.6 5.3.4 2 .7 4.6 2.2 4.6 1.6 0 1.6-3.6 2.3-5.2.4-.9.9-1.3 1.4-1.3s1 .4 1.4 1.3c.7 1.6.7 5.2 2.3 5.2 1.5 0 1.8-2.6 2.2-4.6.4-2 1.1-3.3 1.6-5.3.7-2.8-.1-5.6-2.5-6.5-1.6-.6-3.4.1-5 1.4z" />
      </svg>
    </span>
  );
}

function SidebarContent({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const { t, tr } = useLanguage();
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const name = user?.user_metadata?.name || user?.email?.split('@')[0] || '';

  const handleSignOut = async () => {
    try {
      await signOut();
    } finally {
      navigate('/login');
    }
  };

  return (
    <div className="flex h-full flex-col">
      <div className={cx('flex h-16 items-center gap-3 px-4', collapsed && 'justify-center px-0')}>
        <BrandMark />
        {!collapsed && (
          <div className="min-w-0 leading-tight">
            <p className="truncate text-sm font-bold text-gray-900 dark:text-white">{tr('Dental Clinic', 'عيادة الأسنان')}</p>
            <p className="truncate text-xs text-gray-500 dark:text-gray-400">{tr('Management system', 'نظام الإدارة')}</p>
          </div>
        )}
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-3" aria-label={tr('Main', 'القائمة الرئيسية')}>
        {sections.map((section) => (
          <div key={section.label}>
            {!collapsed && (
              <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                {t(section.label)}
              </p>
            )}
            <ul className="space-y-0.5">
              {section.items.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.path}>
                    <NavLink
                      to={item.path}
                      end={item.path === '/'}
                      onClick={onNavigate}
                      title={collapsed ? t(item.label) : undefined}
                      className={({ isActive }) =>
                        cx(
                          'group flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors',
                          collapsed && 'justify-center px-0',
                          isActive
                            ? 'bg-brand-50 text-brand-800 dark:bg-brand-950 dark:text-brand-200'
                            : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-white'
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <Icon className={cx('h-[18px] w-[18px] shrink-0', isActive ? 'text-brand-600 dark:text-brand-300' : 'text-gray-400 group-hover:text-gray-600 dark:group-hover:text-gray-300')} />
                          {!collapsed && <span className="truncate">{t(item.label)}</span>}
                        </>
                      )}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className={cx('border-t border-gray-200 p-3 dark:border-gray-800', collapsed && 'px-2')}>
        <div className={cx('flex items-center gap-3 rounded-lg p-2', collapsed && 'flex-col p-0')}>
          <Avatar name={name} />
          {!collapsed && (
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">{name}</p>
              <p className="truncate text-xs text-gray-500 dark:text-gray-400">{user?.email}</p>
            </div>
          )}
          <button onClick={handleSignOut} className="icon-btn icon-btn-danger" title={t('signOut')} aria-label={t('signOut')}>
            <LogOut className="h-[18px] w-[18px] rtl:-scale-x-100" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { darkMode, toggleDarkMode } = useDarkMode();
  const { t, tr, language, setLanguage, isRtl } = useLanguage();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('sidebarCollapsed') === '1');
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => localStorage.setItem('sidebarCollapsed', collapsed ? '1' : '0'), [collapsed]);
  useEffect(() => setMobileOpen(false), [location.pathname]);
  useEscape(mobileOpen, () => setMobileOpen(false));

  const current = sections.flatMap((s) => s.items).find((i) => (i.path === '/' ? location.pathname === '/' : location.pathname.startsWith(i.path)));

  useEffect(() => {
    const base = tr('Dental Clinic', 'عيادة الأسنان');
    document.title = current ? `${t(current.label)} · ${base}` : base;
  }, [current, t, tr]);

  const CollapseIcon = collapsed !== isRtl ? PanelLeftOpen : PanelLeftClose;

  return (
    <div className="min-h-screen">
      {/* Desktop sidebar */}
      <aside
        className={cx(
          'no-print fixed inset-y-0 start-0 z-30 hidden border-e border-gray-200 bg-white transition-[width] duration-200 dark:border-gray-800 dark:bg-gray-900 lg:block',
          collapsed ? 'w-[72px]' : 'w-64'
        )}
      >
        <SidebarContent collapsed={collapsed} />
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-gray-950/50" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 start-0 w-72 max-w-[85vw] animate-fade-in border-e border-gray-200 bg-white shadow-pop dark:border-gray-800 dark:bg-gray-900">
            <button onClick={() => setMobileOpen(false)} className="icon-btn absolute end-3 top-3.5" aria-label={t('Close')}>
              <X className="h-5 w-5" />
            </button>
            <SidebarContent collapsed={false} onNavigate={() => setMobileOpen(false)} />
          </aside>
        </div>
      )}

      <div className={cx('transition-[padding] duration-200', collapsed ? 'lg:ps-[72px]' : 'lg:ps-64')}>
        <header className="no-print sticky top-0 z-20 flex h-16 items-center gap-2 border-b border-gray-200 bg-white/85 px-4 backdrop-blur dark:border-gray-800 dark:bg-gray-900/85 sm:px-6">
          <button className="icon-btn lg:hidden" onClick={() => setMobileOpen(true)} aria-label={tr('Open menu', 'فتح القائمة')}>
            <MenuIcon className="h-5 w-5" />
          </button>
          <button
            className="icon-btn hidden lg:inline-flex"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? tr('Expand sidebar', 'توسيع القائمة') : tr('Collapse sidebar', 'طي القائمة')}
            title={collapsed ? tr('Expand sidebar', 'توسيع القائمة') : tr('Collapse sidebar', 'طي القائمة')}
          >
            <CollapseIcon className="h-5 w-5" />
          </button>
          <p className="truncate text-sm font-semibold text-gray-900 dark:text-white lg:hidden">{current ? t(current.label) : ''}</p>

          <div className="ms-auto flex items-center gap-1">
            <button
              onClick={() => setLanguage(language === 'en' ? 'ar' : 'en')}
              className="btn btn-ghost h-9 px-3"
              title={tr('Switch language', 'تغيير اللغة')}
            >
              <Languages className="h-[18px] w-[18px]" />
              <span className="hidden sm:inline">{t('toggleLanguage')}</span>
            </button>
            <button
              onClick={toggleDarkMode}
              className="icon-btn"
              aria-label={darkMode ? tr('Light mode', 'الوضع الفاتح') : tr('Dark mode', 'الوضع الداكن')}
              title={darkMode ? tr('Light mode', 'الوضع الفاتح') : tr('Dark mode', 'الوضع الداكن')}
            >
              {darkMode ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}

export function FullPageLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="flex flex-col items-center gap-4">
        <BrandMark className="h-11 w-11 animate-pulse" />
        <div className="h-1 w-24 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-800">
          <div className="h-full w-1/2 animate-[pulse_1s_ease-in-out_infinite] rounded-full bg-brand-500" />
        </div>
      </div>
    </div>
  );
}
