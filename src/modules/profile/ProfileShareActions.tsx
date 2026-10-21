import { useState } from 'react';
import { Check, Copy, ExternalLink, MessageCircle, Send, Share2 } from 'lucide-react';
import { t } from '@/i18n';
import { publicProfileUrl } from '@/lib/profileSharing';
import type { Profile } from '@/store/useAuthStore';
import Modal from '@/components/ui/Modal';
import ProfileAvatar from './ProfileAvatar';
import { smsInviteUrl } from '@/lib/smsInvite';

export default function ProfileShareActions({ profile }: { profile: Partial<Profile> }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<'idle' | 'copied' | 'manual'>('idle');
  const url = publicProfileUrl(profile.nickname ?? '');
  if (!url) return null;
  const name = profile.isPublic === false ? `@${profile.nickname}` : profile.name || `@${profile.nickname}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setStatus('copied'); }
    catch { setStatus('manual'); setOpen(true); }
  };
  const share = async () => {
    try { await navigator.share({ title: `${name} · AnorDesk`, url }); }
    catch (error) { if (!(error instanceof Error && error.name === 'AbortError')) await copy(); }
  };
  const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.035] px-3.5 text-xs font-medium text-zinc-300 transition hover:border-white/20 hover:bg-white/[0.065] focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-soft';
  const social = 'flex min-w-20 flex-col items-center gap-2.5 rounded-2xl p-2 text-xs text-zinc-300 hover:bg-white/[0.035] focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-soft';
  return <>
    <div className="flex min-w-0 flex-wrap gap-2"><button type="button" onClick={() => { setStatus('idle'); setOpen(true); }} className={button}><Share2 size={15} />{t('profile.share')}</button><button type="button" onClick={() => void copy()} className={button}>{status === 'copied' ? <Check size={15} /> : <Copy size={15} />}{t(status === 'copied' ? 'profile.linkCopied' : 'profile.copyLink')}</button></div>
    {open && <Modal title={t('profile.shareTitle')} onClose={() => setOpen(false)}>
      <div className="mb-6 flex items-center gap-3"><ProfileAvatar url={profile.isPublic === false ? null : profile.avatar} name={name} className="h-12 w-12 rounded-2xl text-xl" /><div className="min-w-0"><p className="truncate text-sm font-medium">{name}</p><p className="mt-1 truncate text-xs text-zinc-500">@{profile.nickname}</p></div></div>
      <p className="text-xs leading-6 text-zinc-400">{t(profile.isPublic === false ? 'profile.sharePrivateHint' : 'profile.shareHint')}</p>
      <div className="my-6 flex flex-wrap justify-center gap-3 sm:gap-5">
        <a href={`https://t.me/share/url?${new URLSearchParams({ url, text: `${name} · AnorDesk` })}`} target="_blank" rel="noopener noreferrer" className={social}><span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#229ed9]"><Send size={24} className="-ml-0.5 text-white" /></span>Telegram</a>
        <a href={`https://wa.me/?${new URLSearchParams({ text: `${name} · AnorDesk\n${url}` })}`} target="_blank" rel="noopener noreferrer" className={social}><span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#25d366]"><MessageCircle size={27} className="text-white" /></span>WhatsApp</a>
        <a href={smsInviteUrl('', t('contacts.inviteText', { url }))!} className={social}><span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#5262cb]"><MessageCircle size={25} className="text-white" /></span>SMS</a>
        {typeof navigator.share === 'function' && <button type="button" onClick={() => void share()} className={social}><span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/10"><ExternalLink size={24} /></span>{t('profile.moreShare')}</button>}
      </div>
      <label className="block text-xs text-zinc-500">{t('profile.link')}<div className="mt-2 flex min-w-0 items-center gap-2 rounded-2xl border border-white/10 bg-black/25 p-2"><input readOnly aria-label={t('profile.link')} value={url} onFocus={event => event.target.select()} className="min-w-0 flex-1 bg-transparent px-2 py-2.5 text-xs text-zinc-300 outline-none" /><button type="button" aria-label={t(status === 'copied' ? 'profile.linkCopied' : 'profile.copyLink')} onClick={() => void copy()} className="flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-accent px-3.5 text-xs font-medium text-accent-foreground">{status === 'copied' ? <Check size={15} /> : <Copy size={15} />}<span className="hidden sm:inline">{t(status === 'copied' ? 'profile.linkCopied' : 'profile.copyLink')}</span></button></div></label>
      <p role="status" className="mt-3 min-h-5 text-xs text-zinc-400">{status === 'manual' ? t('profile.copyManually') : status === 'copied' ? t('profile.linkCopied') : ''}</p>
    </Modal>}
  </>;
}
