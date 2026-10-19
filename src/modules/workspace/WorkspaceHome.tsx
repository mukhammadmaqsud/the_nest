import { ArrowUpRight, BookOpen, BookOpenText, Clock3, UsersRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatNumber, t } from '@/i18n';
import { useAuthStore } from '@/store/useAuthStore';
import { useNorPadStore } from '@/store/useNorPadStore';
import { selectTodayFocus, useTimerStore } from '@/store/useTimerStore';
import { workspaceNavigation } from '@/lib/workspaceNavigation';

export default function WorkspaceHome() {
  const name = useAuthStore(state => state.user?.name.trim() || t('Learner'));
  const noteCount = useNorPadStore(state => state.notes.length);
  const focus = useTimerStore(selectTodayFocus);
  const goal = useTimerStore(state => state.dailyGoalMinutes);
  const sessionMinutes = useTimerStore(state => state.settings.pomodoro / 60);
  const minutes = Math.floor(focus.focusSeconds / 60);
  const greeting = new Date().getHours() < 12 ? t('Good morning') : new Date().getHours() < 18 ? t('Good afternoon') : t('Good evening');
  const collections = [
    { id: 'courses', title: t('My Courses'), icon: BookOpen, description: t('workspace.courses.description'), status: t('workspace.courses.status') },
    { id: 'classes', title: t('My Classes'), icon: UsersRound, description: t('workspace.classes.description'), status: t('workspace.future.status') },
    { id: 'books', title: t('My Books'), icon: BookOpenText, description: t('workspace.books.description'), status: t('workspace.future.status') },
  ];
  const toolDescriptions: Record<string, string> = {
    norpad: t('noteCount', { count: formatNumber(noteCount) }),
    timer: t('workspace.timer.description', { minutes: formatNumber(sessionMinutes) }),
    messenger: t('workspace.messenger.description'),
  };
  const tools = workspaceNavigation('STUDENT').filter(item => item.id !== 'dashboard');

  return <div className="h-full overflow-y-auto scrollbar-thin bg-[var(--theme-canvas)]">
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-9 lg:px-10">
      <header className="border-b border-white/[0.07] pb-6 sm:pb-7">
        <p className="break-words text-sm text-zinc-400">{greeting}, {name}</p>
        <h1 className="mt-2 text-[28px] font-semibold tracking-tight text-zinc-100 sm:text-3xl">{t('Workspace')}</h1>
        <p className="mt-2 max-w-xl text-sm leading-6 text-zinc-400">{t('workspace.description')}</p>
      </header>

      <section aria-labelledby="workspace-library" className="mt-7">
        <h2 id="workspace-library" className="mb-3 text-sm font-medium text-zinc-300">{t('Your learning library')}</h2>
        <div className="grid gap-3 lg:grid-cols-3">
          {collections.map(({ id, title, icon: Icon, description, status }) => <article key={id} aria-labelledby={`workspace-${id}`} className="flex min-w-0 flex-col rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5 sm:p-6">
            <div className="flex items-center gap-3 lg:flex-col lg:items-start lg:gap-4">
              <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/[0.06] bg-white/[0.03] text-accent-soft"><Icon size={20} strokeWidth={1.6} /></span>
              <h3 id={`workspace-${id}`} className="text-base font-medium tracking-tight text-zinc-100">{title}</h3>
            </div>
            <p className="mt-3 flex-1 text-sm leading-6 text-zinc-400">{description}</p>
            <p className="mt-4 text-xs text-zinc-500">{status}</p>
          </article>)}
        </div>
      </section>

      <section aria-labelledby="workspace-tools" className="mt-7 sm:mt-8">
        <h2 id="workspace-tools" className="mb-3 text-sm font-medium text-zinc-300">{t('Your tools')}</h2>
        <div className="grid gap-3 lg:grid-cols-3">
          {tools.map(({ id, to, label, icon: Icon }) => <Link key={id} to={to} className="motion-press group flex min-w-0 items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4 transition-colors hover:border-[var(--accent-border)] hover:bg-accent-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-soft sm:p-5">
            <Icon aria-hidden="true" size={20} strokeWidth={1.6} className="shrink-0 text-zinc-400 group-hover:text-accent-soft" />
            <span className="min-w-0 flex-1"><span className="block text-sm font-medium text-zinc-200">{label}</span><span className="mt-1 block text-xs leading-5 text-zinc-400">{toolDescriptions[id]}</span></span>
            <ArrowUpRight aria-hidden="true" size={16} className="shrink-0 text-zinc-500 group-hover:text-accent-soft" />
          </Link>)}
        </div>
      </section>

      <section aria-labelledby="workspace-focus" className="mt-7 rounded-2xl border border-[var(--accent-border)] bg-accent-muted p-5 sm:mt-8">
        <div className="flex items-center justify-between gap-4">
          <h2 id="workspace-focus" className="flex items-center gap-2 text-sm font-medium text-zinc-200"><Clock3 aria-hidden="true" size={16} className="text-accent-soft" />{t("Today's focus")}</h2>
          <span className="shrink-0 text-xs tabular-nums text-zinc-400">{formatNumber(minutes)} / {formatNumber(goal)} {t('minutesShort')}</span>
        </div>
        <progress value={Math.min(minutes, goal)} max={goal} aria-labelledby="workspace-focus" className="mt-4 block h-1 w-full overflow-hidden rounded-full bg-white/[0.06] [&::-webkit-progress-bar]:bg-white/[0.06] [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-[var(--accent-hex)] [&::-moz-progress-bar]:bg-[var(--accent-hex)]" />
        <p className="mt-3 text-xs leading-5 text-zinc-400">{t('workspace.focus.sessions', { count: formatNumber(focus.completedSessions) })}</p>
      </section>
    </div>
  </div>;
}
