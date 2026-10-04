import { useId } from 'react';
export const RING_SIZE = 360;
const radius = 158;
const circumference = 2 * Math.PI * radius;
export default function ProgressRing({ progress, isRunning }: { progress: number; isRunning: boolean }) {
  const id = useId();
  const offset = circumference * (1 - Math.max(0, Math.min(1, progress)));
  return <svg viewBox="0 0 360 360" className="h-full w-full overflow-visible" aria-hidden="true">
    <defs>
      <filter id={id} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6" /></filter>
      <linearGradient id={`${id}-color`} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="var(--accent-hex)" />
        <stop offset="50%" stopColor="var(--accent-tertiary)" />
        <stop offset="100%" stopColor="var(--accent-secondary)" />
      </linearGradient>
    </defs>
    <circle cx="180" cy="180" r="174" fill="none" stroke="white" strokeOpacity="0.035" />
    <circle cx="180" cy="180" r="145" fill="none" stroke="white" strokeOpacity="0.04" />
    <circle cx="180" cy="180" r={radius} fill="none" stroke="white" strokeOpacity="0.07" strokeWidth="3" />
    {[true, false].map(glow => <circle key={String(glow)} cx="180" cy="180" r={radius}
      fill="none" stroke={`url(#${id}-color)`} strokeWidth={glow ? 9 : 3} strokeLinecap="round"
      strokeDasharray={circumference} strokeDashoffset={offset} transform="rotate(-90 180 180)"
      filter={glow ? `url(#${id})` : undefined}
      className={`transition-[stroke-dashoffset,opacity] duration-1000 ease-linear motion-reduce:transition-none ${glow ? isRunning ? 'opacity-50' : 'opacity-15' : 'opacity-100'}`} />)}
  </svg>;
}
