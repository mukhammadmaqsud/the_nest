// Build-only entry: renders the genuine public page without account data.
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import LandingPage from './LandingPage';

export function renderPublicLanding() {
  return renderToString(createElement(MemoryRouter, { initialEntries: ['/'] }, createElement(LandingPage)));
}

export { PUBLIC_SEO, PUBLIC_STRUCTURED_DATA } from '@/lib/publicSeo';
