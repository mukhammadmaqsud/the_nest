import React from 'react';
import {
  LayoutDashboard,
  NotebookPen,
  Timer,
  BookOpen,
  Bot,
  ChevronLeft,
  ChevronRight,
  Feather,
} from 'lucide-react';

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

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard',  label: 'Dashboard',  icon: LayoutDashboard },
  { id: 'nestpad',    label: 'NestPad',    icon: NotebookPen },
  { id: 'timer',      label: 'Timer',      icon: Timer },
  { id: 'courses',    label: 'Courses',    icon: BookOpen },
  { id: 'ai-mentor',  label: 'AI Mentor',  icon: Bot, badge: 1 },
];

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
            'rounded-full text-[10px] font-bold bg-accent text-white/90',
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
  return (
    <aside
      className={[
        'relative flex flex-col h-full',
        'bg-zinc-950 border-r border-white/[0.06]',
        'transition-all duration-300 ease-in-out',
        collapsed ? 'sidebar-collapsed' : 'sidebar-expanded',
      ].join(' ')}
    >
      {/* ── Logo / Wordmark ── */}
      <div className={[
        'flex items-center gap-3 px-4 pt-5 pb-4 border-b border-white/[0.06]',
        collapsed ? 'justify-center px-0' : '',
      ].join(' ')}>
        <div className="flex-shrink-0 w-8 h-8 rounded-lg bg-accent flex items-center justify-center glow-accent-sm">
          <Feather size={16} className="text-white" strokeWidth={2.5} />
        </div>
        {!collapsed && (
          <div className="overflow-hidden">
            <p className="text-sm font-bold tracking-widest text-zinc-100 leading-none">
              THE NEST
            </p>
            <p className="text-[10px] text-zinc-500 tracking-wider mt-0.5">
              Focus · Learn · Grow
            </p>
          </div>
        )}
      </div>

      {/* ── Navigation ── */}
      <nav className="flex-1 overflow-y-auto scrollbar-thin px-2 py-4 space-y-1">
        {!collapsed && (
          <p className="px-3 mb-2 text-[10px] font-semibold tracking-widest text-zinc-600 uppercase">
            Workspace
          </p>
        )}
        {NAV_ITEMS.map((item) => (
          <NavButton
            key={item.id}
            item={item}
            isActive={activeModule === item.id}
            collapsed={collapsed}
            onClick={() => onNavigate(item.id)}
          />
        ))}
      </nav>

      {/* ── Collapse Toggle ── */}
      <div className="px-2 pb-5 pt-2 border-t border-white/[0.06]">
        <button
          onClick={onToggle}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className={[
            'w-full flex items-center gap-3 rounded-xl px-3 py-2.5',
            'text-zinc-500 hover:text-zinc-300 hover:bg-white/5',
            'transition-all duration-200 group',
            collapsed ? 'justify-center' : '',
          ].join(' ')}
        >
          {collapsed
            ? <ChevronRight size={18} className="group-hover:translate-x-0.5 transition-transform" />
            : (
              <>
                <ChevronLeft size={18} className="group-hover:-translate-x-0.5 transition-transform" />
                <span className="text-xs font-medium">Collapse</span>
              </>
            )
          }
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
