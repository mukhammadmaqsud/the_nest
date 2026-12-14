import { useInstalledApp } from '@/lib/useInstalledApp';
import GoogleSignInButton from '@/components/GoogleSignInButton';
import { googleCallbackError } from '@/lib/googleSignIn';
import { t } from '@/i18n';
import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, GraduationCap, LockKeyhole, Mail } from 'lucide-react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuthStore, type UserRole } from '@/store/useAuthStore';
import { api } from '@/lib/api';
import Logo from '@/components/ui/Logo';
import LoadingScreen from '@/components/ui/LoadingScreen';
import DeviceRecoveryPage from './DeviceRecoveryPage';
import { learningReturn, rememberLearningReturn } from '@/lib/learningReturn';
import { pendingProfileReturn } from '@/lib/profileSharing';
import { pendingChatReturn } from '@/lib/chatReturn';

type AuthMode = 'login' | 'register';
const homeForRole = (role: UserRole) => role === 'TEACHER' ? '/teacher' : '/app';

const AuthPage = () => {
  const navigate = useNavigate();
  const installed = useInstalledApp();
  const recovering = new URLSearchParams(window.location.search).get('google') === 'recovery';
  const resetCompleted = new URLSearchParams(window.location.search).get('reset') === 'success';
  const { login, register, isLoading, isInitializing, isAuthenticated, offlineSession, user, sessionError, sessionRetryAt, initialize } = useAuthStore();
  const [mode, setMode] = useState<AuthMode>(() => new URLSearchParams(window.location.search).get('mode') === 'register' ? 'register' : 'login');
  const [role, setRole] = useState<UserRole>('STUDENT');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [error, setError] = useState(() => { const key = googleCallbackError(window.location.search); return key ? t(key) : ''; });
  const [google, setGoogle] = useState<{ enabled: boolean; googleOnly: boolean; teacherRegistrationOpen?: boolean } | null>(null);
  const registrationRole = google?.teacherRegistrationOpen ? role : 'STUDENT';
  const [configError, setConfigError] = useState(false);
  const [configRetry, setConfigRetry] = useState(0);
  const [now, setNow] = useState(Date.now);
  const retrySeconds = Math.max(0, Math.ceil(((sessionRetryAt ?? 0) - now) / 1000));
  useEffect(() => {
    if (!sessionRetryAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [sessionRetryAt]);
  useEffect(() => { rememberLearningReturn(new URLSearchParams(window.location.search).get('next')); }, []);
  useEffect(() => {
    let alive = true;
    void api<{ enabled: boolean; googleOnly: boolean; teacherRegistrationOpen?: boolean }>('/auth/google/config/').then(config => {
      if (alive) setGoogle(config);
    }).catch(() => { if (alive) setConfigError(true); });
    return () => { alive = false; };
  }, [configRetry]);

  const destination = (account: { role: UserRole }) => pendingChatReturn() || pendingProfileReturn() || (account.role === 'STUDENT' ? learningReturn() : null) || homeForRole(account.role);
  if (offlineSession && user) return <Navigate to="/app" replace />;
  if (!recovering && !resetCompleted && !sessionError && !isLoading && isAuthenticated && user) return <Navigate to={destination(user)} replace />;
  if (!recovering && isLoading && !isInitializing) return <LoadingScreen />;
  if (recovering) return <DeviceRecoveryPage onRecovered={account => navigate(destination(account), { replace: true })} onCancel={() => navigate('/auth', { replace: true })} />;

  const callbackSucceeded = new URLSearchParams(window.location.search).get('google') === 'success';
  const visibleError = error || (callbackSucceeded && !isInitializing && !sessionError ? t('Your Google session could not be restored. Please sign in again.') : '');

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    const chatDestination = pendingChatReturn();
    try {
      const account = mode === 'login' ? await login({ email, password }) : await register({ name, nickname, email, password, role: registrationRole });
      navigate(chatDestination || pendingProfileReturn() || (account.role === 'STUDENT' ? learningReturn() : null) || homeForRole(account.role), { replace: true });
    } catch (failure) { setError(failure instanceof Error ? failure.message : t("Unable to sign in. Please retry.")); }
  };

  return (
    <main className="auth-page brand-pomegranate">
      {!installed && <Link to="/" className="auth-back app-button text-zinc-400"><ArrowLeft size={16} />{t('Back to home')}</Link>}
      <section className="auth-form">
        <div className="w-full">
          <div className="w-full">
            <Logo iconClassName="h-9 w-9" className="mb-8" />
            <h2 className="text-2xl font-semibold tracking-tight text-white">{mode === 'login' ? t("Return to your space") : t("Create your space")}</h2>
            <p className="mt-2 text-sm text-zinc-400">{t("design.authHint")}</p>
            {resetCompleted && <p role="status" className="mt-4 text-sm leading-6 text-zinc-300">{t('auth.passwordResetDone')}</p>}
            <div className="mt-7 space-y-4">
              {(sessionError || isInitializing) && <div role={sessionError ? 'alert' : 'status'} className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm leading-6 text-zinc-400">
                <p>{sessionError || t('auth.restoringSession')}</p>
                {sessionError && <>
                  <p className="mt-1 text-xs leading-5">{t('auth.restoreHint')}</p>
                  <button type="button" disabled={isInitializing || retrySeconds > 0} onClick={() => { void initialize(); }} className="mt-2 min-h-11 rounded-lg px-2 text-xs font-medium text-accent-soft underline underline-offset-4 disabled:cursor-wait disabled:opacity-60">
                    {isInitializing ? t('auth.retryingSession') : retrySeconds > 0 ? t('auth.retryIn', { seconds: retrySeconds }) : t('Retry')}
                  </button>
                </>}
              </div>}
              {!google && !configError && <p role="status" className="text-sm text-zinc-400">{t('Preparing sign-in…')}</p>}
              {google?.enabled && <>
                {google.teacherRegistrationOpen && <fieldset><legend className="mb-2 text-xs text-zinc-400">{t('Join as')}</legend><div className="grid grid-cols-2 gap-2">{(['STUDENT', 'TEACHER'] as const).map(value => <label key={value} className={`cursor-pointer rounded-xl border px-4 py-3 text-sm focus-within:ring-2 focus-within:ring-accent ${role === value ? 'border-accent bg-accent-muted text-accent-soft' : 'border-white/10 text-zinc-400'}`}><input type="radio" name="google-role" checked={role === value} onChange={() => setRole(value)} className="sr-only" />{value === 'STUDENT' ? t('Student') : t('Teacher')}</label>)}</div></fieldset>}
                <GoogleSignInButton role={registrationRole} />
                <p className="text-xs leading-6 text-zinc-400">{t('Sign in securely with Google. Your notes and focus sessions sync across your devices.')}</p>
              </>}
              {configError && <div role="alert" className="text-sm text-rose-200">{t('Unable to load sign-in options.')} <button onClick={() => { setConfigError(false); setConfigRetry(value => value + 1); }} className="text-accent-soft underline">{t('Retry')}</button></div>}
              {google && !google.enabled && <p role="status" className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm leading-6 text-zinc-400">{t('Google sign-in is currently unavailable.')}</p>}
              {visibleError && <p role="alert" className="rounded-xl bg-red-400/10 p-3 text-xs text-red-300">{visibleError}</p>}
            </div>
            {google && !google.googleOnly && <><div className="mt-8 grid grid-cols-2 gap-2 rounded-xl border border-white/[0.06] bg-black/20 p-1.5">
              {(['login', 'register'] as const).map((item) => (
                <button key={item} type="button" onClick={() => setMode(item)} className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-medium transition-all ${mode === item ? 'bg-accent-muted text-accent-soft shadow-[inset_0_0_0_1px_var(--accent-border)]' : 'text-zinc-400 hover:text-zinc-300'}`}>
                  <GraduationCap size={15} /> {item === 'login' ? t("Sign in") : t("Register")}
                </button>
              ))}
            </div>
            <form onSubmit={submit} className="mt-7 space-y-4">
              <p className="text-xs leading-6 text-zinc-400">{t(mode === 'login' ? 'Enter the password you created for AnorDesk.' : 'auth.oneEmailHint')}</p>
              {mode === 'register' && google.teacherRegistrationOpen && <fieldset>
                <legend className="mb-2 text-xs text-zinc-400">{t('Join as')}</legend>
                <div className="grid grid-cols-2 gap-2">
                  {(['STUDENT', 'TEACHER'] as const).map(value => <label key={value} className={`cursor-pointer rounded-xl border p-3 transition ${role === value ? 'border-accent bg-accent-muted text-accent-soft' : 'border-white/10 text-zinc-400 hover:bg-white/5'}`}>
                    <input type="radio" name="role" value={value} checked={role === value} onChange={() => setRole(value)} className="sr-only" />
                    <span className="block text-sm font-medium">{value === 'STUDENT' ? t('Student') : t('Teacher')}</span>
                    <span className="mt-1 block text-xs opacity-70">{value === 'STUDENT' ? t('Student tools') : t('Teacher tools')}</span>
                  </label>)}
                </div>
              </fieldset>}
              {mode === 'register' && <label className="block text-xs text-zinc-400">{t("Nickname")}<input required minLength={3} pattern="[a-z0-9_-]+" maxLength={40} value={nickname} onChange={event => setNickname(event.target.value.toLowerCase())} placeholder={t("your_nickname")} className="mt-2 w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white outline-none focus:border-accent" /><span className="mt-2 block leading-5">{t('auth.usernameHint')}</span></label>}
              {mode === 'register' && <label className="block"><span className="mb-2 block text-xs font-medium text-zinc-400">{t("Full name")}</span><input required value={name} onChange={(event) => setName(event.target.value)} placeholder={t("Your name")} className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-sm text-zinc-100 outline-none transition focus:border-accent focus:shadow-[0_0_0_3px_var(--accent-muted)]" /></label>}
              <label className="block"><span className="mb-2 block text-xs font-medium text-zinc-400">{t("Email")}</span><span className="relative block"><Mail size={15} className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-400" /><input required type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] py-3 pl-11 pr-4 text-sm text-zinc-100 outline-none transition focus:border-accent focus:shadow-[0_0_0_3px_var(--accent-muted)]" /></span></label>
              <label className="block"><span className="mb-2 block text-xs font-medium text-zinc-400">{t("Password")}</span><span className="relative block"><LockKeyhole size={15} className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-400" /><input required minLength={mode === 'register' ? 8 : undefined} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder={t(mode === 'register' ? 'At least 8 characters' : 'Password')} className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] py-3 pl-11 pr-4 text-sm text-zinc-100 outline-none transition focus:border-accent focus:shadow-[0_0_0_3px_var(--accent-muted)]" /></span></label>
              <button type="submit" disabled={isLoading} className="app-button app-button-primary group w-full disabled:cursor-wait disabled:opacity-60">
                {isLoading ? t("Preparing your space…") : mode === 'login' ? t("Enter AnorDesk") : t("Create account")}{!isLoading && <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />}
              </button>
            </form>
            <button type="button" onClick={() => setMode(mode === 'login' ? 'register' : 'login')} className="mt-6 w-full text-center text-xs text-zinc-400 transition hover:text-zinc-300">{mode === 'login' ? t("New here? Create an account") : t("Already have an account? Sign in")}</button>
            </>}
          </div>
        </div>
      </section>
    </main>
  );
};

export default AuthPage;
