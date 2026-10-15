export const BRAND_NAME = 'AnorDesk';
export const BRAND_COLOR = '#be123c';
export const BRAND_VIEW_BOX = '0 0 48 50';
export const BRAND_MARK_STROKE = 2.5;
export const BRAND_FAVICON_URL = '/favicon.svg?v=anordesk-mark-1';
export const BRAND_MARK_PATHS = [
  'M18 12 16 5l5 3 3-5 4 5 5-3-3 8',
  'M30 13l6 3.5a9 9 0 0 1 4.5 7.8v10.2a8 8 0 0 1-4 6.9l-8.5 4.9a8 8 0 0 1-8 0L12 41.4a8 8 0 0 1-4-6.9V24.3a9 9 0 0 1 4.5-7.8L33 5',
  'M24 16v12m0 0-10 6m10-6 10 6',
] as const;
// A transparent monochrome mark stays independent of workspace themes.
export function faviconSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${BRAND_VIEW_BOX}" fill="none"><style>:root{color:#18181b}@media(prefers-color-scheme:dark){:root{color:#f4f4f5}}</style><g stroke="currentColor" stroke-width="${BRAND_MARK_STROKE}" stroke-linecap="round" stroke-linejoin="round">${BRAND_MARK_PATHS.map(path => `<path d="${path}"/>`).join('')}</g></svg>`;
}
export function updateBrandMetadata(themeColor: string, pageTitle?: string) {
  document.title = pageTitle ? `${pageTitle} · ${BRAND_NAME}` : BRAND_NAME;
  let icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!icon) { icon = document.createElement('link'); icon.rel = 'icon'; document.head.appendChild(icon); }
  icon.type = 'image/svg+xml';
  if (icon.getAttribute('href') !== BRAND_FAVICON_URL) icon.setAttribute('href', BRAND_FAVICON_URL);
  const browserColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (browserColor) browserColor.content = /^#[0-9a-f]{6}$/i.test(themeColor) ? themeColor : BRAND_COLOR;
}
