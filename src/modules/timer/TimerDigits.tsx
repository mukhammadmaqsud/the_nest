import { formatTime } from './formatTime';
export default function TimerDigits({ seconds }: { seconds: number }) {
  const time = formatTime(seconds);
  return <span role="timer" aria-label={time} className="flex justify-center font-mono text-[clamp(3rem,7vw,5.5rem)] font-medium leading-none tracking-[-0.06em] tabular-nums text-zinc-100">
    <span aria-hidden="true" className="flex overflow-hidden py-2">
      {time.split('').map((digit, index) => <span key={index} className={digit === ':' ? 'w-[0.4em] text-zinc-600' : 'w-[0.6em]'}>
        <span key={digit} className="inline-block motion-safe:animate-digit">{digit}</span>
      </span>)}
    </span>
  </span>;
}

