import { useState } from 'react';
import { Check, Copy, Share2 } from 'lucide-react';
import { t } from '@/i18n';
import { publicProfileUrl } from '@/lib/profileSharing';
import type { Profile } from '@/store/useAuthStore';

export default function ProfileShareActions({ profile }: { profile: Partial<Profile> }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'manual'>('idle');
  const url = publicProfileUrl(profile.nickname ?? '');
  if (!url) return null;
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setStatus('copied'); }
    catch { setStatus('manual'); }
  };
  const share = async () => {
    setStatus('idle');
    if (!navigator.share) { await copy(); return; }
    try { await navigator.share({ title: `${profile.isPublic === false ? `@${profile.nickname}` : profile.name || `@${profile.nickname}`} · AnorDesk`, url }); }
    catch (error) { if (!(error instanceof Error && error.name === 'AbortError')) await copy(); }
  };
  const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.035] px-3.5 text-xs font-medium text-zinc-300 transition hover:border-white/20 hover:bg-white/[0.065] focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-soft';
  return <div className="flex min-w-0 flex-col gap-2">
    <div className="flex flex-wrap gap-2"><button type="button" onClick={() => void share()} className={button}><Share2 size={15} />{t('profile.share')}</button><button type="button" onClick={() => void copy()} className={button}>{status === 'copied' ? <Check size={15} /> : <Copy size={15} />}{t(status === 'copied' ? 'profile.linkCopied' : 'profile.copyLink')}</button></div>
    <span role="status" className="sr-only">{status === 'copied' ? t('profile.linkCopied') : ''}</span>
    {status === 'manual' && <label className="block max-w-full text-xs text-zinc-400">{t('profile.copyManually')}<input aria-label={t('profile.link')} readOnly value={url} onFocus={event => event.target.select()} className="mt-2 min-w-0 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-xs text-zinc-200" /></label>}
  </div>;
}
