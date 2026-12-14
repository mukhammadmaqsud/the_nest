export type Season = 'new-year' | 'none';

const SEASON_START = { month: 12, day: 15 };
const SEASON_END = { month: 1, day: 10 };

function isSeasonWindow(now: Date): boolean {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Tashkent',
      month: 'numeric',
      day: 'numeric',
    }).formatToParts(now);
    const month = Number(parts.find(part => part.type === 'month')?.value);
    const day = Number(parts.find(part => part.type === 'day')?.value);
    if (!month || !day) return false;
    return (month === SEASON_START.month && day >= SEASON_START.day)
      || (month === SEASON_END.month && day <= SEASON_END.day);
  } catch {
    return false;
  }
}

export function getSeason(search?: string): Season {
  const source = search ?? (typeof window === 'undefined' ? '' : window.location.search);
  const preview = new URLSearchParams(source).get('season');
  if (preview === 'new-year') return 'new-year';
  if (preview === 'none' || preview === 'off') return 'none';
  return isSeasonWindow(new Date()) ? 'new-year' : 'none';
}

export function applySeasonToDom(season: Season = getSeason()): Season {
  document.documentElement.dataset.season = season;
  return season;
}
