import { Clock3, Menu, UserRound, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { t } from '@/i18n';
import type { UserRole } from '@/store/useAuthStore';
import { workspaceNavigation, type WorkspaceNavItem } from '@/lib/workspaceNavigation';

export default function BottomNav({ role }: { role?: UserRole }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const { pathname } = useLocation();
  const profileItem: WorkspaceNavItem = { id: 'profile', to: role === 'TEACHER' ? '/teacher/profile' : '/profile', label: t('Profile'), icon: UserRound };
  const allItems = workspaceNavigation(role);
  const items = role === 'TEACHER' ? [...allItems, profileItem] : allItems.slice(0, 4);
  const menuActive = !items.some(item => item.end ? pathname === item.to : pathname === item.to || pathname.startsWith(`${item.to}/`));

  useEffect(() => { dialogRef.current?.close(); }, [pathname]);
  useEffect(() => {
    if (!menuOpen) return;
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => { dialog?.close(); };
  }, [menuOpen]);

  const menuItems = [
    ...allItems,
    profileItem,
  ];

  return <><nav aria-label={t('Mobile navigation')} className="fixed bottom-0 left-0 right-0 z-50 flex border-t border-white/[0.08] bg-[#101014]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
    {items.map(({ to, label, icon: Icon, end, upcoming }) => <NavLink key={to} to={to} end={end} aria-label={upcoming ? `${label} · ${t('In development')}` : label} title={upcoming ? `${label} · ${t('In development')}` : label} className={({ isActive }) => `motion-press flex h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 px-0.5 text-[10px] font-medium min-[360px]:text-[11px] transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-accent-soft motion-reduce:transition-none ${isActive ? 'text-accent-soft' : upcoming ? 'text-zinc-500 active:text-zinc-300' : 'text-zinc-400 active:text-zinc-200'}`}>
      {({ isActive }) => <><span className={`relative flex h-8 w-10 items-center justify-center rounded-xl transition-colors ${isActive ? 'bg-accent-muted' : ''}`}><span aria-hidden="true"><Icon size={21} strokeWidth={isActive ? 2 : 1.7} /></span>{upcoming && <span aria-hidden="true" className="absolute right-0.5 top-0 rounded-full bg-[#101014] p-0.5 text-zinc-400"><Clock3 size={9} /></span>}</span><span className="max-w-full truncate">{label}</span></>}
    </NavLink>)}
    {role !== 'TEACHER' && <button type="button" onClick={() => setMenuOpen(true)} aria-expanded={menuOpen} aria-controls="mobile-menu" aria-haspopup="dialog" className={`motion-press flex h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 px-0.5 text-[10px] font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-accent-soft min-[360px]:text-[11px] ${menuActive || menuOpen ? 'text-accent-soft' : 'text-zinc-400'}`}><span className={`flex h-8 w-10 items-center justify-center rounded-xl ${menuActive || menuOpen ? 'bg-accent-muted' : ''}`}><Menu aria-hidden="true" size={21} strokeWidth={1.7} /></span>{t('Menu')}</button>}
  </nav>
  {role !== 'TEACHER' && <dialog ref={dialogRef} id="mobile-menu" aria-labelledby="mobile-menu-title" onClose={() => setMenuOpen(false)} onClick={event => { if (event.target === event.currentTarget) setMenuOpen(false); }} className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] top-auto mx-auto mb-0 max-h-[calc(100dvh-7rem)] w-[calc(100%-1.5rem)] max-w-md overflow-y-auto rounded-2xl border border-white/10 bg-[#101014] p-4 text-zinc-100 shadow-2xl backdrop:bg-black/60">
    {menuOpen && <>
      <div className="mb-3 flex items-center justify-between gap-3"><h2 id="mobile-menu-title" className="text-sm font-medium text-zinc-300">{t('Menu')}</h2><button type="button" onClick={() => setMenuOpen(false)} aria-label={t('Close menu')} className="flex h-11 w-11 items-center justify-center rounded-xl text-zinc-400 hover:bg-white/5"><X aria-hidden="true" size={20} /></button></div>
      <nav aria-label={t('All pages')} className="grid grid-cols-2 gap-2">
        {menuItems.map(({ id, to, label, icon: Icon, end }) => <NavLink key={id} to={to} end={end} onClick={() => setMenuOpen(false)} className={({ isActive }) => `motion-press flex min-h-12 min-w-0 items-center gap-3 rounded-xl border px-3 py-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-soft ${isActive ? 'border-accent bg-accent-muted text-accent-soft' : 'border-transparent text-zinc-300 hover:bg-white/5'}`}><Icon aria-hidden="true" size={19} strokeWidth={1.7} className="shrink-0" /><span className="min-w-0 break-words">{label}</span></NavLink>)}
      </nav>
    </>}
  </dialog>}
  </>;
}
