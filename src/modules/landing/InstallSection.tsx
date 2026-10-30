import { useState } from 'react';
import { ArrowRight, Download, Monitor, Smartphone } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAppInstall } from '@/lib/useAppInstall';
import { t } from '@/i18n';
import type { InstallResult } from '@/lib/appInstall';

export default function InstallSection({ accountHome }: { accountHome?: string }) {
  const [result, setResult] = useState<InstallResult | null>(null);
  const { ready, canInstall, installed, installing, install } = useAppInstall();
  return <section id="install" className="landing-container study-install" aria-labelledby="install-title">
    <div className="landing-install-copy"><p className="landing-eyebrow">{t('landing.new.download')}</p><h2 id="install-title">{t('landing.new.installTitle')}</h2><p>{t('landing.study.installCopy')}</p>
      <div className="study-install-actions">{installed ? <Link to={accountHome ?? '/app'} className="app-button app-button-primary">{t('welcome.openApp')}<ArrowRight size={18} aria-hidden="true" /></Link> : <button type="button" disabled={!ready || installing} aria-busy={!ready || installing} className="app-button app-button-primary" onClick={() => { setResult(null); void install().then(setResult); }}><Download size={18} aria-hidden="true" />{t(!ready ? 'install.preparing' : installing ? 'welcome.installing' : 'landing.new.installAction')}</button>}
        <Link to={accountHome ?? '/auth?mode=register'} className="landing-text-link">{t('landing.new.browserAction')}<ArrowRight size={16} aria-hidden="true" /></Link>
      </div>
      <p className="landing-install-note"><Monitor size={15} aria-hidden="true" /><Smartphone size={14} aria-hidden="true" />{t('landing.study.webApp')}</p>
      {!installed && result && ['unavailable', 'unsupported', 'failed', 'retry'].includes(result) && <p className="landing-install-status" role="status">{t(result === 'retry' || result === 'unavailable' && canInstall ? 'install.retry' : result === 'failed' ? 'install.failed' : result === 'unsupported' ? 'install.unsupported' : 'install.unavailable')}</p>}
    </div>
    <figure className="device-pair"><div className="landing-laptop"><img src="/landing/laptop.webp" alt="" width={1536} height={1024} loading="lazy" decoding="async" /><div className="landing-laptop-screen"><img src="/landing/norpad.webp" alt={t('landing.study.desktopAlt')} width={1200} height={712} loading="lazy" decoding="async" /></div></div><img className="device-mobile" src="/landing/norpad-mobile.webp" alt={t('landing.study.mobileAlt')} width={390} height={716} loading="lazy" decoding="async" /></figure>
  </section>;
}
