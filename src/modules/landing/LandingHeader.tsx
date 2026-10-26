import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import Logo from '@/components/ui/Logo';
import { useBackLayer } from '@/lib/useBackLayer';
import { t } from '@/i18n';
import { Collapse } from './LandingMotion';

export default function LandingHeader({ accountHome }: { accountHome?: string }) {
  const entryHref = accountHome ?? '/auth?mode=register';
  const entryLabel = t(accountHome ? 'landing.study.continueAction' : 'welcome.start');
  const [open, setOpen] = useState(false);
  useBackLayer(open, () => setOpen(false), 20);
  const links = [
    { to: '#features', label: t('landing.features') },
    { to: '#workspace', label: t('welcome.how') },
    { to: '#install', label: t('landing.new.download') },
  ];
  return <header className="landing-header">
    <nav className="landing-container landing-nav" aria-label={t('landing.navigation')}>
      <Link to="/" aria-label="AnorDesk"><Logo iconClassName="h-9 w-9" /></Link>
      <div className="landing-desktop-nav">{links.map(link => <Link key={link.to} to={link.to}>{link.label}</Link>)}</div>
      <div className="landing-nav-actions">
        <Link to={accountHome ?? "/auth"} className="landing-login">{t('Sign in')}</Link>
        <Link to={entryHref} className="app-button app-button-primary landing-nav-start">{entryLabel}</Link>
        <button type="button" className="app-icon-button landing-menu-toggle" aria-label={t('landing.menu')} aria-expanded={open} aria-controls="landing-mobile-menu" onClick={() => setOpen(value => !value)}>{open ? <X size={20} /> : <Menu size={20} />}</button>
      </div>
    </nav>
    <Collapse open={open} id="landing-mobile-collapse" className="landing-mobile-collapse">
      <nav id="landing-mobile-menu" className="landing-container landing-mobile-menu" aria-label={t('Mobile navigation')}>
        {links.map(link => <Link key={link.to} to={link.to} onClick={() => setOpen(false)}>{link.label}</Link>)}
        <Link to={entryHref}>{entryLabel}</Link>
      </nav>
    </Collapse>
  </header>;
}
