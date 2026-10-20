import { t } from '@/i18n';
import type { FocusStickerData, StickerId } from './protocol';

function Anor({ mood }: { mood: 'wave' | 'focus' | 'loading' | 'panic' }) {
  return <g strokeLinejoin="round" strokeLinecap="round">
    <path d="m76 51-8-26 22 13 15-23 9 25 25-12-9 28" fill="#fb7185" stroke="#fff1f2" strokeWidth="5" />
    <path d="M99 45c-38-2-61 24-59 56 2 35 26 56 61 55 36-1 59-22 59-55 0-32-24-56-61-56Z" fill="#f43f5e" stroke="#fff1f2" strokeWidth="5" />
    <path d="M51 86c4-17 15-26 28-28" stroke="#fda4af" strokeWidth="6" /><ellipse cx="66" cy="119" rx="9" ry="5" fill="#be123c" opacity=".6" /><ellipse cx="135" cy="119" rx="9" ry="5" fill="#be123c" opacity=".6" />
    {mood === 'wave' && <><ellipse cx="80" cy="95" rx="5" ry="8" fill="#34111e" /><path d="m116 95 8-3 7 5m-48 21q17 18 34-1" stroke="#34111e" strokeWidth="5" /><path d="m43 110-20-24m3 7-8-1m141 13 21-28m-1 8 6-2" stroke="#fff1f2" strokeWidth="7" /></>}
    {mood === 'focus' && <><path d="M63 84h33v20H66Zm42 0h33l-3 20h-30Z" fill="#231a35" stroke="#fff1f2" strokeWidth="4" /><path d="M96 90h9m-29-2 10 11m31-11 8 9" stroke="#a5b4fc" strokeWidth="3" /><path d="M87 125h27" stroke="#34111e" strokeWidth="5" /></>}
    {mood === 'loading' && <><circle cx="79" cy="99" r="10" fill="#fff1f2" /><circle cx="124" cy="99" r="10" fill="#fff1f2" /><circle cx="76" cy="101" r="4" fill="#34111e" /><circle cx="127" cy="96" r="4" fill="#34111e" /><path d="m90 127 9-5 11 5" stroke="#34111e" strokeWidth="4" /></>}
    {mood === 'panic' && <><path d="m69 96 16-6m30 0 16 7" stroke="#34111e" strokeWidth="5" /><ellipse cx="80" cy="105" rx="4" ry="7" fill="#34111e" /><ellipse cx="123" cy="105" rx="4" ry="7" fill="#34111e" /><ellipse cx="101" cy="128" rx="11" ry="8" fill="#34111e" /><path d="m151 57 10 20q-17 2-10-20" fill="#93c5fd" stroke="#eff6ff" strokeWidth="3" /></>}
  </g>;
}

export default function Sticker({ id, small = false, data }: { id: StickerId; small?: boolean; data?: FocusStickerData | Record<string, never> }) {
  const minutes = Math.floor((typeof data?.focusSeconds === 'number' ? data.focusSeconds : 0) / 60);
  return <svg viewBox="0 0 200 180" width={small ? 82 : 172} height={small ? 74 : 155} fill="none" aria-hidden="true" className={`chat-sticker-art ${small ? 'is-preview' : ''} ${id === 'focus-score' ? 'is-focus' : ''}`} fontFamily="Inter, system-ui, sans-serif">
    {['anor-wave', 'lock-in', 'brain-loading', 'deadline'].includes(id) && <>
      <g className="chat-sticker-character" transform="translate(0 -5)"><Anor mood={id === 'lock-in' ? 'focus' : id === 'brain-loading' ? 'loading' : id === 'deadline' ? 'panic' : 'wave'} /></g>
      {id === 'lock-in' && <><path d="m22 44 8-14m135 18 13-10" stroke="#a5b4fc" strokeWidth="5" strokeLinecap="round" /><rect x="42" y="143" width="119" height="29" rx="10" fill="#c4b5fd" stroke="#fff" strokeWidth="3" /><text x="101" y="164" fill="#281a46" fontSize="20" fontWeight="900" textAnchor="middle" letterSpacing="1">LOCK IN</text></>}
      {id === 'brain-loading' && <><rect x="33" y="143" width="136" height="28" rx="10" fill="#fde68a" stroke="#fffbeb" strokeWidth="3" /><text x="101" y="163" fill="#713f12" fontSize="14" fontWeight="900" textAnchor="middle">BRAIN LOADING</text><g fill="#fde68a"><circle cx="26" cy="49" r="5" /><circle cx="39" cy="32" r="4" /><circle cx="55" cy="21" r="3" /></g></>}
      {id === 'deadline' && <><path d="m20 83 12-5m-16 23 13-1m-8 23 13 4" stroke="#fb923c" strokeWidth="5" strokeLinecap="round" /><rect x="45" y="143" width="114" height="29" rx="9" fill="#fdba74" stroke="#fff7ed" strokeWidth="3" /><text x="102" y="164" fill="#7c2d12" fontSize="18" fontWeight="900" textAnchor="middle">DEADLINE?!</text></>}
      {id === 'anor-wave' && <><path d="m165 32 4 10 10 4-10 4-4 10-4-10-10-4 10-4Z" fill="#fde68a" /><text x="99" y="171" fill="#fff1f2" stroke="#701a35" strokeWidth="5" paintOrder="stroke" fontSize="22" fontWeight="900" textAnchor="middle">{t('chat.sticker.hello')}</text></>}
    </>}
    {(id === 'study-star' || id === 'big-win') && <>
      <path d="m100 15 24 43 48 8-34 35 5 49-43-20-43 20 5-49-34-35 48-8Z" fill={id === 'big-win' ? '#c4b5fd' : '#fde047'} stroke="#fff" strokeWidth="5" strokeLinejoin="round" />
      {id === 'big-win' ? <><text x="100" y="113" fill="#4c1d95" fontSize="65" fontWeight="950" textAnchor="middle">W</text><path d="m18 29 9 10m146 2 10-13m-13 125 11 7" stroke="#f9a8d4" strokeWidth="5" strokeLinecap="round" /></> : <><circle cx="83" cy="82" r="5" fill="#713f12" /><circle cx="117" cy="82" r="5" fill="#713f12" /><path d="M87 104q13 14 27-1" stroke="#713f12" strokeWidth="4" strokeLinecap="round" /><path d="m49 141 51 8 51-8v25l-51 8-51-8Z" fill="#93c5fd" stroke="#fff" strokeWidth="4" /><path d="M100 149v25" stroke="#2563eb" strokeWidth="3" /></>}
    </>}
    {id === 'coffee-break' && <>
      <path d="M67 48q-10-13 0-27m31 27q-10-13 0-27m29 27q-10-13 0-27" stroke="#d6d3d1" strokeWidth="5" strokeLinecap="round" />
      <path d="M139 71h11a23 23 0 0 1 0 46h-13" stroke="#fff7ed" strokeWidth="14" /><path d="M139 71h11a23 23 0 0 1 0 46h-13" stroke="#fdba74" strokeWidth="7" />
      <path d="M44 65h99v53a34 34 0 0 1-34 34H78a34 34 0 0 1-34-34Z" fill="#fdba74" stroke="#fff7ed" strokeWidth="5" /><ellipse cx="93" cy="66" rx="49" ry="10" fill="#78350f" stroke="#fff7ed" strokeWidth="4" /><path d="m66 103 14 4m28 0 14-4m-38 23q10 10 22-1" stroke="#78350f" strokeWidth="4" strokeLinecap="round" /><path d="M48 165h98" stroke="#fff7ed" strokeWidth="5" strokeLinecap="round" />
    </>}
    {id === 'well-done' && <><path d="m100 20 17 12 20-1 8 19 17 10-4 21 4 21-17 10-8 19-20-1-17 12-17-12-20 1-8-19-17-10 4-21-4-21 17-10 8-19 20 1Z" fill="#6ee7b7" stroke="#ecfdf5" strokeWidth="5" /><path d="m72 81 20 20 39-43" stroke="#065f46" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" /><path d="m70 133-7 34 31-17m36-17 7 34-31-17" fill="#34d399" stroke="#ecfdf5" strokeWidth="4" strokeLinejoin="round" /></>}
    {id === 'focus-score' && <>
      <rect x="7" y="12" width="186" height="156" rx="23" fill="#1b1930" stroke="#c4b5fd" strokeWidth="3" /><circle cx="166" cy="38" r="11" fill="#c4b5fd" /><path d="M166 31v7l4 3" stroke="#33205e" strokeWidth="2.5" strokeLinecap="round" />
      <text x="23" y="41" fill="#c4b5fd" fontSize="11" fontWeight="700" letterSpacing="1.5">{t('chat.focusToday')}</text><text x="22" y="92" fill="#fff" fontSize="38" fontWeight="850" letterSpacing="-2">{minutes >= 60 ? `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}` : minutes}</text><text x="24" y="115" fill="#b6b1ce" fontSize="11">{t(minutes >= 60 ? 'chat.focusHoursMinutes' : 'chat.focusMinutes')}</text>
      <g fill="#a78bfa">{[14, 25, 19, 34, 27, 42].map((height, i) => <rect key={i} x={119 + i * 9} y={120 - height} width="5" height={height} rx="2.5" opacity={0.35 + i * .12} />)}</g><path d="M23 133h154" stroke="#4c4169" /><text x="24" y="152" fill="#d8d2ed" fontSize="10">{t('chat.focusSessions', { count: data?.sessions ?? 0 })}</text><text x="176" y="152" textAnchor="end" fill="#c4b5fd" fontSize="9" fontWeight="700">ANORDESK</text>
    </>}
  </svg>;
}
