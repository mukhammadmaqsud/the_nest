import { t } from '@/i18n';
import React from 'react';
import {
  LayoutDashboard,
  NotebookPen,
  Timer,
  BookOpen,
  Bot,
  BookOpenCheck,
  ChevronLeft,
  ChevronRight,
  Feather,
  LogOut,
  Users,
} from 'lucide-react';
import { useAuthStore, type UserRole } from '@/store/useAuthStore';
import { useNavigate } from 'react-router-dom';
import { flushWorkspace } from '@/lib/workspaceFlush';

// ─── Types ──────────────────────────────────────────────────────────────────

export type NavItem = {
  id: string;
  label: string;
  icon: React.ElementType;
  badge?: number;
};

interface SidebarProps {
  activeModule: string;
  onNavigate: (id: string) => void;
  collapsed: boolean;
  onToggle: () => void;
}

// ─── Nav Config ─────────────────────────────────────────────────────────────

const STUDENT_NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: t("Dashboard"), icon: LayoutDashboard },
  { id: 'nestpad',    label: 'NestPad',    icon: NotebookPen },
  { id: 'timer',      label: t("Timer"),      icon: Timer },
  { id: 'courses', label: t("Courses"), icon: BookOpen },
  { id: 'ai-mentor', label: t("AI Mentor"), icon: Bot, badge: 1 },
];

const TEACHER_NAV_ITEMS: NavItem[] = [
  { id: 'teacher-dashboard', label: t("Dashboard"), icon: LayoutDashboard },
  { id: 'students', label: t("Manage Students"), icon: Users },
  { id: 'course-creator', label: t("Course Creator"), icon: BookOpenCheck },
];

const navItemsForRole = (role?: UserRole) => role === 'TEACHER' ? TEACHER_NAV_ITEMS : STUDENT_NAV_ITEMS;

// ─── Sub-components ─────────────────────────────────────────────────────────

interface NavButtonProps {
  item: NavItem;
  isActive: boolean;
  collapsed: boolean;
  onClick: () => void;
}

const NavButton: React.FC<NavButtonProps> = ({ item, isActive, collapsed, onClick }) => {
  const Icon = item.icon;

  return (
    <button
      onClick={onClick}
      title={collapsed ? item.label : undefined}
      className={[
        'relative group w-full flex items-center gap-3 rounded-xl px-3 py-2.5',
        'transition-all duration-200 ease-out text-left outline-none',
        'focus-visible:ring-2 ring-accent',
        isActive
          ? 'bg-accent-muted border border-accent glow-accent-sm text-accent-soft'
          : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/5 border border-transparent',
      ].join(' ')}
    >
      {/* Active left bar */}
      {isActive && (
        <span
          className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 rounded-full bg-accent"
          aria-hidden
        />
      )}

      {/* Icon */}
      <span className={[
        'flex-shrink-0 w-5 h-5 transition-transform duration-200',
        isActive ? 'text-accent' : 'group-hover:scale-110',
      ].join(' ')}>
        <Icon size={20} strokeWidth={isActive ? 2.2 : 1.8} />
      </span>

      {/* Label */}
      {!collapsed && (
        <span className={[
          'text-sm font-medium tracking-wide truncate transition-opacity duration-200',
          isActive ? 'opacity-100' : 'opacity-80 group-hover:opacity-100',
        ].join(' ')}>
          {item.label}
        </span>
      )}

      {/* Badge */}
      {item.badge !== undefined && (
        <span
          className={[
            'ml-auto flex-shrink-0 min-w-[18px] h-[18px] flex items-center justify-center',
            "rounded-full text-[10px] font-bold bg-accent text-accent-foreground",
            collapsed ? 'absolute top-1 right-1 w-3 h-3 min-w-0 text-[8px]' : '',
          ].join(' ')}
        >
          {item.badge}
        </span>
      )}
    </button>
  );
};

// ─── Sidebar ─────────────────────────────────────────────────────────────────

const Sidebar: React.FC<SidebarProps> = ({
  activeModule,
  onNavigate,
  collapsed,
  onToggle,
}) => {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const navigate = useNavigate();
  const navItems = navItemsForRole(user?.role);
  const handleLogout = async () => {
    try { await flushWorkspace(); await logout(); navigate('/auth', { replace: true }); }
    catch (error) { window.alert(error instanceof Error ? error.message : t("Could not sign out. Please retry.")); }
  };

  return (
    <aside
      className={[
        'relative hidden md:flex shrink-0 flex-col h-full',
        'bg-zinc-950 border-r border-white/[0.06]',
        'transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
        collapsed ? 'sidebar-collapsed' : 'sidebar-expanded',
      ].join(' ')}
    >
      {/* ── Logo / Wordmark ── */}
      <div className={[
        'flex items-center gap-3 px-4 pt-5 pb-4 border-b border-white/[0.06]',
        collapsed ? 'flex-col px-0' : '',
      ].join(' ')}>
        <div className="flex-shrink-0 w-8 h-8 rounded-lg bg-accent text-accent-foreground flex items-center justify-center glow-accent-sm">
          <Feather size={16} strokeWidth={2.5} />
        </div>
        {!collapsed && (
          <div className="overflow-hidden">
            <p className="text-sm font-bold tracking-widest text-zinc-100 leading-none">
              THE NEST
            </p>
            <p className="text-[10px] text-zinc-500 tracking-wider mt-0.5">
              {t("Focus · Learn · Grow")}
            </p>
          </div>
        )}
        <button onClick={onToggle} title={collapsed ? t("Expand sidebar") : t("Collapse sidebar")} aria-label={collapsed ? t("Expand sidebar") : t("Collapse sidebar")} aria-expanded={!collapsed} className={`${collapsed ? '' : 'ml-auto'} flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-500 transition-all duration-300 hover:bg-accent-muted hover:text-accent-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent`}>
          {collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
        </button>
      </div>

      {/* ── Navigation ── */}
      <nav className="flex-1 overflow-y-auto scrollbar-thin px-2 py-4 space-y-1">
        {!collapsed && (
          <p className="px-3 mb-2 text-[10px] font-semibold tracking-widest text-zinc-600 uppercase">
            {user?.role === 'TEACHER' ? t("Teaching") : t("Workspace")}
          </p>
        )}
        {navItems.map((item) => (
          <NavButton
            key={item.id}
            item={item}
            isActive={activeModule === item.id}
            collapsed={collapsed}
            onClick={() => onNavigate(item.id)}
          />
        ))}
      </nav>

      {/* ── Account ── */}
      <div className="px-2 pb-5 pt-2 border-t border-white/[0.06]">
        {!collapsed && user && (
          <div className="mb-2">
            <button onClick={() => navigate(user.role === 'TEACHER' ? '/teacher/profile' : '/profile')} className="mb-1.5 px-3 text-[9px] font-semibold uppercase tracking-[0.18em] text-zinc-500 transition hover:text-accent-soft">{t("Account")}</button>
            <div className={`flex items-center gap-2 rounded-xl border px-2 py-2.5 transition-all duration-300 ${activeModule.includes('profile') ? 'border-accent bg-accent-muted' : 'border-transparent hover:border-[var(--accent-border)] hover:bg-accent-muted'}`}>
              <button onClick={() => navigate(user.role === 'TEACHER' ? '/teacher/profile' : '/profile')} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-2 ring-accent" aria-label={t("Open your profile")}>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-accent bg-accent-muted text-xs font-semibold uppercase text-accent-soft">
                {user.profile.avatar ? <img src={user.profile.avatar} alt="" className="h-full w-full rounded-full object-cover" /> : user.name.slice(0, 1)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-medium text-zinc-300">{user.name}</span>
                <span className="block text-[9px] uppercase tracking-wider text-zinc-600">{user.role === 'TEACHER' ? t('Teacher') : t('Student')}</span>
              </span>
              </button>
              <button onClick={handleLogout} title={t("Sign out")} aria-label={t("Sign out")} className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-600 transition hover:bg-red-400/10 hover:text-red-400">
                <LogOut size={14} />
              </button>
            </div>
          </div>
        )}
        {collapsed && (
          <div>
          <button onClick={() => navigate(user?.role === 'TEACHER' ? '/teacher/profile' : '/profile')} aria-label={t("Open your profile")} title={t("Account")} className="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-full border border-accent bg-accent-muted text-sm font-medium text-accent-soft">{user?.profile.avatar ? <img src={user.profile.avatar} alt="" className="h-full w-full rounded-full object-cover" /> : user?.name.slice(0, 1)}</button>
          <button onClick={handleLogout} title={t("Sign out")} aria-label={t("Sign out")} className="mb-2 flex w-full items-center justify-center rounded-xl py-2.5 text-zinc-500 transition hover:bg-red-400/10 hover:text-red-400">
            <LogOut size={17} />
          </button>
          </div>
        )}

      </div>
    </aside>
  );
};

export default Sidebar;
