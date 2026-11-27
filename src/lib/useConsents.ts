import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';

interface ConsentPayload {
  pending: string[];
}

export function useConsents(enabled: boolean) {
  const [result, setResult] = useState<ConsentPayload | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    api<ConsentPayload>('/me/consents/')
      .then((data) => {
        if (active) setResult(data);
      })
      .catch(() => {
        if (active) setResult({ pending: [] });
      });
    return () => {
      active = false;
    };
  }, [enabled]);
  const accept = useCallback(async (keys: string[]) => {
    const data = await api<ConsentPayload>('/me/consents/', {
      method: 'POST',
      body: JSON.stringify({ accepted: keys }),
    });
    setResult(data);
  }, []);
  return {
    pending: enabled && result ? result.pending : [],
    ready: !enabled || result !== null,
    accept,
  };
}
