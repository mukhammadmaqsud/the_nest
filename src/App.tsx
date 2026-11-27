import { useInstalledApp } from '@/lib/useInstalledApp';
import BrandMetadata from './components/BrandMetadata';
import { BackNavigationProvider } from './components/BackNavigation';
import AppUpdateNotice from './components/AppUpdates';
import { legacyPadRoute } from '@/lib/brandMigration';
import { workspaceNavigation } from '@/lib/workspaceNavigation';
import { t } from '@/i18n';
import { lazy, Suspense, type ReactNode } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import MainLayout from './layouts/MainLayout';
import AuthPage from './modules/auth/AuthPage';
import PasswordResetPage from './modules/auth/PasswordResetPage';
import NorPad from './modules/norpad/NorPad';
import RubyAI from './modules/ruby/RubyAI';
import WorkspaceHome from './modules/workspace/WorkspaceHome';
import Dashboard from './modules/dashboard/Dashboard';
import MarketplacePage from './modules/marketplace/MarketplacePage';
import MessengerPage from './modules/messenger/MessengerPage';
import StandaloneMessenger from './modules/messenger/StandaloneMessenger';
import MessengerProvider from './modules/messenger/MessengerProvider';
import TeacherDashboard from './modules/teacher/TeacherDashboard';
import TeacherCourses from './modules/teacher/TeacherCourses';
import TeacherCourseEditor from './modules/teacher/TeacherCourseEditor';
import CourseViewer from './modules/courses/CourseViewer';
import CourseProgressSync from './modules/courses/CourseProgressSync';
import Timer from './modules/timer/Timer';
import ProfilePage from './modules/profile/ProfilePage';
import SharedProfilePage from './modules/profile/SharedProfilePage';
import WorkspaceSync from './components/WorkspaceSync';
import LoadingScreen from './components/ui/LoadingScreen';
import { useAuthStore, type UserRole, type AuthUser } from './store/useAuthStore';
import AccountActions from './modules/profile/AccountActions';
import OfflineWorkspace from './components/OfflineWorkspace';



const homeForRole = (role?: UserRole) => role === 'TEACHER' ? '/teacher' : '/app';
const LandingPage = lazy(() => import('./modules/landing/LandingPage'));
const TeacherGroups = lazy(() => import('./modules/teacher/TeacherGroups'));
const TeacherGroupDetail = lazy(() => import('./modules/teacher/TeacherGroupDetail'));
const TeacherSubmissions = lazy(() => import('./modules/teacher/TeacherSubmissions'));
const TeacherRequests = lazy(() => import('./modules/teacher/TeacherRequests'));
const StudentGroups = lazy(() => import('./modules/classroom/StudentGroups'));
const StudentGroupTasks = lazy(() => import('./modules/classroom/StudentGroupTasks'));

const isTeacherPaused = (user: AuthUser | null) => {
  if (!user || user.role !== 'TEACHER') return false;
  if (user.isStaff || (user as any).is_staff) return false;
  if (user.teacherModeEnabled) return false;
  if (typeof window !== 'undefined' && (window.localStorage?.getItem('anordesk_teacher_mode') === 'active' || (window as any).__ANOR_TEACHER_ACTIVE__)) {
    return false;
  }
  return true;
};

const TeacherPaused = () => <main className="flex h-full items-center justify-center p-6"><div className="max-w-md space-y-5"><h1 className="text-xl font-semibold">{t('auth.teacherModePaused')}</h1><AccountActions /></div></main>;

const SessionGate = ({ children }: { children: ReactNode }) => {
  const { user, isInitializing, sessionError, initialize, logout } = useAuthStore();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const installed = useInstalledApp();
  const path = pathname.replace(/\/+$/, '') || '/';
  // Restoring an old cookie must never hide the way to sign in again.
  // AuthPage keeps its own recovery status alongside the sign-in options.
  if (path === '/' || path === '/auth/reset') return children;
  const signInEntry = path === '/auth' || (!user && (path === '/chat' || path.startsWith('/chat/')));
  if (signInEntry && (!isTeacherPaused(user) || isInitializing || sessionError)) return children;
  if (!user && installed && path === '/app') return <Navigate to="/auth" replace />;
  if (!user && sessionError) return <Navigate to="/auth" replace />;
  if (isInitializing) return <LoadingScreen />;
  if (sessionError) return <LoadingScreen message={sessionError} onRetry={() => { void initialize(); }} onSignIn={() => navigate('/auth')} onSignOut={sessionError === t('devices.limitError') ? async () => { await logout(); navigate('/auth', { replace: true }); } : undefined} />;
  if (isTeacherPaused(user)) return <TeacherPaused />;
  return children;
};

const EntryPage = () => {
  const { user, isAuthenticated, offlineSession } = useAuthStore();
  const installed = useInstalledApp();
  if (installed) return <Navigate to={(isAuthenticated || offlineSession) && user ? homeForRole(user.role) : '/auth'} replace />;
  return <Suspense fallback={<LoadingScreen />}><LandingPage accountHome={isAuthenticated && user ? homeForRole(user.role) : undefined} /></Suspense>;
};

const ProtectedRoute = ({ role }: { role: UserRole }) => {
  const { user, isAuthenticated, offlineSession, isLoading } = useAuthStore();
  if (isLoading) return <LoadingScreen />;
  if ((!isAuthenticated && !offlineSession) || !user) return <Navigate to="/auth" replace />;
  if (isTeacherPaused(user)) return <TeacherPaused />;
  if (user.role !== role && !user.isStaff) return <Navigate to={homeForRole(user.role)} replace />;
  return <Outlet />;
};

const moduleFromPath = (pathname: string, role: UserRole) => {
  if (pathname.startsWith('/u/')) return role === 'TEACHER' ? 'teacher-profile' : 'profile';
  const item = workspaceNavigation(role).find(item => item.end ? pathname === item.to : pathname === item.to || pathname.startsWith(`${item.to}/`));
  if (item) return item.id;
  if (role === 'TEACHER') {
    if (pathname.startsWith('/teacher/profile') || pathname.startsWith('/teacher/u/')) return 'teacher-profile';
    return 'teacher-dashboard';
  }
  if (pathname.startsWith('/courses')) return 'courses';
  if (pathname.startsWith('/ai-mentor')) return 'ai-mentor';
  if (pathname.startsWith('/profile') || pathname.startsWith('/u/')) return 'profile';
  return 'dashboard';
};

const AppShell = ({ role, children }: { role: UserRole; children: ReactNode }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const activeModule = moduleFromPath(location.pathname, role);
  const offline = useAuthStore(state => state.offlineSession);
  return <WorkspaceSync><AppUpdateNotice />{role === 'STUDENT' && !offline && <CourseProgressSync />}<MainLayout activeModule={activeModule} onNavigate={(id) => navigate(workspaceNavigation(role).find(item => item.id === id)?.to ?? homeForRole(role))}><OfflineWorkspace>{children}</OfflineWorkspace></MainLayout></WorkspaceSync>;
};

const SharedProfileRoute = () => {
  const user = useAuthStore(state => state.user);
  const { nickname } = useParams();
  if (user && user.profile.nickname === nickname) return <Navigate to={user.role === 'TEACHER' ? '/teacher/profile' : '/profile'} replace />;
  const profile = <SharedProfilePage key={`${nickname}:${user?.id ?? 'guest'}`} />;
  return user ? <AppShell role={user.role}>{profile}</AppShell> : profile;
};

const LegacyRedirect = ({ to }: { to: string }) => {
  const { search, hash } = useLocation();
  return <Navigate to={`${to}${search}${hash}`} replace />;
};

const RoleAwareFallback = () => {
  const { user, isAuthenticated, isLoading } = useAuthStore();
  if (isLoading) return <LoadingScreen />;
  return <Navigate to={isAuthenticated ? homeForRole(user?.role) : '/auth'} replace />;
};

const App = () => {
  const { pathname } = useLocation();
  const installed = useInstalledApp();
  const publicHome = pathname === '/' && !installed;
  return (
  <div className="h-full w-full min-w-0" onContextMenu={event => event.preventDefault()}>
  <BackNavigationProvider><BrandMetadata />
  {publicHome && <EntryPage />}
  <SessionGate><MessengerProvider>{!publicHome && <Routes>
    <Route path="/" element={<EntryPage />} />
    <Route path={legacyPadRoute} element={<LegacyRedirect to="/app/norpad" />} />
    <Route path="/auth" element={<AuthPage />} />
    <Route path="/auth/reset" element={<PasswordResetPage />} />
    <Route path="/chat/*" element={<StandaloneMessenger />} />
    <Route path="/u/:nickname" element={<SharedProfileRoute />} />
    <Route path="/marketplace" element={<MarketplacePage />} />
    <Route path="/marketplace/:courseId" element={<MarketplacePage />} />
    <Route element={<ProtectedRoute role="STUDENT" />}>
      <Route path="/profile" element={<AppShell role="STUDENT"><ProfilePage /></AppShell>} />
      <Route path="/app" element={<AppShell role="STUDENT"><Dashboard /></AppShell>} />
      <Route path="/app/workspace" element={<AppShell role="STUDENT"><WorkspaceHome /></AppShell>} />
      <Route path="/app/workspace/courses/:courseId/learn/:lessonId?" element={<AppShell role="STUDENT"><CourseViewer /></AppShell>} />
      <Route path="/app/norpad" element={<AppShell role="STUDENT"><NorPad /></AppShell>} />
      <Route path="/app/ruddy" element={<AppShell role="STUDENT"><RubyAI /></AppShell>} />
      <Route path="/app/timer" element={<AppShell role="STUDENT"><Timer /></AppShell>} />
      <Route path="/app/messenger" element={<AppShell role="STUDENT"><MessengerPage /></AppShell>} />
      <Route path="/app/marketplace" element={<AppShell role="STUDENT"><MarketplacePage /></AppShell>} />
      <Route path="/app/marketplace/:courseId" element={<AppShell role="STUDENT"><MarketplacePage /></AppShell>} />
      <Route path="/app/groups" element={<AppShell role="STUDENT"><Suspense fallback={<LoadingScreen />}><StudentGroups /></Suspense></AppShell>} />
      <Route path="/app/groups/:groupId" element={<AppShell role="STUDENT"><Suspense fallback={<LoadingScreen />}><StudentGroupTasks /></Suspense></AppShell>} />
      <Route path="/norpad" element={<LegacyRedirect to="/app/norpad" />} />
      <Route path="/timer" element={<LegacyRedirect to="/app/timer" />} />
      <Route path="/messenger" element={<LegacyRedirect to="/app/messenger" />} />
      <Route path="/courses" element={<LegacyRedirect to="/app/workspace" />} />
      <Route path="/app/ruby" element={<LegacyRedirect to="/app/ruddy" />} />
      <Route path="/ai-mentor" element={<LegacyRedirect to="/app/ruddy" />} />
    </Route>
    <Route element={<ProtectedRoute role="TEACHER" />}>
      <Route path="/teacher/profile" element={<AppShell role="TEACHER"><ProfilePage /></AppShell>} />
      <Route path="/teacher/u/:nickname" element={<AppShell role="TEACHER"><ProfilePage /></AppShell>} />
      <Route path="/teacher" element={<AppShell role="TEACHER"><TeacherDashboard /></AppShell>} />
      <Route path="/teacher/groups" element={<AppShell role="TEACHER"><Suspense fallback={<LoadingScreen />}><TeacherGroups /></Suspense></AppShell>} />
      <Route path="/teacher/groups/:groupId" element={<AppShell role="TEACHER"><Suspense fallback={<LoadingScreen />}><TeacherGroupDetail /></Suspense></AppShell>} />
      <Route path="/teacher/groups/:groupId/tasks/:taskId/submissions" element={<AppShell role="TEACHER"><Suspense fallback={<LoadingScreen />}><TeacherSubmissions /></Suspense></AppShell>} />
      <Route path="/teacher/requests" element={<AppShell role="TEACHER"><Suspense fallback={<LoadingScreen />}><TeacherRequests /></Suspense></AppShell>} />
      <Route path="/teacher/students" element={<AppShell role="TEACHER"><Suspense fallback={<LoadingScreen />}><TeacherGroups /></Suspense></AppShell>} />
      <Route path="/teacher/courses" element={<AppShell role="TEACHER"><TeacherCourses /></AppShell>} />
      <Route path="/teacher/courses/:courseId" element={<AppShell role="TEACHER"><TeacherCourseEditor /></AppShell>} />
      <Route path="/teacher/courses/:courseId/learn/:lessonId?" element={<AppShell role="TEACHER"><CourseViewer /></AppShell>} />
      <Route path="/teacher/messenger" element={<AppShell role="TEACHER"><MessengerPage /></AppShell>} />
    </Route>
    <Route path="*" element={<RoleAwareFallback />} />
  </Routes>}</MessengerProvider></SessionGate></BackNavigationProvider>
  </div>
  );
};

export default App;
