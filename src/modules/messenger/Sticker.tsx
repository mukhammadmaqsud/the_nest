import { t } from '@/i18n';
import type { FocusStickerData, StickerId } from './protocol';

function Anor({ mood }: { mood: 'wave' | 'focus' | 'loading' | 'panic' }) {
  return <g strokeLinejoin="round" strokeLinecap="round">
    <path d="m77 52-8-29 21 11 13-22 13 22 21-11-8 29" fill="#eab64b" stroke="#fff0bc" strokeWidth="4" /><path d="m81 41 8 4m15-16v12m16 4 8-4" stroke="#fff3c7" strokeWidth="3" /><circle cx="103" cy="49" r="4" fill="#fff3c7" />
    <path d="m98 51 49 16q12 4 12 17v47q0 12-11 16l-43 15q-7 3-14-1l-40-19q-10-4-10-16V81q0-11 11-15l34-14q6-3 12-1Z" fill="#c82043" stroke="#fff1f2" strokeWidth="4" />
    <path d="m93 53 50 17-35 16-62-11 42-20Z" fill="#fb7185" /><path d="m109 86 45-14v60q0 8-8 11l-37 13Z" fill="#9f1239" /><path d="M48 79v47q0 10 7 13l45 20V89Z" fill="#e33c59" /><path d="m49 74 57 13 46-16m-46 16v69" stroke="#ffb4c2" strokeWidth="2" opacity=".45" />
    {mood === 'wave' && <><ellipse cx="71" cy="105" rx="4" ry="6" fill="#381424" /><ellipse cx="93" cy="110" rx="4" ry="6" fill="#381424" /><path d="m73 126q9 8 17 2" stroke="#381424" strokeWidth="4" /><path d="m43 117-15 8m131-18 14-20m-1 7 10-2m-10 0-1-9" stroke="#fff1f2" strokeWidth="6" /></>}
    {mood === 'focus' && <><path d="M63 84h33v20H66Zm42 0h33l-3 20h-30Z" fill="#231a35" stroke="#fff1f2" strokeWidth="4" /><path d="M96 90h9m-29-2 10 11m31-11 8 9" stroke="#a5b4fc" strokeWidth="3" /><path d="M87 125h27" stroke="#34111e" strokeWidth="5" /></>}
    {mood === 'loading' && <><circle cx="79" cy="99" r="10" fill="#fff1f2" /><circle cx="124" cy="99" r="10" fill="#fff1f2" /><circle cx="76" cy="101" r="4" fill="#34111e" /><circle cx="127" cy="96" r="4" fill="#34111e" /><path d="m90 127 9-5 11 5" stroke="#34111e" strokeWidth="4" /></>}
    {mood === 'panic' && <><path d="m69 96 16-6m30 0 16 7" stroke="#34111e" strokeWidth="5" /><ellipse cx="80" cy="105" rx="4" ry="7" fill="#34111e" /><ellipse cx="123" cy="105" rx="4" ry="7" fill="#34111e" /><ellipse cx="101" cy="128" rx="11" ry="8" fill="#34111e" /><path d="m151 57 10 20q-17 2-10-20" fill="#93c5fd" stroke="#eff6ff" strokeWidth="3" /></>}
  </g>;
}

export default function Sticker({ id, small = false, data }: { id: StickerId; small?: boolean; data?: FocusStickerData | Record<string, never> }) {
  const minutes = Math.floor((typeof data?.focusSeconds === 'number' ? data.focusSeconds : 0) / 60);
  return <svg viewBox="0 0 200 180" width={small ? 82 : 172} height={small ? 74 : 155} fill="none" aria-hidden="true" className={`chat-sticker-art ${small ? 'is-preview' : ''} ${id === 'focus-score' ? 'is-focus' : ''}`} fontFamily="Inter, system-ui, sans-serif">
    {['anor-wave', 'lock-in', 'brain-loading', 'deadline', 'busy', 'gone', 'later'].includes(id) && <>
      <g className="chat-sticker-character" transform="translate(0 -5)"><Anor mood={id === 'lock-in' || id === 'busy' ? 'focus' : id === 'brain-loading' ? 'loading' : id === 'deadline' ? 'panic' : 'wave'} /></g>
      {['busy', 'gone', 'later'].includes(id) && <><rect x="30" y="143" width="140" height="29" rx="9" fill="#231d2b" stroke="#f1d499" strokeWidth="2" /><text x="100" y="163" fill="#f1d499" fontSize="17" fontWeight="700" textAnchor="middle">{t(`chat.sticker.${id}` as 'chat.sticker.busy' | 'chat.sticker.gone' | 'chat.sticker.later')}</text></>}
      {id === 'busy' && <><path d="M38 119h96l7 21H31Z" fill="#303039" stroke="#d4d4d8" strokeWidth="3" /><path d="M63 130h47" stroke="#71717a" strokeWidth="3" /></>}
      {id === 'gone' && <><path d="m25 86 10-4m-16 19 15-2m-9 20 10-3" stroke="#c4b5fd" strokeWidth="4" strokeLinecap="round" /></>}
      {id === 'later' && <><circle cx="158" cy="115" r="22" fill="#292532" stroke="#f1d499" strokeWidth="3" /><path d="M158 101v14l9 6" stroke="#f1d499" strokeWidth="3" strokeLinecap="round" /></>}
      {id === 'lock-in' && <><path d="m22 44 8-14m135 18 13-10" stroke="#a5b4fc" strokeWidth="5" strokeLinecap="round" /><rect x="42" y="143" width="119" height="29" rx="10" fill="#c4b5fd" stroke="#fff" strokeWidth="3" /><text x="101" y="164" fill="#281a46" fontSize="20" fontWeight="900" textAnchor="middle" letterSpacing="1">LOCK IN</text></>}
      {id === 'brain-loading' && <><rect x="33" y="143" width="136" height="28" rx="10" fill="#fde68a" stroke="#fffbeb" strokeWidth="3" /><text x="101" y="163" fill="#713f12" fontSize="14" fontWeight="900" textAnchor="middle">BRAIN LOADING</text><g fill="#fde68a"><circle cx="26" cy="49" r="5" /><circle cx="39" cy="32" r="4" /><circle cx="55" cy="21" r="3" /></g></>}
      {id === 'deadline' && <><path d="m20 83 12-5m-16 23 13-1m-8 23 13 4" stroke="#fb923c" strokeWidth="5" strokeLinecap="round" /><rect x="45" y="143" width="114" height="29" rx="9" fill="#fdba74" stroke="#fff7ed" strokeWidth="3" /><text x="102" y="164" fill="#7c2d12" fontSize="18" fontWeight="900" textAnchor="middle">DEADLINE?!</text></>}
      {id === 'anor-wave' && <><path d="m165 32 4 10 10 4-10 4-4 10-4-10-10-4 10-4Z" fill="#fde68a" /><text x="99" y="171" fill="#fff1f2" stroke="#701a35" strokeWidth="5" paintOrder="stroke" fontSize="22" fontWeight="900" textAnchor="middle">{t('chat.sticker.hello')}</text></>}
    </>}
    {id === 'stone' && <g strokeLinejoin="round" strokeLinecap="round"><path d="m61 26 63-7 23 24 6 103-29 17-64-11-13-26 3-77Z" fill="#77777e" stroke="#e4e4e7" strokeWidth="4" /><path d="m124 20 23 24 6 103-29 17Z" fill="#515159" /><path d="m55 54 67-9 10 19-73 9Z" fill="#a1a1aa" /><path d="m66 83 18-4m22-3 18-3" stroke="#292930" strokeWidth="6" /><path d="m96 80-9 38 25-1" fill="#a1a1aa" stroke="#494950" strokeWidth="4" /><path d="m74 139 40-2" stroke="#292930" strokeWidth="6" /><path d="m62 32 52-6m-57 12 34-4" stroke="#d4d4d8" strokeWidth="3" opacity=".35" /></g>}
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
