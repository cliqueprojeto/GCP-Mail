import { useEffect, useState } from 'react';
import { Fragment } from "react";
import { ExternalLink, FileText, GitBranch, Heart, Info, Keyboard, Scale } from 'lucide-react';
import '../../i18n/support';
import { useT } from '../../i18n';
import { useApp } from '../../store/app';
import { api } from '../../lib/api';
import { APP_VERSION, RELEASES_URL } from '../../lib/updates';
import type { AppInfo } from '../../lib/types';
import { Button, Card, Kbd } from '../../ui';
import { Logo } from '../../shell/Logo';
import { SITE_URL } from './SupportView';
import './support.css';

export default function AboutView() {
  const t = useT();
  const go = useApp((s) => s.go);
  const [info, setInfo] = useState<AppInfo | null>(null);
  useEffect(() => { void api.appInfo().then(setInfo).catch(() => {}); }, []);
  const open = (url: string) => void api.openUrl(url);
  const sc: [string[], string][] = [
    [['C'], 'about.sc.compose'], [['Ctrl', 'K'], 'about.sc.search'], [['Ctrl', 'R'], 'about.sc.sync'], [['J', 'K'], 'about.sc.nav'],
    [['E'], 'about.sc.archive'], [['#'], 'about.sc.delete'], [['S'], 'about.sc.star'], [['R'], 'about.sc.reply'], [['/'], 'about.sc.slash'], [['Ctrl', 'Enter'], 'about.sc.send'],
  ];
  return (
    <div className="support">
      <div className="about-head">
        <Logo size={84} />
        <div>
          <h1>GCP-Mail</h1>
          <p className="muted" style={{ margin: '4px 0' }}>{t('app.version', { v: APP_VERSION })} · {t('about.platform')}: {info?.platform ?? '—'}</p>
          <p style={{ margin: 0 }}>{t('about.text')}</p>
        </div>
      </div>
      <div className="about-grid">
        <Card icon={<Info size={20} />} title={t('about.title')}>
          <div className="links-col">
            <p style={{ margin: 0 }}>{t('app.developedBy')} <strong>Bruno Albertini</strong> | <a href={SITE_URL} onClick={(e) => { e.preventDefault(); open(SITE_URL); }}>Gestão Cultural Pro</a></p>
            <Button variant="ghost" icon={<GitBranch size={16} />} iconRight={<ExternalLink size={13} />} onClick={() => open('https://github.com/cliqueprojeto/GCP-Mail')}>{t('about.repo')}</Button>
            <Button variant="ghost" icon={<FileText size={16} />} iconRight={<ExternalLink size={13} />} onClick={() => open(RELEASES_URL)}>{t('about.releases')}</Button>
            <Button variant="ghost" icon={<Scale size={16} />} iconRight={<ExternalLink size={13} />} onClick={() => open('https://github.com/cliqueprojeto/GCP-Mail/blob/main/LICENSE')}>{t('about.license')}</Button>
            <Button variant="soft" icon={<Heart size={16} />} onClick={() => go('support')}>{t('nav.support')}</Button>
          </div>
        </Card>
        <Card icon={<Keyboard size={20} />} title={t('about.shortcuts')}>
          <div className="shortcut-list">
            {sc.map(([keys, label]) => (<Fragment key={label}><span className="row" style={{ gap: 4 }}>{keys.map((k) => <Kbd key={k}>{k}</Kbd>)}</span><span>{t(label)}</span></Fragment>))}
          </div>
        </Card>
      </div>
    </div>
  );
}
