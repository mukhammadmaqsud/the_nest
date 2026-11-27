import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

type SiteFlags = { buildNotice: boolean };
let pending: Promise<SiteFlags> | null = null;

// One request per page load; a failed lookup must not lock a working session out.
export function siteFlags(): Promise<SiteFlags> {
  if (!pending) {
    pending = api<SiteFlags>('/site/flags/').catch(() => {
      pending = null;
      return { buildNotice: false };
    });
  }
  return pending;
}

export function useBuildNotice(): boolean {
  const [notice, setNotice] = useState(false);
  useEffect(() => {
    let active = true;
    void siteFlags().then((flags) => {
      if (active) setNotice(flags.buildNotice);
    });
    return () => {
      active = false;
    };
  }, []);
  return notice;
}
