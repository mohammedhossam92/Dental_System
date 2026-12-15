import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  GraduationCap,
  Hourglass,
  PhoneCall,
  RefreshCw,
  Stethoscope,
  UserPlus,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { fetchAll } from '../lib/fetchAll';
import { daysUntil, formatDay, toLocalISOMonth, monthRange, startOfLocalDayISO } from '../lib/dates';
import { fetchPatientLimits, effectiveLimit, type PatientLimits } from '../utils/studentUtils';
import { Avatar, Badge, CapacityPill, EmptyState, PageHeader, PatientStatusBadge, StatCard, cx } from './ui';

type StudentRow = {
  id: string;
  name: string;
  registration_status: string;
  registration_end_date: string | null;
  patients_in_progress: number | null;
  patients_completed: number | null;
};

type RecentPatient = {
  id: string;
  name: string;
  ticket_number: string;
  status: string;
  created_at: string;
  student: { name: string } | null;
  treatment: { name: string } | null;
};

type Stats = {
  inProgress: number;
  pending: number;
  completedThisMonth: number;
  waiting: number;
  doctors: number;
};

const EMPTY: Stats = { inProgress: 0, pending: 0, completedThisMonth: 0, waiting: 0, doctors: 0 };

export function Dashboard() {
  const { t, tr, language } = useLanguage();
  const { user, organizationId } = useAuth();
  const [stats, setStats] = useState<Stats>(EMPTY);
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [limits, setLimits] = useState<PatientLimits>({ global: 2, perStudent: {} });
  const [recent, setRecent] = useState<RecentPatient[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  // Parts of the dashboard that failed to load, with the database's message.
  const [failures, setFailures] = useState<{ part: string; message: string }[]>([]);

  const load = useCallback(
    async (background = false) => {
      if (background) setRefreshing(true);
      try {
        // Scope to the clinic when we know it; RLS should do this too, but
        // the UI must not rely on it.
        const scoped = <Q extends { eq: (c: string, v: string) => Q }>(q: Q) => (organizationId ? q.eq('organization_id', organizationId) : q);
        // patients has no organization_id column in the live database, so it is not filtered by clinic.
        const UNSCOPED = new Set(['patients']);
        const count = (table: string, build?: (q: any) => any) => {
          let q: any = supabase.from(table).select('id', { count: 'exact', head: true });
          if (!UNSCOPED.has(table)) q = scoped(q);
          if (build) q = build(q);
          return q.then((r: { count: number | null; error: unknown }) => {
            if (r.error) throw r.error;
            return r.count || 0;
          });
        };
        const { start, end } = monthRange(toLocalISOMonth());
        // Each figure loads on its own, so one failing query doesn't blank the page.
        const parts = {
          inProgress: [tr('Patients in treatment', 'المرضى قيد العلاج'), count('patients', (q) => q.eq('status', 'in_progress'))],
          pending: [tr('Pending patients', 'المرضى المعلقون'), count('patients', (q) => q.eq('status', 'pending'))],
          completedThisMonth: [
            tr('Completed this month', 'المكتملون هذا الشهر'),
            count('patients', (q) =>
              q.eq('status', 'completed').gte('end_date', startOfLocalDayISO(start)).lt('end_date', startOfLocalDayISO(nextDay(end)))
            ),
          ],
          waiting: [tr('Waiting list', 'قائمة الانتظار'), count('waiting_list', (q) => q.eq('status', 'pending'))],
          doctors: [tr('Doctors', 'الأطباء'), count('doctors')],
          students: [
            tr('Students', 'الطلاب'),
            fetchAll<StudentRow>((from, to) =>
              scoped(
                supabase
                  .from('students')
                  .select('id, name, registration_status, registration_end_date, patients_in_progress, patients_completed') as any
              )
                .order('id')
                .range(from, to)
            ).then((r) => {
              if (r.error) throw r.error;
              return r.data;
            }),
          ],
          recent: [
            tr('Recent patients', 'أحدث المرضى'),
            ((supabase.from('patients').select('id, name, ticket_number, status, created_at, student:students(name), treatment:treatments(name)') as any)
              .order('created_at', { ascending: false })
              .limit(6) as PromiseLike<{ data: unknown; error: unknown }>).then((r) => {
              if (r.error) throw r.error;
              return (r.data as RecentPatient[]) || [];
            }),
          ],
          limits: [tr('Patient limits', 'حدود المرضى'), fetchPatientLimits()],
        } as const;
        const keys = Object.keys(parts) as (keyof typeof parts)[];
        const settled = await Promise.allSettled(keys.map((k) => parts[k][1]));
        const value = <T,>(k: keyof typeof parts, fallback: T): T => {
          const r = settled[keys.indexOf(k)];
          return r.status === 'fulfilled' ? (r.value as T) : fallback;
        };
        const failedParts = keys
          .map((k, i) => ({ k, r: settled[i] }))
          .filter((x): x is { k: keyof typeof parts; r: PromiseRejectedResult } => x.r.status === 'rejected')
          .map(({ k, r }) => {
            const err = r.reason as { message?: string; code?: string; details?: string; hint?: string };
            console.error(`Dashboard: "${k}" failed to load:`, err);
            // Count-only requests come back without an error body, so fall back to something readable.
            const text = [err?.message, err?.details, err?.hint, err?.code && `(${err.code})`].filter(Boolean).join(' ');
            return { part: parts[k][0], message: text || (typeof err === 'string' ? err : tr('The database rejected this query.', 'رفضت قاعدة البيانات هذا الاستعلام.')) };
          });

        setStats({
          inProgress: value('inProgress', 0),
          pending: value('pending', 0),
          completedThisMonth: value('completedThisMonth', 0),
          waiting: value('waiting', 0),
          doctors: value('doctors', 0),
        });
        setStudents(value('students', [] as StudentRow[]));
        setRecent(value('recent', [] as RecentPatient[]));
        setLimits(value('limits', { global: 2, perStudent: {} } as PatientLimits));
        setFailures(failedParts);
      } catch (error) {
        console.error('Error fetching dashboard data:', error);
        setFailures([{ part: tr('Dashboard', 'لوحة التحكم'), message: (error as { message?: string })?.message || String(error) }]);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [organizationId, tr]
  );

  useEffect(() => {
    load();
    // Refresh quietly in the background; the page never flashes a loader again.
    const interval = setInterval(() => load(true), 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [load]);

  const registered = students.filter((s) => s.registration_status === 'registered');
  const withCapacity = registered
    .map((s) => ({ ...s, limit: effectiveLimit(s.id, limits), used: s.patients_in_progress || 0 }))
    .filter((s) => s.used < s.limit)
    .sort((a, b) => b.limit - b.used - (a.limit - a.used) || a.name.localeCompare(b.name));
  const expiring = registered
    .map((s) => ({ ...s, days: daysUntil(s.registration_end_date) }))
    .filter((s) => s.days !== null && s.days >= 0 && s.days <= 7)
    .sort((a, b) => (a.days as number) - (b.days as number));

  const name = user?.user_metadata?.name || '';
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? tr('Good morning', 'صباح الخير') : hour < 18 ? tr('Good afternoon', 'مساء الخير') : tr('Good evening', 'مساء الخير');
  const today = new Date().toLocaleDateString(language === 'ar' ? 'ar-EG' : 'en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title={name ? `${greeting}${language === 'ar' ? '،' : ','} ${name}` : t('dashboard')}
        description={today}
        actions={
          <>
            <button onClick={() => load(true)} className="btn btn-ghost" disabled={refreshing} title={tr('Refresh', 'تحديث')}>
              <RefreshCw className={cx('h-4 w-4', refreshing && 'animate-spin')} />
              <span className="hidden sm:inline">{tr('Refresh', 'تحديث')}</span>
            </button>
            <Link to="/waiting-list" className="btn btn-secondary">
              <PhoneCall className="h-4 w-4" />
              {t('waitinglisttitle')}
            </Link>
            <Link to="/patients?new=1" className="btn btn-primary">
              <UserPlus className="h-4 w-4" />
              {t('addPatient')}
            </Link>
          </>
        }
      />

      {failures.length > 0 && (
        <div className="card flex items-start justify-between gap-4 border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
          <div className="min-w-0">
            <p className="font-medium">{tr('Some figures could not be loaded:', 'تعذر تحميل بعض الأرقام:')}</p>
            <ul className="mt-1 space-y-0.5">
              {failures.map((f) => (
                <li key={f.part} className="break-words">
                  <span className="font-medium">{f.part}</span>
                  <span className="opacity-80"> — {f.message}</span>
                </li>
              ))}
            </ul>
          </div>
          <button className="btn btn-sm btn-danger-soft" onClick={() => load(true)}>
            {tr('Try again', 'إعادة المحاولة')}
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="card p-4">
              <div className="skeleton h-3.5 w-24" />
              <div className="skeleton mt-3 h-7 w-14" />
            </div>
          ))
        ) : (
          <>
            <StatCard to="/patients?status=in_progress" label={tr('Patients in treatment', 'مرضى قيد العلاج')} value={stats.inProgress} icon={<Hourglass className="h-[18px] w-[18px]" />} hint={tr(`${stats.pending} not yet assigned`, `${stats.pending} لم يتم تعيينهم بعد`)} />
            <StatCard to="/waiting-list" label={tr('Waiting list', 'قائمة الانتظار')} value={stats.waiting} tone="warning" icon={<Clock className="h-[18px] w-[18px]" />} hint={tr('Waiting for a call', 'بانتظار الاتصال')} />
            <StatCard label={tr('Completed this month', 'مكتمل هذا الشهر')} value={stats.completedThisMonth} tone="success" icon={<CheckCircle2 className="h-[18px] w-[18px]" />} />
            <StatCard to="/students"
                label={tr('Registered students', 'الطلاب المسجلون')}
                value={registered.length}
                tone="neutral"
                icon={<GraduationCap className="h-[18px] w-[18px]" />}
                hint={tr(`${withCapacity.length} can take patients`, `${withCapacity.length} يمكنهم استقبال مرضى`)}
              />
          </>
        )}
      </div>

      <div className="grid gap-6 xl:grid-cols-5 [&>*]:min-w-0">
        {/* Recent patients */}
        <section className="card xl:col-span-3">
          <div className="flex items-center justify-between px-5 pb-2 pt-4">
            <h2 className="card-title">{t('recentCases')}</h2>
            <Link to="/patients" className="btn btn-ghost btn-sm">
              {tr('All patients', 'كل المرضى')}
              <ArrowRight className="h-3.5 w-3.5 rtl:-scale-x-100" />
            </Link>
          </div>
          {loading ? (
            <ListSkeleton />
          ) : recent.length === 0 ? (
            <EmptyState compact title={tr('No patients yet', 'لا يوجد مرضى بعد')} description={tr('Patients you add will appear here.', 'سيظهر هنا المرضى الذين تضيفهم.')} />
          ) : (
            <ul className="divide-y divide-gray-100 px-2 pb-2 dark:divide-gray-800">
              {recent.map((p) => (
                <li key={p.id} className="flex items-center gap-3 rounded-lg px-3 py-3">
                  <Avatar name={p.name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">{p.name}</p>
                    <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                      <span className="tabular">#{p.ticket_number}</span>
                      {' · '}
                      {p.treatment?.name || t('unknownTreatment')}
                      {' · '}
                      {p.student?.name || t('unassigned')}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <PatientStatusBadge status={p.status} />
                    <span className="text-xs text-gray-400">{formatDay(p.created_at, language)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-6 xl:col-span-2">
          {/* Students who can take a patient now */}
          <section className="card">
            <div className="flex items-center justify-between px-5 pb-2 pt-4">
              <div>
                <h2 className="card-title">{tr('Available students', 'الطلاب المتاحون')}</h2>
                <p className="text-xs text-gray-500 dark:text-gray-400">{tr('Registered and under their patient limit', 'مسجلون ولم يصلوا للحد الأقصى من المرضى')}</p>
              </div>
              <Badge tone="info">{withCapacity.length}</Badge>
            </div>
            {loading ? (
              <ListSkeleton rows={4} />
            ) : withCapacity.length === 0 ? (
              <EmptyState compact title={tr('Everyone is at capacity', 'جميع الطلاب وصلوا للحد الأقصى')} />
            ) : (
              <ul className="max-h-80 divide-y divide-gray-100 overflow-y-auto px-2 pb-2 dark:divide-gray-800">
                {withCapacity.slice(0, 8).map((s) => (
                  <li key={s.id} className="flex items-center gap-3 px-3 py-2.5">
                    <Avatar name={s.name} className="h-8 w-8" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-gray-900 dark:text-white">{s.name}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {tr(`${s.patients_completed || 0} completed`, `${s.patients_completed || 0} مكتمل`)}
                      </p>
                    </div>
                    <CapacityPill used={s.used} limit={s.limit} />
                  </li>
                ))}
              </ul>
            )}
            {withCapacity.length > 8 && (
              <Link to="/students" className="block border-t border-gray-100 px-5 py-2.5 text-center text-sm font-medium text-brand-700 hover:bg-gray-50 dark:border-gray-800 dark:text-brand-300 dark:hover:bg-gray-800/50">
                {tr(`View all ${withCapacity.length}`, `عرض الكل (${withCapacity.length})`)}
              </Link>
            )}
          </section>

          {/* Registrations ending soon */}
          <section className="card">
            <div className="flex items-center gap-2 px-5 pb-2 pt-4">
              <CalendarClock className="h-[18px] w-[18px] text-amber-600" />
              <h2 className="card-title">{tr('Registrations ending this week', 'تسجيلات تنتهي هذا الأسبوع')}</h2>
            </div>
            {loading ? (
              <ListSkeleton rows={2} />
            ) : expiring.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-gray-500 dark:text-gray-400">{tr('Nothing ends in the next 7 days.', 'لا شيء ينتهي خلال الأيام السبعة القادمة.')}</p>
            ) : (
              <ul className="divide-y divide-gray-100 px-2 pb-2 dark:divide-gray-800">
                {expiring.slice(0, 6).map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                    <p className="truncate text-sm font-medium text-gray-900 dark:text-white">{s.name}</p>
                    <Badge tone={s.days === 0 ? 'danger' : 'warning'}>
                      {s.days === 0 ? tr('Last day today', 'آخر يوم اليوم') : tr(`${s.days} day${s.days === 1 ? '' : 's'} left`, `متبقي ${s.days} يوم`)}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="card flex items-center gap-3 p-4">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300">
              <Stethoscope className="h-[18px] w-[18px]" />
            </span>
            <div className="flex-1">
              <p className="text-sm font-medium text-gray-900 dark:text-white">{t('doctors')}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">{tr(`${stats.doctors} on record`, `${stats.doctors} طبيب مسجل`)}</p>
            </div>
            <Link to="/doctors" className="btn btn-ghost btn-sm">
              {tr('Open', 'فتح')}
              <ArrowRight className="h-3.5 w-3.5 rtl:-scale-x-100" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function nextDay(day: string) {
  const [y, m, d] = day.split('-').map(Number);
  const n = new Date(y, m - 1, d + 1);
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
}

function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-4 px-5 pb-5 pt-2">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3">
          <div className="skeleton h-9 w-9 rounded-full" />
          <div className="flex-1 space-y-2">
            <div className="skeleton h-3 w-1/3" />
            <div className="skeleton h-2.5 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}
