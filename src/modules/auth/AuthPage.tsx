import { t } from '@/i18n';
import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, GraduationCap, LockKeyhole, Mail, Sparkles } from 'lucide-react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuthStore, type UserRole } from '@/store/useAuthStore';
import { api } from '@/lib/api';
import Logo from '@/components/ui/Logo';
import LoadingScreen from '@/components/ui/LoadingScreen';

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
  const [error, setError] = useState(() => new URLSearchParams(window.location.search).has('google_error') ? t('Google sign-in was not completed. Please try again.') : '');
  const [google, setGoogle] = useState<{ enabled: boolean; googleOnly: boolean } | null>(null);
  const [configError, setConfigError] = useState(false);
  const [configRetry, setConfigRetry] = useState(0);
  useEffect(() => {
    let alive = true;
    void api<{ enabled: boolean; googleOnly: boolean }>('/auth/google/config/').then(config => {
      if (alive) setGoogle(config);
    }).catch(() => { if (alive) setConfigError(true); });
    return () => { alive = false; };
  }, [configRetry]);

  if (!isLoading && isAuthenticated && user) return <Navigate to={user.profile.onboardingComplete ? homeForRole(user.role) : profileForRole(user.role)} replace />;
  if (isLoading) return <LoadingScreen />;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    try {
      const account = mode === 'login' ? await login({ email, password }) : await register({ name, nickname, email, password, role });
      navigate(account.profile.onboardingComplete ? homeForRole(account.role) : profileForRole(account.role), { replace: true });
    } catch (failure) { setError(failure instanceof Error ? failure.message : t("Unable to sign in. Please retry.")); }
  };

  return (
    <main className="relative grid h-[100dvh] min-h-[100dvh] w-full flex-1 brand-pomegranate items-center justify-items-center overflow-y-auto bg-[#08080a] px-5 py-10 text-zinc-100">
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
        <div className="flex min-h-[640px] items-center p-7 sm:p-12">
          <div className="w-full">
            <Logo iconClassName="h-12 w-12" className="mb-9 lg:hidden" />
            <p className="text-xs font-medium uppercase tracking-[0.22em] text-accent-soft">{t("Welcome to AnorDesk")}</p>
            <h2 className="mt-3 text-3xl font-medium tracking-tight text-white">{mode === 'login' ? t("Return to your space") : t("Create your space")}</h2>
            <p className="mt-2 text-sm text-zinc-500">{t("Your notes. Your focus. Your own space.")}</p>
            <div className="mt-7 space-y-4">
              {google?.enabled && <>
                <fieldset><legend className="mb-2 text-xs text-zinc-400">{t('Join as')}</legend><div className="grid grid-cols-2 gap-2">{(['STUDENT', 'TEACHER'] as const).map(value => <label key={value} className={`cursor-pointer rounded-xl border px-4 py-3 text-sm ${role === value ? 'border-accent bg-accent-muted text-accent-soft' : 'border-white/10 text-zinc-400'}`}><input type="radio" name="google-role" checked={role === value} onChange={() => setRole(value)} className="sr-only" />{value === 'STUDENT' ? t('Student') : t('Teacher')}</label>)}</div></fieldset>
                <a href={`/api/auth/google/start/?role=${role}`} className="flex min-h-12 items-center justify-center gap-3 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-zinc-900 transition hover:bg-zinc-200">
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5"><path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2.1H12v4h5.4a4.6 4.6 0 0 1-2 3v2.6h3.3c1.9-1.8 2.9-4.3 2.9-7.5Z"/><path fill="#34A853" d="M12 22c2.7 0 5-.9 6.7-2.4l-3.3-2.6c-.9.6-2 1-3.4 1-2.6 0-4.8-1.7-5.6-4.1H3v2.7A10 10 0 0 0 12 22Z"/><path fill="#FBBC05" d="M6.4 13.9a6 6 0 0 1 0-3.8V7.4H3a10 10 0 0 0 0 9.2l3.4-2.7Z"/><path fill="#EA4335" d="M12 6c1.5 0 2.8.5 3.9 1.5l2.9-2.9A9.6 9.6 0 0 0 12 2a10 10 0 0 0-9 5.4l3.4 2.7A6 6 0 0 1 12 6Z"/></svg>{t('Continue with Google')}
                </a>
                <p className="text-xs leading-6 text-zinc-500">{t('Sign in securely with Google. Allow Drive access to keep a private backup of your notes.')}</p>
              </>}
              {configError && <div role="alert" className="text-sm text-rose-200">{t('Unable to load sign-in options.')} <button onClick={() => { setConfigError(false); setConfigRetry(value => value + 1); }} className="underline">{t('Retry')}</button></div>}
              {error && google?.googleOnly && <p role="alert" className="rounded-xl bg-red-400/10 p-3 text-xs text-red-300">{error}</p>}
            </div>
            {google && !google.googleOnly && <><div className="mt-8 grid grid-cols-2 gap-2 rounded-xl border border-white/[0.06] bg-black/20 p-1.5">
              {(['login', 'register'] as const).map((item) => (
                <button key={item} type="button" onClick={() => setMode(item)} className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-xs font-medium transition-all ${mode === item ? 'bg-accent-muted text-accent-soft shadow-[inset_0_0_0_1px_var(--accent-border)]' : 'text-zinc-500 hover:text-zinc-300'}`}>
                  <GraduationCap size={15} /> {item === 'login' ? t("Sign in") : t("Register")}
                </button>
              ))}
            </div>
            <form onSubmit={submit} className="mt-7 space-y-4">
              {error && <p role="alert" className="rounded-xl bg-red-400/10 p-3 text-xs text-red-300">{error}</p>}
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
