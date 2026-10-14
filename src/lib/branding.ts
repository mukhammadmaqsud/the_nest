export const BRAND_NAME = 'AnorDesk';
export const BRAND_COLOR = '#be123c';
export const BRAND_MARK_PATHS = [
  'M18 12 16 5l5 3 3-5 4 5 5-3-3 8',
  'M30 13l6 3.5a9 9 0 0 1 4.5 7.8v10.2a8 8 0 0 1-4 6.9l-8.5 4.9a8 8 0 0 1-8 0L12 41.4a8 8 0 0 1-4-6.9V24.3a9 9 0 0 1 4.5-7.8L33 5',
  'M24 16v12m0 0-10 6m10-6 10 6',
] as const;
export function faviconSvg(background: string, foreground: string): string {
  const color = /^#[0-9a-f]{6}$/i.test(background) ? background : BRAND_COLOR;
  const ink = /^#[0-9a-f]{6}$/i.test(foreground) ? foreground : '#ffffff';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 50" fill="none"><rect width="48" height="50" rx="13" fill="${color}"/><g stroke="${ink}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${BRAND_MARK_PATHS.map(path => `<path d="${path}"/>`).join('')}</g></svg>`;
}
export function updateBrandMetadata(background: string, foreground: string, pageTitle?: string) {
  document.title = pageTitle ? `${pageTitle} · ${BRAND_NAME}` : BRAND_NAME;
  let icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!icon) { icon = document.createElement('link'); icon.rel = 'icon'; document.head.appendChild(icon); }
  icon.type = 'image/svg+xml';
  const href = `data:image/svg+xml,${encodeURIComponent(faviconSvg(background, foreground))}`;
  if (icon.getAttribute('href') !== href) icon.setAttribute('href', href);
  const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (themeColor) themeColor.content = background;
}
