import { useRef } from 'react';
import { useInView } from 'framer-motion';
import { Download } from 'lucide-react';
import { t } from '@/i18n';

export default function PhonePreview() {
  const ref = useRef<HTMLDivElement>(null);
  const visible = useInView(ref, { amount: 0.15 });
  return <div className="landing-install-art" ref={ref} data-motion={visible}>
    <div className="landing-phone-glow" aria-hidden="true" />
    <figure className="landing-phone"><div className="landing-phone-speaker" aria-hidden="true" /><div className="landing-phone-screen"><img src="/landing/norpad-mobile.jpg" alt={t('demo.phoneAlt')} width={390} height={780} loading="lazy" decoding="async" /></div></figure>
    <span className="landing-install-orbit" aria-hidden="true"><Download size={23} /></span>
    <span className="landing-phone-caption">{t('demo.phoneCaption')}</span>
  </div>;
}
