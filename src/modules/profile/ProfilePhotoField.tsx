import { useId, type ChangeEventHandler } from 'react';
import { Camera } from 'lucide-react';
import { t } from '@/i18n';
import ProfileAvatar from './ProfileAvatar';

export default function ProfilePhotoField({ name, url, disabled, onChange }: {
  name?: string; url?: string | null; disabled: boolean; onChange: ChangeEventHandler<HTMLInputElement>;
}) {
  const hint = useId();
  return <div>
    <div className="flex items-center gap-3">
      <ProfileAvatar url={url} name={name} className="h-16 w-16 shrink-0 rounded-[22px] text-2xl" />
      <label className={`app-button app-button-secondary app-file-button relative cursor-pointer ${disabled ? 'opacity-50' : ''}`}>
        <Camera size={17} aria-hidden="true" /><span>{t('messengerSettings.photo')}</span>
        <input type="file" accept="image/png,image/jpeg,image/webp" disabled={disabled} aria-describedby={hint} onChange={onChange} className="sr-only" />
      </label>
    </div>
    <p id={hint} className="mt-3 text-xs leading-5 text-zinc-400">{t('Avatar · JPG/PNG/WebP, up to 2 MB')}</p>
  </div>;
}
