import type { StickerId } from './protocol';

export default function Sticker({ id, small = false }: { id: StickerId; small?: boolean }) {
  const size = small ? 72 : 132;
  return <svg viewBox="0 0 160 160" width={size} height={size} fill="none" aria-hidden="true" className="shrink-0">
    {id === 'anor-wave' && <>
      <path d="M64 39 58 17l22 13 22-13-7 22" fill="#fb7185" stroke="#fecdd3" strokeWidth="3" strokeLinejoin="round" />
      <path d="M80 35c-28 0-48 23-48 51 0 30 21 53 48 53s48-23 48-53c0-28-20-51-48-51Z" fill="#be123c" stroke="#fda4af" strokeWidth="3" />
      <path d="M32 79 17 66m111 12 15-18m-6 7 5 11" stroke="#fda4af" strokeWidth="6" strokeLinecap="round" />
      <ellipse cx="63" cy="82" rx="4" ry="6" fill="#fff1f2" /><ellipse cx="96" cy="82" rx="4" ry="6" fill="#fff1f2" />
      <path d="M66 105q14 13 28-1" stroke="#fff1f2" strokeWidth="4" strokeLinecap="round" /><path d="m47 124-8 14m73-14 8 14" stroke="#fda4af" strokeWidth="6" strokeLinecap="round" />
    </>}
    {id === 'study-star' && <>
      <path d="m80 17 17 35 39 6-28 28 7 40-35-19-35 19 7-40-28-28 39-6Z" fill="#fbbf24" stroke="#fef3c7" strokeWidth="3" strokeLinejoin="round" />
      <circle cx="67" cy="73" r="4" fill="#78350f" /><circle cx="94" cy="73" r="4" fill="#78350f" /><path d="M69 90q12 11 24-1" stroke="#78350f" strokeWidth="3" strokeLinecap="round" />
      <path d="M45 129q18-9 35 0 18-9 36 0v17q-18-8-36 0-17-8-35 0Z" fill="#a5b4fc" stroke="#e0e7ff" strokeWidth="3" /><path d="M80 129v16" stroke="#6366f1" strokeWidth="2" />
    </>}
    {id === 'coffee-break' && <>
      <path d="M55 43q-10-10 0-20m24 20q-10-10 0-20m24 20q-10-10 0-20" stroke="#d6d3d1" strokeWidth="4" strokeLinecap="round" />
      <path d="M115 65h7a18 18 0 0 1 0 36h-9" stroke="#fdba74" strokeWidth="9" /><path d="M36 58h79v48a30 30 0 0 1-30 30H66a30 30 0 0 1-30-30Z" fill="#fed7aa" stroke="#fff7ed" strokeWidth="3" />
      <ellipse cx="75" cy="59" rx="39" ry="8" fill="#78350f" stroke="#fff7ed" strokeWidth="3" /><path d="M50 143h59" stroke="#a8a29e" strokeWidth="5" strokeLinecap="round" /><path d="m66 90 9 11 13-15" stroke="#c2410c" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    </>}
    {id === 'well-done' && <>
      <path d="m80 15 14 12 18-1 5 17 15 9-5 18 5 18-15 9-5 17-18-1-14 12-14-12-18 1-5-17-15-9 5-18-5-18 15-9 5-17 18 1Z" fill="#6ee7b7" stroke="#d1fae5" strokeWidth="3" strokeLinejoin="round" />
      <path d="m56 68 17 17 31-34" stroke="#065f46" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" /><path d="m55 113-9 30 28-14m32-16 9 30-28-14" fill="#34d399" stroke="#d1fae5" strokeWidth="3" strokeLinejoin="round" />
    </>}
  </svg>;
}
