import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { t } from '@/i18n';
import { updatePublicSeo } from '@/lib/publicSeo';
import { useInstalledApp } from '@/lib/useInstalledApp';
import { updateBrandMetadata } from '@/lib/branding';
import { ACCENT_PRESETS, useThemeStore } from '@/store/useThemeStore';

export default function BrandMetadata() {
  const { pathname } = useLocation();
  const installed = useInstalledApp();
  const publicHome = pathname === '/' && !installed;
  const indexable = publicHome || /^\/marketplace(?:\/[^/]+)?\/?$/.test(pathname) || /^\/u\/[^/]+\/?$/.test(pathname);
  const accent = useThemeStore(state => state.accent);
  const palette = pathname === '/' || pathname === '/auth' || pathname.startsWith('/marketplace') ? ACCENT_PRESETS.pomegranate : accent;
  const title = pathname === '/' ? undefined : pathname === '/auth' ? t('Sign in')
    : pathname === '/app' ? t('Dashboard') : pathname === '/app/workspace' ? t('Workspace')
    : pathname === '/app/norpad' ? 'NorPad' : (pathname === '/app/ruddy' || pathname === '/app/ruby') ? 'RuddyAI' : pathname === '/app/timer' ? t('Timer')
    : pathname.startsWith('/app/marketplace') || pathname.startsWith('/marketplace') ? t('Marketplace')
    : pathname.includes('profile') || pathname.startsWith('/u/') ? t('Profile')
    : pathname.startsWith('/chat') || pathname === '/app/messenger' || pathname === '/teacher/messenger' ? t('Messenger')
    : pathname === '/courses' ? t('My Courses') : pathname === '/ai-mentor' ? 'RuddyAI'
    : pathname === '/teacher/students' ? t('Manage Students') : pathname.startsWith('/teacher/courses') ? t('Course Creator')
    : pathname.startsWith('/teacher') ? t('Teacher workspace') : t('Workspace');
  const standalone = pathname.startsWith('/chat');
  useEffect(() => {
    updateBrandMetadata(palette.hex, title);
    updatePublicSeo(publicHome, indexable);
    const manifest = document.querySelector<HTMLLinkElement>('link[rel=manifest]');
    if (manifest) manifest.href = standalone ? '/messenger.webmanifest' : '/manifest.webmanifest';
  }, [palette.hex, title, standalone, publicHome, indexable]);
  return null;
}
