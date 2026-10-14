import BrandMetadata from './components/BrandMetadata';
import { legacyPadRoute } from '@/lib/brandMigration';
import { t } from '@/i18n';
import type { ReactNode } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import MainLayout from './layouts/MainLayout';
import AuthPage from './modules/auth/AuthPage';
import LandingPage from './modules/landing/LandingPage';
import NorPad from './modules/norpad/NorPad';
import Dashboard from './modules/dashboard/Dashboard';
import TeacherDashboard from './modules/teacher/TeacherDashboard';
import Timer from './modules/timer/Timer';
import ProfilePage from './modules/profile/ProfilePage';
import WorkspaceSync from './components/WorkspaceSync';
import LoadingScreen from './components/ui/LoadingScreen';
import { useAuthStore, type UserRole } from './store/useAuthStore';
import { BookOpen, Bot, Clock3 } from 'lucide-react';

const Placeholder = ({ name }: { name: string }) => {
  const Icon = name === t('AI Mentor') ? Bot : name === t('Courses') || name === t('Course Creator') ? BookOpen : Clock3;
  return <div key={name} className="motion-stagger flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
    <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-accent bg-accent-muted text-accent-soft"><Icon size={24} strokeWidth={1.5} /></div>
    <h2 className="text-xl font-bold text-zinc-200">{name}</h2>
    <p className="flex items-baseline text-sm font-medium text-accent-soft" aria-label={`${t('Coming soon')}…`}>
      {t('Coming soon')}<span aria-hidden="true" className="ml-0.5 inline-flex w-4 justify-between">
        <span className="motion-safe:animate-waiting-dot">.</span>
        <span className="motion-safe:animate-waiting-dot [animation-delay:200ms]">.</span>
        <span className="motion-safe:animate-waiting-dot [animation-delay:400ms]">.</span>
      </span>
    </p>
    <p className="max-w-sm text-sm leading-6 text-zinc-400">{t('We are working on this feature. It will be introduced in future platform updates.')}</p>
  </div>;
};

const homeForRole = (role?: UserRole) => role === 'TEACHER' ? '/teacher' : '/app';

const SessionGate = ({ children }: { children: ReactNode }) => {
  const { isInitializing, sessionError, initialize } = useAuthStore();
  if (isInitializing) return <LoadingScreen />;
  if (sessionError) return <LoadingScreen message={sessionError} onRetry={() => { void initialize(); }} />;
  return children;
};

const EntryPage = () => {
  const { user, isAuthenticated } = useAuthStore();
  if (!isAuthenticated || !user) return <LandingPage />;
  const destination = user.profile.onboardingComplete ? homeForRole(user.role)
    : user.role === 'TEACHER' ? '/teacher/profile' : '/profile';
  return <Navigate to={destination} replace />;
};

const ProtectedRoute = ({ role }: { role: UserRole }) => {
  const { pathname } = useLocation();
  const { user, isAuthenticated, isLoading } = useAuthStore();
  if (isLoading) return <LoadingScreen />;
  if (!isAuthenticated || !user) return <Navigate to="/auth" replace />;
  if (user.role !== role) return <Navigate to={homeForRole(user.role)} replace />;
  const profilePath = role === 'TEACHER' ? '/teacher/profile' : '/profile';
  if (!user.profile.onboardingComplete && pathname !== profilePath) return <Navigate to={profilePath} replace />;
  return <Outlet />;
};

const moduleFromPath = (pathname: string, role: UserRole) => {
  if (role === 'TEACHER') {
    if (pathname.startsWith('/teacher/profile')) return 'teacher-profile';
    if (pathname.startsWith('/teacher/students')) return 'students';
    if (pathname.startsWith('/teacher/courses')) return 'course-creator';
    return 'teacher-dashboard';
  }
  if (pathname.startsWith('/norpad')) return 'norpad';
  if (pathname.startsWith('/timer')) return 'timer';
  if (pathname.startsWith('/courses')) return 'courses';
  if (pathname.startsWith('/ai-mentor')) return 'ai-mentor';
  if (pathname.startsWith('/profile') || pathname.startsWith('/u/')) return 'profile';
  return 'dashboard';
};

const pathForModule: Record<string, string> = {
  dashboard: '/app',
  norpad: '/norpad',
  timer: '/timer',
  courses: '/courses',
  profile: '/profile',
  'ai-mentor': '/ai-mentor',
  'teacher-dashboard': '/teacher',
  'teacher-profile': '/teacher/profile',
  students: '/teacher/students',
  'course-creator': '/teacher/courses',
};

const Workspace = ({ role, children }: { role: UserRole; children: ReactNode }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const activeModule = moduleFromPath(location.pathname, role);
  return <WorkspaceSync><MainLayout activeModule={activeModule} onNavigate={(id) => navigate(pathForModule[id] ?? homeForRole(role))}>{children}</MainLayout></WorkspaceSync>;
};

const RoleAwareFallback = () => {
  const { user, isAuthenticated, isLoading } = useAuthStore();
  if (isLoading) return <LoadingScreen />;
  return <Navigate to={isAuthenticated ? homeForRole(user?.role) : '/auth'} replace />;
};

const App = () => (
  <>
  <BrandMetadata />
  <SessionGate><Routes>
    <Route path="/" element={<EntryPage />} />
    <Route path={legacyPadRoute} element={<Navigate to="/norpad" replace />} />
    <Route path="/auth" element={<AuthPage />} />
    <Route element={<ProtectedRoute role="STUDENT" />}>
      <Route path="/profile" element={<Workspace role="STUDENT"><ProfilePage /></Workspace>} />
      <Route path="/u/:nickname" element={<Workspace role="STUDENT"><ProfilePage /></Workspace>} />
      <Route path="/app" element={<Workspace role="STUDENT"><Dashboard /></Workspace>} />
      <Route path="/norpad" element={<Workspace role="STUDENT"><NorPad /></Workspace>} />
      <Route path="/timer" element={<Workspace role="STUDENT"><Timer /></Workspace>} />
      <Route path="/courses" element={<Workspace role="STUDENT"><Placeholder name={t("Courses")} /></Workspace>} />
      <Route path="/ai-mentor" element={<Workspace role="STUDENT"><Placeholder name={t("AI Mentor")} /></Workspace>} />
    </Route>
    <Route element={<ProtectedRoute role="TEACHER" />}>
      <Route path="/teacher/profile" element={<Workspace role="TEACHER"><ProfilePage /></Workspace>} />
      <Route path="/teacher/u/:nickname" element={<Workspace role="TEACHER"><ProfilePage /></Workspace>} />
      <Route path="/teacher" element={<Workspace role="TEACHER"><TeacherDashboard /></Workspace>} />
      <Route path="/teacher/students" element={<Workspace role="TEACHER"><Placeholder name={t("Manage Students")} /></Workspace>} />
      <Route path="/teacher/courses" element={<Workspace role="TEACHER"><Placeholder name={t("Course Creator")} /></Workspace>} />
    </Route>
    <Route path="*" element={<RoleAwareFallback />} />
  </Routes></SessionGate>
  </>
);

export default App;
