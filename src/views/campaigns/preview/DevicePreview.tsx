// Prévia realista da campanha por dispositivo (computador, tablet, celular), com modo escuro simulado
// e uma simulação da linha na caixa de entrada.
import { useState, type ReactNode } from 'react';
import { ArrowLeft, Archive, BatteryFull, Inbox, Monitor, Moon, MoreVertical, Reply, Search, Signal, Smartphone, Star, Sun, Tablet, Trash2, Wifi } from 'lucide-react';
import { useT } from '../../../i18n';
import { EmailFrame } from './EmailFrame';
import './preview.css';

type Device = 'desktop' | 'tablet' | 'phone';

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || '?';
}

export function DevicePreview({ html, fromName, fromEmail, subject, preheader }: { html: string; fromName: string; fromEmail: string; subject: string; preheader: string }) {
  const t = useT();
  const [device, setDevice] = useState<Device>('desktop');
  const [dark, setDark] = useState(false);
  const now = new Date();
  const time = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const devices: { id: Device; icon: ReactNode; label: string }[] = [
    { id: 'desktop', icon: <Monitor size={15} />, label: t('pv.desktop') },
    { id: 'tablet', icon: <Tablet size={15} />, label: t('pv.tablet') },
    { id: 'phone', icon: <Smartphone size={15} />, label: t('pv.phone') },
  ];

  const inbox = (
    <div className={`pv-inbox ${dark ? 'is-dark' : ''}`}>
      <div className="pv-inbox-title"><Inbox size={14} /> {t('pv.inbox')}</div>
      <div className="pv-row is-unread">
        <span className="pv-avatar">{initials(fromName)}</span>
        <div className="pv-row-main">
          <div className="pv-row-top"><strong className="pv-ellipsis">{fromName}</strong><span className="pv-time">{time}</span></div>
          <div className="pv-ellipsis"><b>{subject || t('mk.noSubject')}</b></div>
          <div className="pv-ellipsis pv-snippet">{preheader || t('pv.noPreheader')}</div>
        </div>
      </div>
      {[1, 2].map((i) => (
        <div key={i} className="pv-row pv-row-ghost" aria-hidden>
          <span className="pv-avatar ghost" />
          <div className="pv-row-main"><i /><i /><i /></div>
        </div>
      ))}
    </div>
  );

  const header = (compact: boolean) => (
    <div className={`pv-msg-head ${compact ? 'compact' : ''}`}>
      <div className="pv-subject">{subject || t('mk.noSubject')}</div>
      <div className="pv-sender">
        <span className="pv-avatar">{initials(fromName)}</span>
        <div className="pv-sender-text">
          <div className="pv-ellipsis"><strong>{fromName}</strong>{!compact && <span className="pv-dim"> &lt;{fromEmail}&gt;</span>}</div>
          <div className="pv-dim">{t('pv.toMe')}</div>
        </div>
        <span className="pv-dim pv-time">{time}</span>
        {!compact && <span className="pv-actions"><Star size={15} /><Reply size={15} /><MoreVertical size={15} /></span>}
      </div>
    </div>
  );

  return (
    <div className="pv">
      <div className="pv-controls">
        <div className="segmented" role="tablist" aria-label={t('pv.device')}>
          {devices.map((d) => (
            <button key={d.id} type="button" role="tab" aria-selected={device === d.id} className={device === d.id ? 'is-active' : ''} onClick={() => setDevice(d.id)}>
              {d.icon}<span>{d.label}</span>
            </button>
          ))}
        </div>
        <button type="button" className={`pv-dark-toggle ${dark ? 'is-on' : ''}`} aria-pressed={dark} onClick={() => setDark(!dark)} title={t('pv.darkHint')}>
          {dark ? <Moon size={15} /> : <Sun size={15} />} {t('pv.dark')}
        </button>
      </div>

      {inbox}

      {device === 'desktop' && (
        <div className={`pv-desktop ${dark ? 'is-dark' : ''}`}>
          <div className="pv-browser-bar"><i /><i /><i /><span className="pv-url"><Search size={12} /> {t('pv.inbox')}</span></div>
          <div className="pv-desktop-tools"><ArrowLeft size={16} /><Archive size={16} /><Trash2 size={16} /></div>
          {header(false)}
          <div className="pv-mail"><EmailFrame html={html} width={660} dark={dark} title={t('pv.desktop')} /></div>
        </div>
      )}

      {device === 'tablet' && (
        <div className={`pv-tablet ${dark ? 'is-dark' : ''}`}>
          <div className="pv-tablet-screen">
            {header(false)}
            <div className="pv-mail"><EmailFrame html={html} width={768} dark={dark} title={t('pv.tablet')} /></div>
          </div>
        </div>
      )}

      {device === 'phone' && (
        <div className="pv-phone-wrap">
          <div className={`pv-phone ${dark ? 'is-dark' : ''}`}>
            <div className="pv-notch" />
            <div className="pv-status"><span>9:41</span><span className="pv-status-icons"><Signal size={13} /><Wifi size={13} /><BatteryFull size={15} /></span></div>
            <div className="pv-app-bar"><ArrowLeft size={18} /><span className="grow" /><Archive size={17} /><Trash2 size={17} /><MoreVertical size={17} /></div>
            <div className="pv-phone-scroll">
              {header(true)}
              <EmailFrame html={html} width={375} dark={dark} fit={false} title={t('pv.phone')} />
            </div>
          </div>
        </div>
      )}
      {dark && <p className="pv-note">{t('pv.darkNote')}</p>}
    </div>
  );
}
