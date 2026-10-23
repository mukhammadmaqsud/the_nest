import { t } from '@/i18n';
import { ArrowUpRight, Pause, Play } from 'lucide-react';
import { useTimerStore } from '@/store/useTimerStore';
import { formatTime } from './formatTime';

export default function MiniTimer({ onOpen }: { onOpen: () => void }) {
  const { isRunning, timeLeft, mode, task, start, pause } = useTimerStore();
  if (!isRunning) return null;
  return <aside aria-label={t("Active timer")} className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:bottom-6 right-4 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-2 sm:gap-4 rounded-2xl border border-accent bg-[#141416]/95 py-1.5 sm:py-3 pl-3 sm:pl-5 pr-1.5 sm:pr-3 shadow-[0_12px_50px_#0009] backdrop-blur-xl motion-safe:animate-in sm:right-8">
    <span className={`h-2 w-2 shrink-0 rounded-full bg-accent ${isRunning ? 'motion-safe:animate-pulse' : 'opacity-40'}`} />
    <button onClick={onOpen} className="flex min-h-11 min-w-0 items-center gap-2 sm:gap-4 md:min-h-0 rounded-lg text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-soft" aria-label={t("Open full timer")}>
      <span className="min-w-0"><span className="block text-[9px] uppercase tracking-[0.2em] text-zinc-500">{isRunning ? t("In progress") : t("Paused")}</span><span className="block max-w-[96px] sm:max-w-[130px] truncate text-xs text-zinc-300">{mode === 'pomodoro' ? task : t("Take a breath")}</span></span>
      <span className="font-mono text-lg sm:text-xl tabular-nums">{formatTime(timeLeft)}</span><ArrowUpRight size={14} className="text-zinc-500" />
    </button>
    <button onClick={isRunning ? pause : start} aria-label={isRunning ? t("Pause timer") : t("Resume timer")} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-soft">{isRunning ? <Pause size={15} /> : <Play size={15} />}</button>
  </aside>;
}

