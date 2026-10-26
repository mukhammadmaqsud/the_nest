import { useState } from 'react';
import { ArrowRight, Download, Monitor, Smartphone } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAppInstall } from '@/lib/useAppInstall';
import { useBackLayer } from '@/lib/useBackLayer';
import { t } from '@/i18n';
import { Collapse } from './LandingMotion';

export default function InstallSection({ accountHome }: { accountHome?: string }) {
  const [help, setHelp] = useState(false);
  const { canInstall, installed, installing, install } = useAppInstall();
  useBackLayer(help, () => setHelp(false), 20);
  return <section id="install" className="landing-container study-install" aria-labelledby="install-title">
    <div className="landing-install-copy"><p className="landing-eyebrow">{t('landing.new.download')}</p><h2 id="install-title"><span className="landing-desktop-copy">{t('landing.new.installTitle')}</span><span className="landing-mobile-copy">{t('landing.study.installTitle')}</span></h2><p>{t('landing.study.installCopy')}</p>
      <div className="study-install-actions">{installed ? <Link to={accountHome ?? '/app'} className="app-button app-button-primary">{t('welcome.openApp')}<ArrowRight size={18} aria-hidden="true" /></Link> : <button type="button" disabled={installing} aria-busy={installing} aria-expanded={help} aria-controls="install-instructions" className="app-button app-button-primary" onClick={() => { if (canInstall) { setHelp(false); void install(); } else setHelp(value => !value); }}><Download size={18} aria-hidden="true" />{t(installing ? 'welcome.installing' : 'landing.new.installAction')}</button>}
        <Link to={accountHome ?? '/auth?mode=register'} className="landing-text-link">{t('landing.new.browserAction')}<ArrowRight size={16} aria-hidden="true" /></Link>
      </div>
      <p className="landing-install-note"><Monitor size={15} aria-hidden="true" /><Smartphone size={14} aria-hidden="true" />{t('landing.study.webApp')}</p>
      <Collapse open={help} id="install-instructions"><div className="landing-install-help"><p><strong>iPhone / iPad</strong>{t('welcome.installIos')}</p><p><strong>{t('landing.study.otherBrowsers')}</strong>{t('welcome.installOther')}</p><p>{t('welcome.installBrowserNote')}</p></div></Collapse>
    </div>
    <figure className="device-pair"><div className="landing-laptop"><img src="/landing/laptop.webp" alt="" width={1536} height={1024} loading="lazy" decoding="async" /><div className="landing-laptop-screen"><img src="/landing/norpad.webp" alt={t('landing.study.desktopAlt')} width={1200} height={712} loading="lazy" decoding="async" /></div></div><img className="device-mobile" src="/landing/norpad-mobile.webp" alt={t('landing.study.mobileAlt')} width={390} height={716} loading="lazy" decoding="async" /></figure>
  </section>;
}
