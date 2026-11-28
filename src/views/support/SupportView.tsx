import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, CreditCard, ExternalLink, Heart } from 'lucide-react';
import '../../i18n/support';
import { useT } from '../../i18n';
import { useApp } from '../../store/app';
import { api } from '../../lib/api';
import { Button } from '../../ui';
import { Logo } from '../../shell/Logo';
import './support.css';

export const PIX_CODE = '00020126850014br.gov.bcb.pix0136e474b71b-7491-4eac-992f-632652e5a4eb0223DEV GESTAO CULTURAL PRO5204000053039865802BR5915BRUNO ALBERTINI6006BRASIL62200516ChromeExtensions63042B27';
export const STRIPE_URL = 'https://donate.stripe.com/fZu4gzeBSfhbd7451F6Ri00';
export const SITE_URL = 'https://gestaoculturalpro.com.br';

export default function SupportView() {
  const t = useT();
  const toast = useApp((s) => s.toast);
  const [qr, setQr] = useState('');
  const [showCode, setShowCode] = useState(false);
  useEffect(() => { void QRCode.toDataURL(PIX_CODE, { margin: 1, width: 560, color: { dark: '#111827', light: '#ffffff' }, errorCorrectionLevel: 'M' }).then(setQr); }, []);
  const copy = async (text: string) => { await navigator.clipboard.writeText(text); toast(t('common.copied'), 'success'); };
  return (
    <div className="support">
      <h1>{t('sup.title')}</h1>
      <p className="muted sup-sub">{t('sup.subtitle')}</p>
      <div className="sup-dev">
        <Logo size={64} />
        <div>
          <strong>{t('sup.dev')}</strong>
          <a href={SITE_URL} onClick={(e) => { e.preventDefault(); void api.openUrl(SITE_URL); }}>Gestão Cultural Pro <ExternalLink size={13} /></a>
          <p className="muted">{t('sup.devText')}</p>
        </div>
      </div>
      <div className="sup-grid">
        <section className="sup-card">
          <div className="sup-kicker">{t('sup.pix')}</div>
          <div className="sup-qr">{qr ? <img src={qr} alt="QR Code PIX" /> : null}</div>
          <p className="muted sup-center">{t('sup.scan')}</p>
          <Button variant="primary" block icon={<Copy size={16} />} onClick={() => void copy(PIX_CODE)}>{t('sup.copyPix')}</Button>
          <button className="sup-link" onClick={() => setShowCode(!showCode)}>▸ {t('sup.showPix')}</button>
          {showCode && <code className="sup-code">{PIX_CODE}</code>}
        </section>
        <section className="sup-card">
          <div className="sup-kicker">{t('sup.stripe')}</div>
          <span className="sup-heart"><Heart size={36} /></span>
          <h2>{t('sup.title')}</h2>
          <p className="muted">{t('sup.stripeText')}</p>
          <Button block icon={<CreditCard size={16} />} iconRight={<ExternalLink size={14} />} onClick={() => void api.openUrl(STRIPE_URL)}>{t('sup.stripeBtn')}</Button>
          <button className="sup-link" onClick={() => void copy(STRIPE_URL)}><Copy size={14} /> {t('sup.copyStripe')}</button>
          <p className="muted sup-small">{t('sup.voluntary')}</p>
        </section>
      </div>
    </div>
  );
}
