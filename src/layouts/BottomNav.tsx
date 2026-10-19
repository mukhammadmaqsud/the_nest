import { Clock3, Menu, UserRound } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { t } from '@/i18n';
import type { UserRole } from '@/store/useAuthStore';
import { workspaceNavigation, type WorkspaceNavItem } from '@/lib/workspaceNavigation';

export default function BottomNav({ role }: { role?: UserRole }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  const profileItem: WorkspaceNavItem = { id: 'profile', to: role === 'TEACHER' ? '/teacher/profile' : '/profile', label: t('Profile'), icon: UserRound };
  const allItems = workspaceNavigation(role);
  const items = role === 'TEACHER' ? [...allItems, profileItem] : allItems.slice(0, 4);
  const menuActive = !items.some(item => item.end ? pathname === item.to : pathname === item.to || pathname.startsWith(`${item.to}/`));

  useEffect(() => { menuRef.current?.hidePopover(); }, [pathname]);
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 768px)');
    const closeOnDesktop = () => { if (desktop.matches) menuRef.current?.hidePopover(); };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  const menuItems = [...allItems, profileItem].filter(item => !items.some(visible => visible.id === item.id));

  return <><nav aria-label={t('Mobile navigation')} className="fixed bottom-0 left-0 right-0 z-50 flex border-t border-white/[0.08] bg-[#101014]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
    {items.map(({ to, label, icon: Icon, end, upcoming }) => <NavLink key={to} to={to} end={end} aria-label={upcoming ? `${label} · ${t('In development')}` : label} title={upcoming ? `${label} · ${t('In development')}` : label} className={({ isActive }) => `motion-press flex h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 px-0.5 text-[10px] font-medium min-[360px]:text-[11px] transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-accent-soft motion-reduce:transition-none ${isActive ? 'text-accent-soft' : upcoming ? 'text-zinc-500 active:text-zinc-300' : 'text-zinc-400 active:text-zinc-200'}`}>
      {({ isActive }) => <><span className={`relative flex h-8 w-10 items-center justify-center rounded-xl transition-colors ${isActive ? 'bg-accent-muted' : ''}`}><span aria-hidden="true"><Icon size={21} strokeWidth={isActive ? 2 : 1.7} /></span>{upcoming && <span aria-hidden="true" className="absolute right-0.5 top-0 rounded-full bg-[#101014] p-0.5 text-zinc-400"><Clock3 size={9} /></span>}</span><span className="max-w-full truncate">{label}</span></>}
    </NavLink>)}
    {role !== 'TEACHER' && <button type="button" popoverTarget="mobile-menu" aria-expanded={menuOpen} aria-controls="mobile-menu" aria-haspopup="dialog" className={`motion-press flex h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 px-0.5 text-[10px] font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-accent-soft min-[360px]:text-[11px] ${menuActive || menuOpen ? 'text-accent-soft' : 'text-zinc-400'}`}><span className={`flex h-8 w-10 items-center justify-center rounded-xl ${menuActive || menuOpen ? 'bg-accent-muted' : ''}`}><Menu aria-hidden="true" size={21} strokeWidth={1.7} /></span>{t('Menu')}</button>}
  </nav>
  {role !== 'TEACHER' && <div ref={menuRef} id="mobile-menu" popover="auto" role="dialog" aria-label={t('Menu')} onToggle={event => setMenuOpen(event.newState === 'open')} className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] left-auto right-3 top-auto m-0 max-h-[calc(100dvh-6rem)] w-48 max-w-[calc(100vw-1.5rem)] overflow-y-auto border-0 bg-transparent p-0 text-zinc-100 motion-safe:animate-page-enter">
      <nav aria-label={t('Menu')} className="flex flex-col gap-2 p-1">
        {menuItems.map(({ id, to, label, icon: Icon, end }) => <NavLink key={id} to={to} end={end} onClick={() => menuRef.current?.hidePopover()} className={({ isActive }) => `motion-press flex min-h-12 min-w-0 items-center gap-3 rounded-full border px-4 py-3 text-sm font-medium shadow-[0_4px_16px_rgba(0,0,0,0.2)] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-soft ${isActive ? 'border-accent bg-[var(--theme-canvas)] text-accent-soft' : 'border-white/10 bg-[#18181c] text-zinc-200 hover:border-[var(--accent-border)] hover:text-accent-soft'}`}><Icon aria-hidden="true" size={18} strokeWidth={1.7} className="shrink-0" /><span className="min-w-0 truncate">{label}</span></NavLink>)}
      </nav>
  </div>}
  </>;
}
