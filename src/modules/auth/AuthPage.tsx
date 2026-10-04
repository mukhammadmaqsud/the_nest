import { t } from '@/i18n';
import { useState, type FormEvent } from 'react';
import { ArrowRight, Feather, GraduationCap, LockKeyhole, Mail, Sparkles } from 'lucide-react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuthStore, type UserRole } from '@/store/useAuthStore';

type AuthMode = 'login' | 'register';
const homeForRole = (role: UserRole) => role === 'TEACHER' ? '/teacher' : '/';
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
  const [error, setError] = useState('');

  if (!isLoading && isAuthenticated && user) return <Navigate to={user.profile.onboardingComplete ? homeForRole(user.role) : profileForRole(user.role)} replace />;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    try {
      const account = mode === 'login' ? await login({ email, password }) : await register({ name, nickname, email, password, role });
      navigate(account.profile.onboardingComplete ? homeForRole(account.role) : profileForRole(account.role), { replace: true });
    } catch (failure) { setError(failure instanceof Error ? failure.message : t("Unable to sign in. Please retry.")); }
  };

  return (
    <main className="relative grid h-[100dvh] min-h-[100dvh] w-full flex-1 items-center justify-items-center overflow-y-auto bg-[#08080a] px-5 py-10 text-zinc-100">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_15%,color-mix(in_srgb,var(--accent)_14%,transparent),transparent_42%)]" />
      <div className="pointer-events-none absolute inset-0 opacity-[0.035] [background-image:linear-gradient(rgba(255,255,255,.4)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.4)_1px,transparent_1px)] [background-size:48px_48px]" />
      <section className="relative grid w-full max-w-5xl overflow-hidden rounded-[2rem] border border-white/[0.08] bg-[#0d0d11]/90 shadow-2xl shadow-black/60 backdrop-blur-2xl motion-safe:animate-page-enter lg:grid-cols-[1.05fr_0.95fr]">
        <div className="hidden min-h-[640px] flex-col justify-between border-r border-white/[0.06] p-12 lg:flex">
          <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-accent-foreground shadow-[0_0_28px_var(--accent-glow)]"><Feather size={19} /></span><span className="text-sm font-semibold tracking-[0.22em]">THE NEST</span></div>
          <div>
            <p className="mb-5 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.24em] text-accent-soft"><Sparkles size={14} /> {t("Your learning sanctuary")}</p>
            <h1 className="max-w-md text-5xl font-medium leading-[1.08] tracking-[-0.04em] text-white">{t("Focus deeply.")}<br />{t("Learn without noise.")}</h1>
            <p className="mt-6 max-w-sm text-sm leading-7 text-zinc-500">{t("One calm workspace for notes, focused sessions, courses, and meaningful progress.")}</p>
          </div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-zinc-700">{t("Focus · Learn · Grow")}</p>
        </div>
        <div className="flex min-h-[640px] items-center p-7 sm:p-12">
          <div className="w-full">
            <div className="mb-9 lg:hidden"><span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-accent-foreground"><Feather size={18} /></span></div>
            <p className="text-xs font-medium uppercase tracking-[0.22em] text-accent-soft">{t("Welcome to The Nest")}</p>
            <h2 className="mt-3 text-3xl font-medium tracking-tight text-white">{mode === 'login' ? t("Return to your space") : t("Create your space")}</h2>
            <p className="mt-2 text-sm text-zinc-500">{t("Your notes. Your focus. Your own space.")}</p>
            <div className="mt-8 grid grid-cols-2 gap-2 rounded-xl border border-white/[0.06] bg-black/20 p-1.5">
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
                {isLoading ? t("Preparing your space…") : mode === 'login' ? t("Enter The Nest") : t("Create account")}{!isLoading && <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />}
              </button>
            </form>
            <button type="button" onClick={() => setMode(mode === 'login' ? 'register' : 'login')} className="mt-6 w-full text-center text-xs text-zinc-500 transition hover:text-zinc-300">{mode === 'login' ? t("New here? Create an account") : t("Already have an account? Sign in")}</button>
          </div>
        </div>
      </section>
    </main>
  );
};

export default AuthPage;
