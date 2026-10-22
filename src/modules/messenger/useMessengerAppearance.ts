import { useEffect, useState } from 'react';
import { appearanceKey, parseAppearance, type MessengerAppearance } from './appearance';

export function useMessengerAppearance(account: string) {
  const key = appearanceKey(account);
  const [value, setValue] = useState(() => { try { return parseAppearance(localStorage.getItem(key)); } catch { return parseAppearance(null); } });
  useEffect(() => {
    const changed = (event: StorageEvent) => { if (event.key === key || event.key === null) { try { setValue(parseAppearance(localStorage.getItem(key))); } catch { /* Keep the current appearance. */ } } };
    window.addEventListener('storage', changed);
    return () => window.removeEventListener('storage', changed);
  }, [key]);
  const update = (next: MessengerAppearance) => {
    setValue(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* Appearance still works for this session. */ }
  };
  return [value, update] as const;
}
