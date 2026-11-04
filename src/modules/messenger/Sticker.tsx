import { t } from '@/i18n';
import mascotAtlas from '@/assets/messenger/anordesk-mascot.webp';
import everydayAtlas from '@/assets/messenger/anordesk-everyday.webp';
import conversationAtlas from '@/assets/messenger/anordesk-replies.webp';
import { conversationSticker, conversationStickerCells, everydaySticker, everydayStickerCells, type ConversationStickerId, type EverydayStickerId, type FocusStickerData, type StickerId } from './protocol';

// Pixel bounds in the 1024 × 1536 atlas keep neighbouring poses out of a sticker.
// Existing message IDs retain their meaning, including the retired choices.
const poses: Record<Exclude<StickerId, EverydayStickerId | ConversationStickerId>, [number, number, number, number]> = {
  'anor-wave': [20, 15, 320, 364],
  busy: [354, 49, 326, 328],
  'coffee-break': [699, 41, 323, 342],
  gone: [31, 389, 307, 361],
  stone: [389, 389, 248, 364],
  later: [665, 477, 355, 263],
  'lock-in': [10, 785, 376, 320],
  'brain-loading': [391, 770, 274, 344],
  deadline: [691, 758, 324, 363],
  'focus-score': [18, 1125, 333, 365],
  'well-done': [366, 1120, 300, 371],
  'study-star': [366, 1120, 300, 371],
  'big-win': [678, 1132, 340, 352],
};

function Character({ id }: { id: StickerId }) {
  if (conversationSticker(id)) {
    const index = conversationStickerCells[id];
    return <span className="chat-sticker-character"><span className="chat-sticker-reply" style={{ backgroundImage: `url(${conversationAtlas})`, backgroundPosition: `${index % 3 * 50}% ${Math.floor(index / 3) * 100}%` }} /></span>;
  }
  if (everydaySticker(id)) {
    const index = everydayStickerCells[id];
    return <span className="chat-sticker-character"><span className="chat-sticker-everyday" style={{ backgroundImage: `url(${everydayAtlas})`, backgroundPosition: `${index % 3 * 50}% ${Math.floor(index / 3) * 50}%` }} /></span>;
  }
  const pose = poses[id];
  if (!pose) return <span className="chat-sticker-character chat-sticker-unknown">🙂</span>;
  const [x, y, width, height] = pose;
  const scale = Math.min(176 / width, 198 / height);
  return <span className="chat-sticker-character"><span className="chat-sticker-pose" style={{
    width: `${width * scale / 176 * 100}%`,
    height: `${height * scale / 198 * 100}%`,
    backgroundImage: `url(${mascotAtlas})`,
    backgroundSize: `${1024 / width * 100}% ${1536 / height * 100}%`,
    backgroundPosition: `${x / (1024 - width) * 100}% ${y / (1536 - height) * 100}%`,
  }} /></span>;
}

export default function Sticker({ id, small = false, data }: { id: StickerId; small?: boolean; data?: FocusStickerData | Record<string, never> }) {
  const minutes = Math.floor((typeof data?.focusSeconds === 'number' ? data.focusSeconds : 0) / 60);
  const focus = id === 'focus-score' && !small;
  return <span aria-hidden="true" className={`chat-sticker-art ${small ? 'is-preview' : ''} ${focus ? 'is-focus' : ''}`}>
    {focus ? <>
      <span className="chat-focus-heading">{t('chat.focusToday')}</span>
      <span className="chat-focus-main">
        <span className="chat-focus-result"><strong>{minutes >= 60 ? `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}` : minutes}</strong><span>{t(minutes >= 60 ? 'chat.focusHoursMinutes' : 'chat.focusMinutes')}</span></span>
        <Character id={id} />
      </span>
      <span className="chat-focus-footer"><span>{t('chat.focusSessions', { count: data?.sessions ?? 0 })}</span><span>ANORDESK</span></span>
    </> : <Character id={id} />}
  </span>;
}
