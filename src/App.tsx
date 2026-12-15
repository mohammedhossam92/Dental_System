import React, { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, Link, useLocation } from 'react-router-dom';
import { DarkModeProvider } from './context/DarkModeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { AppShell, FullPageLoader } from './components/layout/AppShell';
import { EmptyState } from './components/ui';
import { Dashboard } from './components/Dashboard';
import { LoginPage } from './pages/LoginPage';

// Larger pages load on first visit, so the first screen appears sooner.
const StudentsPage = lazy(() => import('./pages/StudentsPage').then((m) => ({ default: m.StudentsPage })));
const DoctorsPage = lazy(() => import('./pages/DoctorsPage').then((m) => ({ default: m.DoctorsPage })));
const PatientsPage = lazy(() => import('./pages/PatientsPage').then((m) => ({ default: m.PatientsPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const ReportsPage = lazy(() => import('./pages/ReportsPage').then((m) => ({ default: m.ReportsPage })));
const WaitingListPage = lazy(() => import('./pages/WaitingListPage').then((m) => ({ default: m.WaitingListPage })));
const CasesPage = lazy(() => import('./pages/CasesPage').then((m) => ({ default: m.CasesPage })));
const AttendancePage = lazy(() => import('./pages/AttendancePage').then((m) => ({ default: m.AttendancePage })));
const ProfilePage = lazy(() => import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const SignUpPage = lazy(() => import('./pages/SignUpPage').then((m) => ({ default: m.SignUpPage })));
const DoctorRegistrationPage = lazy(() => import('./pages/DoctorRegistrationPage').then((m) => ({ default: m.DoctorRegistrationPage })));
const StudentRegistrationPage = lazy(() => import('./pages/StudentRegistrationPage').then((m) => ({ default: m.StudentRegistrationPage })));

/** Placeholder inside the app frame while a page's code loads. */
function PageLoading() {
  return (
    <div className="flex justify-center py-24" role="status" aria-live="polite">
      <span className="h-6 w-6 animate-spin rounded-full border-2 border-brand-600 border-t-transparent" />
    </div>
  );
}
import { Compass } from 'lucide-react';

function PrivateRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <FullPageLoader />;
  // Remember where the user was heading so login can send them back.
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
}

function NotFound() {
  const { tr } = useLanguage();
  return (
    <div className="card">
      <EmptyState
        icon={<Compass className="h-5 w-5" />}
        title={tr('Page not found', 'الصفحة غير موجودة')}
        description={tr('The link may be old or mistyped.', 'قد يكون الرابط قديماً أو مكتوباً بشكل خاطئ.')}
        action={
          <Link to="/" className="btn btn-primary">
            {tr('Back to dashboard', 'العودة إلى لوحة التحكم')}
          </Link>
        }
      />
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <DarkModeProvider>
          <Router>
            <Suspense fallback={<FullPageLoader />}>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/signup" element={<SignUpPage />} />
              <Route path="/register-doctor" element={<DoctorRegistrationPage />} />
              <Route path="/doctor-registration" element={<DoctorRegistrationPage />} />
              <Route path="/register-student" element={<StudentRegistrationPage />} />
              <Route path="/student-registration" element={<StudentRegistrationPage />} />

              <Route
                path="/*"
                element={
                  <PrivateRoute>
                    <AppShell>
                      <Suspense fallback={<PageLoading />}>
                      <Routes>
                        <Route path="/" element={<Dashboard />} />
                        <Route path="/doctors" element={<DoctorsPage />} />
                        <Route path="/students" element={<StudentsPage />} />
                        <Route path="/patients" element={<PatientsPage />} />
                        <Route path="/waiting-list" element={<WaitingListPage />} />
                        <Route path="/settings" element={<SettingsPage />} />
                        <Route path="/reports" element={<ReportsPage />} />
                        <Route path="/cases" element={<CasesPage />} />
                        <Route path="/attendance" element={<AttendancePage />} />
                        <Route path="/profile" element={<ProfilePage />} />
                        <Route path="*" element={<NotFound />} />
                      </Routes>
                      </Suspense>
                    </AppShell>
                  </PrivateRoute>
                }
              />
            </Routes>
            </Suspense>
          </Router>
        </DarkModeProvider>
      </AuthProvider>
    </LanguageProvider>
  );
}
