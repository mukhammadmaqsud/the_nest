import { useMemo, useState } from 'react';
import { ArrowUpRight, ChevronDown, History, Search } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import { formatDate, formatNumber, locale, t } from '@/i18n';
import { useBackLayer } from '@/lib/useBackLayer';
import { localDay, selectTodayFocus, useTimerStore, type FocusSession } from '@/store/useTimerStore';
import './history.css';

type Range = 'all' | 'today' | 'week';
const PAGE_SIZE = 20;

function SessionRow({ session, grouped = false }: { session: FocusSession; grouped?: boolean }) {
  return <li className="timer-history-row">
    <div><p title={session.task}>{session.task}</p><time dateTime={new Date(session.completedAt).toISOString()}>{formatDate(session.completedAt, grouped ? { timeStyle: 'short' } : { dateStyle: 'medium', timeStyle: 'short' })}</time></div>
    <span>{t('minutes', { count: Math.round(session.focusSeconds / 60) })}</span>
  </li>;
}

function HistoryPanel({ sessions, today, onClose }: { sessions: FocusSession[]; today: string; onClose: () => void }) {
  const [range, setRange] = useState<Range>('all');
  const [query, setQuery] = useState('');
  const [visible, setVisible] = useState(PAGE_SIZE);
  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase(locale);
    const start = new Date(`${today}T00:00:00`), end = new Date(start);
    end.setDate(end.getDate() + 1);
    if (range === 'week') start.setDate(start.getDate() - 6);
    return sessions.filter(session => (range === 'all' || session.completedAt >= start.getTime() && session.completedAt < end.getTime()) && (!term || session.task.toLocaleLowerCase(locale).includes(term)));
  }, [sessions, today, query, range]);
  const groups = useMemo(() => {
    const days = new Map<string, FocusSession[]>();
    for (const session of filtered.slice(0, visible)) {
      const day = localDay(session.completedAt);
      const group = days.get(day);
      if (group) group.push(session); else days.set(day, [session]);
    }
    return [...days];
  }, [filtered, visible]);
  const yesterday = new Date(`${today}T12:00:00`);
  yesterday.setDate(yesterday.getDate() - 1);
  const minutes = Math.round(filtered.reduce((sum, session) => sum + session.focusSeconds, 0) / 60);
  const duration = [minutes >= 60 ? `${formatNumber(Math.floor(minutes / 60))} ${t('hoursShort')}` : '', minutes % 60 || minutes < 60 ? `${formatNumber(minutes % 60)} ${t('minutesShort')}` : ''].filter(Boolean).join(' ');
  return <Modal panel title={t('Study history')} onClose={onClose} className="timer-history-dialog">
    <div className="timer-history-tools">
      <fieldset className="timer-history-ranges"><legend className="sr-only">{t('timerHistory.period')}</legend>{(['all', 'today', 'week'] as const).map(value => <button key={value} type="button" aria-pressed={range === value} onClick={() => { setRange(value); setVisible(PAGE_SIZE); }}>{t(`timerHistory.${value}`)}</button>)}</fieldset>
      <label className="timer-history-search"><span className="sr-only">{t('timerHistory.search')}</span><Search size={17} aria-hidden="true" /><input type="search" value={query} placeholder={t('timerHistory.search')} onChange={event => { setQuery(event.target.value); setVisible(PAGE_SIZE); }} /></label>
      <p className="timer-history-summary" role="status">{t('timerHistory.summary', { count: filtered.length, duration })}</p>
    </div>
    <div className="timer-history-scroll" tabIndex={0} role="region" aria-label={t('timerHistory.sessions')}>
      {groups.map(([day, rows]) => <section key={day} className="timer-history-day" aria-labelledby={`focus-day-${day}`}><h3 id={`focus-day-${day}`}>{day === today ? t('timerHistory.today') : day === localDay(yesterday.getTime()) ? t('timerHistory.yesterday') : formatDate(rows[0].completedAt, { day: 'numeric', month: 'long', year: 'numeric' })}</h3><ul>{rows.map(session => <SessionRow key={session.id} session={session} grouped />)}</ul></section>)}
      {!filtered.length && <div className="timer-history-empty"><History size={25} aria-hidden="true" /><p>{t(query.trim() ? 'timerHistory.noResults' : 'timerHistory.noSessionsInPeriod')}</p></div>}
      {filtered.length > 0 && <footer className="timer-history-pagination"><p>{t('timerHistory.showing', { shown: Math.min(visible, filtered.length), total: filtered.length })}</p>{visible < filtered.length && <button type="button" className="app-button app-button-secondary" onClick={() => setVisible(value => value + PAGE_SIZE)}>{t('timerHistory.more')}<ChevronDown size={16} /></button>}</footer>}
    </div>
  </Modal>;
}

export default function StudyHistory() {
  const history = useTimerStore(state => state.history);
  const today = useTimerStore(state => state.today);
  const isRunning = useTimerStore(state => state.isRunning);
  const totals = useTimerStore(selectTodayFocus);
  const [recentOpen, setRecentOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const showRecent = recentOpen && !isRunning;
  const sessions = useMemo(() => [...history].sort((a, b) => b.completedAt - a.completedAt || b.id.localeCompare(a.id)), [history]);
  useBackLayer(showRecent, () => setRecentOpen(false), 20);
  return <section className="timer-history-preview w-full max-w-md border-t border-white/[0.06] pt-4">
    <button onClick={() => setRecentOpen(value => !value)} disabled={isRunning} aria-expanded={showRecent} aria-controls="focus-history" className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg py-2 text-sm text-zinc-400 transition-colors hover:text-accent-soft disabled:opacity-30"><span>{t('Study history')}</span><span className="flex items-center gap-2 text-zinc-500">{t('sessionsToday', { count: totals.completedSessions })}<ChevronDown size={15} className={showRecent ? 'rotate-180 transition-transform' : 'transition-transform'} /></span></button>
    <div id="focus-history" inert={!showRecent} className={`grid transition-[grid-template-rows,opacity] duration-200 motion-reduce:transition-none ${showRecent ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}><div className="min-h-0 overflow-hidden">
      {!sessions.length ? <p className="py-5 text-sm text-zinc-500">{t('No sessions yet')}</p> : <>
        <p className="timer-history-recent-label">{t('timerHistory.recent', { count: Math.min(3, sessions.length) })}</p>
        <ul className="timer-history-recent-list">{sessions.slice(0, 3).map(session => <SessionRow key={session.id} session={session} />)}</ul>
        <button type="button" className="timer-history-view-all" aria-haspopup="dialog" onClick={() => setPanelOpen(true)}>{t('timerHistory.viewAll', { count: sessions.length })}<ArrowUpRight size={16} /></button>
      </>}
    </div></div>
    {panelOpen && <HistoryPanel sessions={sessions} today={today} onClose={() => setPanelOpen(false)} />}
  </section>;
}
