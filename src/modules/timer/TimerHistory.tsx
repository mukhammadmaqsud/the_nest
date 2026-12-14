import { useMemo, useState } from 'react';
import { CalendarDays, Clock3 } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import { formatDate, formatNumber, t } from '@/i18n';
import { localDay, useTimerStore } from '@/store/useTimerStore';
import { focusSeconds, groupSessions, sessionsInRange, type HistoryRange } from './history';

const PAGE_SIZE = 20;
const ranges = [
  { value: 7, label: 'Last 7 days' },
  { value: 30, label: 'Last 30 days' },
  { value: 'all', label: 'All time' },
] as const satisfies readonly { value: HistoryRange; label: 'Last 7 days' | 'Last 30 days' | 'All time' }[];

function duration(seconds: number) {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return t('minutes', { count: formatNumber(minutes) });
  const hours = Math.floor(minutes / 60), rest = minutes % 60;
  return [`${formatNumber(hours)} ${t('hoursShort')}`, rest ? `${formatNumber(rest)} ${t('minutesShort')}` : ''].filter(Boolean).join(' ');
}

function dayLabel(day: string) {
  const today = localDay();
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (day === today) return t('Today');
  if (day === localDay(yesterday.getTime())) return t('Yesterday');
  const [year, month, date] = day.split('-').map(Number);
  return formatDate(new Date(year, month - 1, date).getTime(), { weekday: 'long', month: 'short', day: 'numeric' });
}

export default function TimerHistory({ onClose }: { onClose: () => void }) {
  const history = useTimerStore(state => state.history);
  const [range, setRange] = useState<HistoryRange>(7);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const filtered = useMemo(() => sessionsInRange(history, range), [history, range]);
  const visible = filtered.slice(0, limit);
  const groups = useMemo(() => groupSessions(visible), [visible]);
  const seconds = useMemo(() => focusSeconds(filtered), [filtered]);

  return <Modal title={t('Study history')} onClose={onClose} panel className="timer-history-panel" bodyClassName="!p-0">
    <div className="border-b border-white/[0.07] px-5 py-5 sm:px-6">
      <div className="grid grid-cols-2 gap-3">
        <div className="min-w-0 border-l-2 border-accent pl-3">
          <p className="text-xs text-zinc-400">{t('Focused time')}</p>
          <p className="mt-1 break-words text-lg font-semibold tabular-nums text-zinc-100">{duration(seconds)}</p>
        </div>
        <div className="min-w-0 border-l-2 border-white/10 pl-3">
          <p className="text-xs text-zinc-400">{t('Completed sessions')}</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-zinc-100">{formatNumber(filtered.length)}</p>
        </div>
      </div>
      <div className="mt-5 flex rounded-xl border border-white/[0.07] bg-black/20 p-1" aria-label={t('History period')}>
        {ranges.map(option => <button key={option.value} type="button" aria-pressed={range === option.value} onClick={() => { setRange(option.value); setLimit(PAGE_SIZE); }} className={`min-h-11 flex-1 rounded-lg px-2 text-xs font-medium transition-[background-color,color,box-shadow] motion-reduce:transition-none ${range === option.value ? 'bg-accent-muted text-accent-soft shadow-[inset_0_0_0_1px_var(--accent-border)]' : 'text-zinc-400 hover:text-zinc-300'}`}>{t(option.label)}</button>)}
      </div>
    </div>

    <div className="px-5 py-2 sm:px-6">
      {groups.length === 0 ? <div className="grid min-h-56 place-items-center text-center">
        <div><CalendarDays className="mx-auto text-zinc-700" size={28} strokeWidth={1.5} /><p className="mt-3 text-sm text-zinc-400">{t('No sessions in this period.')}</p></div>
      </div> : groups.map(group => <section key={group.day} className="py-4">
        <h3 className="mb-1 text-xs font-medium text-zinc-400">{dayLabel(group.day)}</h3>
        <ul className="divide-y divide-white/[0.06]">
          {group.sessions.map(session => <li key={session.id} className="flex min-h-16 items-center justify-between gap-4 py-3">
            <div className="min-w-0">
              <p className="break-words text-sm text-zinc-200">{session.task}</p>
              <p className="mt-1 text-xs text-zinc-400">{formatDate(session.completedAt, { timeStyle: 'short' })}</p>
            </div>
            <span className="flex shrink-0 items-center gap-1.5 text-sm tabular-nums text-accent-soft"><Clock3 size={14} />{duration(session.focusSeconds)}</span>
          </li>)}
        </ul>
      </section>)}
      {limit < filtered.length && <button type="button" onClick={() => setLimit(value => value + PAGE_SIZE)} className="mb-6 min-h-11 w-full rounded-xl border border-white/[0.08] px-4 text-sm text-zinc-400 transition-colors hover:border-accent hover:text-accent-soft">{t('Show more sessions')} · {formatNumber(filtered.length - limit)}</button>}
    </div>
  </Modal>;
}
