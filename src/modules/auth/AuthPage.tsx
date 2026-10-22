import GoogleSignInButton from '@/components/GoogleSignInButton';
import { googleCallbackError } from '@/lib/googleSignIn';
import { t } from '@/i18n';
import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, GraduationCap, LockKeyhole, Mail, Sparkles } from 'lucide-react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuthStore, type UserRole } from '@/store/useAuthStore';
import { api } from '@/lib/api';
import Logo from '@/components/ui/Logo';
import LoadingScreen from '@/components/ui/LoadingScreen';
import { learningReturn, rememberLearningReturn } from '@/lib/learningReturn';
import { pendingProfileReturn } from '@/lib/profileSharing';
import { pendingChatReturn } from '@/lib/chatReturn';

type AuthMode = 'login' | 'register';
const homeForRole = (role: UserRole) => role === 'TEACHER' ? '/teacher' : '/app';
const profileForRole = (role: UserRole) => role === 'TEACHER' ? '/teacher/profile' : '/profile';

const AuthPage = () => {
  const navigate = useNavigate();
  const { login, register, isLoading, isAuthenticated, user } = useAuthStore();
  const [mode, setMode] = useState<AuthMode>('login');
  const [role, setRole] = useState<UserRole>('STUDENT');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [error, setError] = useState(() => { const key = googleCallbackError(window.location.search); return key ? t(key) : ''; });
  const [google, setGoogle] = useState<{ enabled: boolean; googleOnly: boolean } | null>(null);
  const [configError, setConfigError] = useState(false);
  const [configRetry, setConfigRetry] = useState(0);
  useEffect(() => { rememberLearningReturn(new URLSearchParams(window.location.search).get('next')); }, []);
  useEffect(() => {
    let alive = true;
    void api<{ enabled: boolean; googleOnly: boolean }>('/auth/google/config/').then(config => {
      if (alive) setGoogle(config);
    }).catch(() => { if (alive) setConfigError(true); });
    return () => { alive = false; };
  }, [configRetry]);

  if (!isLoading && isAuthenticated && user) return <Navigate to={user.profile.onboardingComplete ? pendingChatReturn() || pendingProfileReturn() || (user.role === 'STUDENT' ? learningReturn() : null) || homeForRole(user.role) : pendingChatReturn() ? '/chat/profile' : profileForRole(user.role)} replace />;
  if (isLoading) return <LoadingScreen />;

  const callbackSucceeded = new URLSearchParams(window.location.search).get('google') === 'success';
  const visibleError = error || (callbackSucceeded ? t('Your Google session could not be restored. Please sign in again.') : '');

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    const chatDestination = pendingChatReturn();
    try {
      const account = mode === 'login' ? await login({ email, password }) : await register({ name, nickname, email, password, role });
      navigate(account.profile.onboardingComplete ? chatDestination || pendingProfileReturn() || (account.role === 'STUDENT' ? learningReturn() : null) || homeForRole(account.role) : chatDestination ? '/chat/profile' : profileForRole(account.role), { replace: true });
    } catch (failure) { setError(failure instanceof Error ? failure.message : t("Unable to sign in. Please retry.")); }
  };

  return (
    <main className="relative grid h-[100dvh] min-h-[100dvh] w-full flex-1 brand-pomegranate items-start justify-items-center overflow-y-auto bg-[#08080a] px-5 pb-10 pt-24 text-zinc-100 lg:items-center lg:py-10">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_15%,color-mix(in_srgb,var(--accent)_14%,transparent),transparent_42%)]" />
      <div className="pointer-events-none absolute inset-0 opacity-[0.035] [background-image:linear-gradient(rgba(255,255,255,.4)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.4)_1px,transparent_1px)] [background-size:48px_48px]" />
      <Link to="/" className="absolute left-5 top-5 z-10 flex min-h-11 items-center gap-2 rounded-full border border-rose-300/15 bg-rose-950/30 px-4 py-2 text-sm text-rose-200 transition hover:bg-rose-900/40 sm:left-8 sm:top-7"><ArrowLeft size={16} />{t('Back to home')}</Link>
      <section className="relative grid w-full max-w-5xl overflow-hidden rounded-[2rem] border border-white/[0.08] bg-[#0d0d11]/90 shadow-2xl shadow-black/60 backdrop-blur-2xl motion-safe:animate-page-enter lg:grid-cols-[1.05fr_0.95fr]">
        <div className="hidden min-h-[640px] flex-col justify-between border-r border-white/[0.06] p-12 lg:flex">
          <Logo iconClassName="h-12 w-12" />
          <div>
            <p className="mb-5 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.24em] text-accent-soft"><Sparkles size={14} /> {t("Your learning sanctuary")}</p>
            <h1 className="max-w-md text-5xl font-medium leading-[1.08] tracking-[-0.04em] text-white">{t("Focus deeply.")}<br />{t("Learn without noise.")}</h1>
            <p className="mt-6 max-w-sm text-sm leading-7 text-zinc-500">{t("One calm workspace for notes, focused sessions, courses, and meaningful progress.")}</p>
          </div>
          <div aria-hidden="true" className="h-px w-16 bg-gradient-to-r from-rose-400/50 to-transparent" />
        </div>
        <div className="flex min-h-0 items-center p-5 sm:min-h-[640px] sm:p-12">
          <div className="w-full">
            <Logo iconClassName="h-12 w-12" className="mb-6 lg:hidden" />
            <p className="text-xs font-medium uppercase tracking-[0.22em] text-accent-soft">{t("Welcome to AnorDesk")}</p>
            <h2 className="mt-3 text-2xl sm:text-3xl font-medium tracking-tight text-white">{mode === 'login' ? t("Return to your space") : t("Create your space")}</h2>
            <p className="mt-2 text-sm text-zinc-500">{t("Your notes. Your focus. Your own space.")}</p>
            <div className="mt-7 space-y-4">
              {!google && !configError && <p role="status" className="text-sm text-zinc-400">{t('Preparing sign-in…')}</p>}
              {google?.enabled && <>
                <fieldset><legend className="mb-2 text-xs text-zinc-400">{t('Join as')}</legend><div className="grid grid-cols-2 gap-2">{(['STUDENT', 'TEACHER'] as const).map(value => <label key={value} className={`cursor-pointer rounded-xl border px-4 py-3 text-sm focus-within:ring-2 focus-within:ring-accent ${role === value ? 'border-accent bg-accent-muted text-accent-soft' : 'border-white/10 text-zinc-400'}`}><input type="radio" name="google-role" checked={role === value} onChange={() => setRole(value)} className="sr-only" />{value === 'STUDENT' ? t('Student') : t('Teacher')}</label>)}</div></fieldset>
                <GoogleSignInButton role={role} />
                <p className="text-xs leading-6 text-zinc-500">{t('Sign in securely with Google. Your notes and focus sessions sync across your devices.')}</p>
              </>}
              {configError && <div role="alert" className="text-sm text-rose-200">{t('Unable to load sign-in options.')} <button onClick={() => { setConfigError(false); setConfigRetry(value => value + 1); }} className="underline">{t('Retry')}</button></div>}
              {google && !google.enabled && <p role="status" className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm leading-6 text-zinc-400">{t('Google sign-in is currently unavailable.')}</p>}
              {visibleError && <p role="alert" className="rounded-xl bg-red-400/10 p-3 text-xs text-red-300">{visibleError}</p>}
            </div>
            {google && !google.googleOnly && <><div className="mt-8 grid grid-cols-2 gap-2 rounded-xl border border-white/[0.06] bg-black/20 p-1.5">
              {(['login', 'register'] as const).map((item) => (
                <button key={item} type="button" onClick={() => setMode(item)} className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-xs font-medium transition-all ${mode === item ? 'bg-accent-muted text-accent-soft shadow-[inset_0_0_0_1px_var(--accent-border)]' : 'text-zinc-500 hover:text-zinc-300'}`}>
                  <GraduationCap size={15} /> {item === 'login' ? t("Sign in") : t("Register")}
                </button>
              ))}
            </div>
            <form onSubmit={submit} className="mt-7 space-y-4">
              <p className="text-xs leading-6 text-zinc-400">{t(mode === 'login' ? 'Enter the password you created for AnorDesk.' : 'Create a separate password for your AnorDesk account.')}</p>
              {mode === 'register' && <fieldset>
                <legend className="mb-2 text-xs text-zinc-500">{t('Join as')}</legend>
                <div className="grid grid-cols-2 gap-2">
                  {(['STUDENT', 'TEACHER'] as const).map(value => <label key={value} className={`cursor-pointer rounded-xl border p-3 transition ${role === value ? 'border-accent bg-accent-muted text-accent-soft' : 'border-white/10 text-zinc-500 hover:bg-white/5'}`}>
                    <input type="radio" name="role" value={value} checked={role === value} onChange={() => setRole(value)} className="sr-only" />
                    <span className="block text-sm font-medium">{value === 'STUDENT' ? t('Student') : t('Teacher')}</span>
                    <span className="mt-1 block text-[10px] opacity-70">{value === 'STUDENT' ? t('Student tools') : t('Teacher tools')}</span>
                  </label>)}
                </div>
              </fieldset>}
              {mode === 'register' && <label className="block text-xs text-zinc-500">{t("Nickname")}<input required pattern="[a-z0-9_-]+" maxLength={40} value={nickname} onChange={event => setNickname(event.target.value.toLowerCase())} placeholder={t("your_nickname")} className="mt-2 w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white outline-none focus:border-accent" /></label>}
              {mode === 'register' && <label className="block"><span className="mb-2 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">{t("Full name")}</span><input required value={name} onChange={(event) => setName(event.target.value)} placeholder={t("Your name")} className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-sm text-zinc-100 outline-none transition focus:border-accent focus:shadow-[0_0_0_3px_var(--accent-muted)]" /></label>}
              <label className="block"><span className="mb-2 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">{t("Email")}</span><span className="relative block"><Mail size={15} className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-600" /><input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] py-3 pl-11 pr-4 text-sm text-zinc-100 outline-none transition focus:border-accent focus:shadow-[0_0_0_3px_var(--accent-muted)]" /></span></label>
              <label className="block"><span className="mb-2 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">{t("Password")}</span><span className="relative block"><LockKeyhole size={15} className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-600" /><input required minLength={8} type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder={t("At least 8 characters")} className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] py-3 pl-11 pr-4 text-sm text-zinc-100 outline-none transition focus:border-accent focus:shadow-[0_0_0_3px_var(--accent-muted)]" /></span></label>
              <button type="submit" disabled={isLoading} className="group flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-accent-foreground shadow-[0_0_28px_var(--accent-glow)] transition hover:brightness-110 disabled:cursor-wait disabled:opacity-60">
                {isLoading ? t("Preparing your space…") : mode === 'login' ? t("Enter AnorDesk") : t("Create account")}{!isLoading && <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />}
              </button>
            </form>
            <button type="button" onClick={() => setMode(mode === 'login' ? 'register' : 'login')} className="mt-6 w-full text-center text-xs text-zinc-500 transition hover:text-zinc-300">{mode === 'login' ? t("New here? Create an account") : t("Already have an account? Sign in")}</button>
            </>}
          </div>
        </div>
      </section>
    </main>
  );
};

export default AuthPage;
