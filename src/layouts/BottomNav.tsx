import { Clock3, Settings2, UserRound } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { t } from '@/i18n';
import type { UserRole } from '@/store/useAuthStore';
import { workspaceNavigation, type WorkspaceNavItem } from '@/lib/workspaceNavigation';
import { useBackLayer } from '@/lib/useBackLayer';
import { confirmNavigation } from '@/lib/navigationGuard';

export default function BottomNav({ role, hasUnread = false }: { role?: UserRole; hasUnread?: boolean }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useBackLayer(menuOpen, () => menuRef.current?.hidePopover(), 250);
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const profileItem: WorkspaceNavItem = { id: 'profile', to: role === 'TEACHER' ? '/teacher/profile' : '/profile', label: t('Profile'), icon: UserRound };
  const profileSettings = pathname === profileItem.to && new URLSearchParams(search).get('view') === 'settings';
  const allItems = workspaceNavigation(role);
  const items = role === 'TEACHER' ? [...allItems, profileItem] : allItems.slice(0, 4);
  const menuActive = !items.some(item => item.end ? pathname === item.to : pathname === item.to || pathname.startsWith(`${item.to}/`));

  const handleNavClick = (event: React.MouseEvent, to: string) => {
    if (!confirmNavigation(() => navigate(to))) {
      event.preventDefault();
    }
  };

  useEffect(() => { menuRef.current?.hidePopover(); }, [pathname, search]);
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 768px)');
    const closeOnDesktop = () => { if (desktop.matches) menuRef.current?.hidePopover(); };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  const menuItems = [...allItems, profileItem].filter(item => !items.some(visible => visible.id === item.id));

  return <><nav aria-label={t('Mobile navigation')} className="fixed bottom-0 left-0 right-0 z-50 flex border-t border-white/[0.08] bg-[#101014]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
    {items.map(({ id, to, label, icon: Icon, end, upcoming }) => <NavLink key={to} to={to} end={end} onClick={(e) => handleNavClick(e, to)} aria-label={hasUnread && id.includes('messenger') ? `${label} · ${t('chat.unread')}` : upcoming ? `${label} · ${t('In development')}` : label} title={upcoming ? `${label} · ${t('In development')}` : label} className={({ isActive }) => `motion-press flex h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 px-0.5 text-[10px] font-medium min-[360px]:text-[11px] transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-accent-soft motion-reduce:transition-none ${isActive ? 'text-accent-soft' : upcoming ? 'text-zinc-500 active:text-zinc-300' : 'text-zinc-400 active:text-zinc-200'}`}>
      {({ isActive }) => <><span className={`relative flex h-8 w-10 items-center justify-center rounded-xl transition-colors ${isActive ? 'bg-accent-muted' : ''}`}><span aria-hidden="true"><Icon size={21} strokeWidth={isActive ? 2 : 1.7} /></span>{hasUnread && id.includes('messenger') && <span className="chat-unread-dot" aria-label={t('chat.unread')} role="img" />}{upcoming && <span aria-hidden="true" className="absolute right-0.5 top-0 rounded-full bg-[#101014] p-0.5 text-zinc-400"><Clock3 size={9} /></span>}</span><span className="max-w-full truncate">{label}</span></>}
    </NavLink>)}
    {role !== 'TEACHER' && <button type="button" popoverTarget="mobile-menu" aria-label={hasUnread ? `${t('Menu')} · ${t('chat.unread')}` : t('Menu')} aria-expanded={menuOpen} aria-controls="mobile-menu" aria-haspopup="dialog" className={`mobile-menu-toggle motion-press flex h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 px-0.5 text-[10px] font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-accent-soft min-[360px]:text-[11px] ${menuActive || menuOpen ? 'text-accent-soft' : 'text-zinc-400'}`}><span className={`relative flex h-8 w-10 items-center justify-center rounded-xl ${menuActive || menuOpen ? 'bg-accent-muted' : ''}`}><svg aria-hidden="true" focusable="false" className="mobile-menu-glyph" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3 6h18" /><path d="M3 12h18" /><path d="M3 18h18" /></svg>{hasUnread && <span className="chat-unread-dot" aria-label={t('chat.unread')} role="img" />}</span>{t('Menu')}</button>}
  </nav>
  {role !== 'TEACHER' && <div ref={menuRef} id="mobile-menu" popover="auto" role="dialog" aria-label={t('Menu')} inert={!menuOpen} onBeforeToggle={event => setMenuOpen(event.newState === 'open')} className="mobile-overflow">
      <nav aria-label={t('Menu')} className="mobile-overflow-list">
        {menuItems.map(({ id, to, label, icon: Icon, end }) => <NavLink key={id} to={to} end={end} aria-current={id === 'profile' && profileSettings ? false : undefined} onClick={(e) => {
          if (!confirmNavigation(() => {
            menuRef.current?.hidePopover();
            navigate(to);
          })) {
            e.preventDefault();
          } else {
            menuRef.current?.hidePopover();
          }
        }} className="mobile-overflow-link relative"><Icon aria-hidden="true" size={18} strokeWidth={1.7} className="shrink-0" /><span className="min-w-0 truncate">{label}</span>{hasUnread && id === 'messenger' && <span className="chat-unread-dot" aria-label={t('chat.unread')} role="img" />}</NavLink>)}
        <Link to={`${profileItem.to}?view=settings`} aria-current={profileSettings ? 'page' : undefined} onClick={(e) => {
          const target = `${profileItem.to}?view=settings`;
          if (!confirmNavigation(() => {
            menuRef.current?.hidePopover();
            navigate(target);
          })) {
            e.preventDefault();
          } else {
            menuRef.current?.hidePopover();
          }
        }} className="mobile-overflow-link"><Settings2 size={18} strokeWidth={1.7} aria-hidden="true" /><span>{t('Settings')}</span></Link>
      </nav>
  </div>}
  </>;
}
