import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAppInstall } from '@/lib/useAppInstall';
import { useBackLayer } from '@/lib/useBackLayer';
import { t } from '@/i18n';
import { Collapse } from './LandingMotion';

export default function InstallSection() {
  const [help, setHelp] = useState(false);
  const { canInstall, installed, installing, install } = useAppInstall();
  useBackLayer(help, () => setHelp(false), 20);
  return <section id="install" className="landing-container study-install" aria-labelledby="install-title">
    <figure className="device-pair"><img className="device-desktop" src="/landing/norpad-desktop.jpg" alt={t('landing.study.desktopAlt')} width={1040} height={800} loading="lazy" decoding="async" /><img className="device-mobile" src="/landing/norpad-mobile-study.jpg" alt={t('landing.study.mobileAlt')} width={390} height={676} loading="lazy" decoding="async" /><figcaption>{t('landing.study.webApp')}</figcaption></figure>
    <div><h2 id="install-title">{t('landing.study.installTitle')}</h2><p>{t('landing.study.installCopy')}</p>
      <div className="study-install-actions">{installed ? <Link to="/app" className="app-button app-button-secondary">{t('welcome.openApp')}</Link> : canInstall || installing ? <button type="button" disabled={installing} aria-busy={installing} className="app-button app-button-secondary" onClick={() => { void install(); }}>{t(installing ? 'welcome.installing' : 'landing.study.installAction')}</button> : <button type="button" className="landing-text-link" aria-expanded={help} aria-controls="install-instructions" onClick={() => setHelp(value => !value)}>{t('landing.study.installHelp')}<span aria-hidden="true">{help ? '−' : '+'}</span></button>}</div>
      <Collapse open={help} id="install-instructions"><div className="landing-install-help"><p><strong>iPhone / iPad</strong>{t('welcome.installIos')}</p><p><strong>{t('landing.study.otherBrowsers')}</strong>{t('welcome.installOther')}</p><p>{t('welcome.installBrowserNote')}</p></div></Collapse>
    </div>
  </section>;
}
