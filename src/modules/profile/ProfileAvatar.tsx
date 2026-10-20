import { useState } from 'react';

export default function ProfileAvatar({ url, name, className = '' }: { url?: string | null; name?: string; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  return <span className={`inline-flex shrink-0 items-center justify-center overflow-hidden bg-zinc-800 text-zinc-200 ${className}`}>
    {url && failed !== url ? <img src={url} alt="" className="h-full w-full object-cover" onError={() => setFailed(url)} /> : <span aria-hidden="true">{Array.from(name?.trim() || '?')[0].toUpperCase()}</span>}
  </span>;
}
