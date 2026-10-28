import { useEffect, useState, useSyncExternalStore, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import Logo from '@/components/ui/Logo';
import { api, ApiError } from '@/lib/api';
import { clearPasswordResetEntry, passwordResetEntry, resetEntryRevision, watchResetEntry } from '@/lib/passwordResetEntry';
import { t } from '@/i18n';

export default function PasswordResetPage() {
  const revision = useSyncExternalStore(watchResetEntry, resetEntryRevision, () => 0);
  const [attempt, setAttempt] = useState(0);
  return <PasswordResetForm key={`${revision}:${attempt}`} onRetry={() => setAttempt(value => value + 1)} />;
}

function PasswordResetForm({ onRetry }: { onRetry: () => void }) {
  const [entry] = useState(passwordResetEntry);
  const [nickname, setNickname] = useState('');
  const [loading, setLoading] = useState(!entry.invalid);
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [expired, setExpired] = useState(entry.invalid);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let alive = true;
    if (entry.invalid) return;
    const options = entry.token ? { method: 'POST', body: JSON.stringify({ token: entry.token }) } : {};
    void api<{ nickname: string }>('/auth/password-reset/', options).then(result => {
      if (alive) { setNickname(result.nickname); clearPasswordResetEntry(); }
    }).catch(failure => {
      if (!alive) return;
      if (failure instanceof ApiError && [400, 401, 403].includes(failure.status)) setExpired(true);
      else setError(failure instanceof Error ? failure.message : t('error.generic'));
    }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [entry]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    if (password !== repeat) { setError(t('auth.passwordMismatch')); return; }
    setBusy(true); setError('');
    try {
      await api('/auth/password-reset/confirm/', { method: 'POST', body: JSON.stringify({ password }) });
      setPassword(''); setRepeat(''); setDone(true);
    } catch (failure) {
      if (failure instanceof ApiError && typeof failure.details === 'object' && failure.details && 'code' in failure.details && failure.details.code === 'password_reset_invalid') setExpired(true);
      else setError(failure instanceof Error ? failure.message : t('error.generic'));
    } finally { setBusy(false); }
  };

  return <main className="auth-page brand-pomegranate"><section className="auth-form" aria-labelledby="password-reset-title">
    <Logo iconClassName="h-9 w-9" className="mb-8" />
    <h1 id="password-reset-title" className="text-2xl font-semibold tracking-tight text-white">{t(done ? 'auth.passwordChanged' : 'auth.passwordResetTitle')}</h1>
    {loading && <p role="status" className="mt-5 text-sm text-zinc-400">{t('auth.checkingReset')}</p>}
    {expired && <p role="alert" className="mt-5 text-sm leading-7 text-zinc-300">{t('auth.passwordResetInvalid')}</p>}
    {error && <p role="alert" className="mt-5 rounded-xl bg-red-400/10 p-3 text-sm leading-6 text-red-200">{error}</p>}
    {done ? <><p role="status" className="mt-4 text-sm leading-7 text-zinc-300">{t('auth.passwordResetDone')}</p><Link to="/auth?reset=success" className="app-button app-button-primary mt-6 w-full">{t('Sign in')}</Link></> : !loading && !expired && nickname && <form className="mt-5 space-y-4" onSubmit={submit}>
      <p className="break-all text-sm text-zinc-300">@{nickname}</p>
      <p className="text-sm leading-7 text-zinc-400">{t('auth.passwordResetHint')}</p>
      <label className="block text-sm text-zinc-400">{t('auth.newPassword')}<input type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={password} onChange={event => setPassword(event.target.value)} className="app-field mt-2" /></label>
      <label className="block text-sm text-zinc-400">{t('auth.repeatPassword')}<input type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={repeat} onChange={event => setRepeat(event.target.value)} className="app-field mt-2" /></label>
      <button type="submit" disabled={busy} aria-busy={busy} className="app-button app-button-primary w-full">{t(busy ? 'Saving…' : 'auth.savePassword')}</button>
    </form>}
    {!loading && error && !nickname && !expired && <button type="button" className="app-button app-button-secondary mt-5 w-full" onClick={onRetry}>{t('Retry')}</button>}
    {!done && <Link to="/auth" className="app-button app-button-secondary mt-3 w-full">{t('Sign in')}</Link>}
  </section></main>;
}
