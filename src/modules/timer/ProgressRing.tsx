export const RING_SIZE = 360;
const radius = 158;
const circumference = 2 * Math.PI * radius;
export default function ProgressRing({ progress, isRunning }: { progress: number; isRunning: boolean }) {
  const offset = circumference * (1 - Math.max(0, Math.min(1, progress)));
  return <svg viewBox="0 0 360 360" className="h-full w-full" aria-hidden="true" data-running={isRunning}>
    <circle cx="180" cy="180" r={radius} fill="none" stroke="var(--ui-border)" strokeWidth="2" />
    <circle cx="180" cy="180" r={radius} fill="none" stroke="var(--accent-text)" strokeWidth="3" strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={offset} transform="rotate(-90 180 180)" className="transition-[stroke-dashoffset] duration-1000 ease-linear motion-reduce:transition-none" />
  </svg>;
}
