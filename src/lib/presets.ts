import type { ProviderPreset } from './types';

const tls = (host: string, port: number) => ({ host, port, security: 'tls' as const });
const starttls = (host: string, port: number) => ({ host, port, security: 'starttls' as const });

// Espelha src-tauri/src/mail/providers.rs (usado no modo demonstração e como referência visual).
export const PRESETS: ProviderPreset[] = [
  { id: 'gmail', name: 'Gmail', domains: ['gmail.com', 'googlemail.com'], incomingProtocol: 'imap', imap: tls('imap.gmail.com', 993), pop3: tls('pop.gmail.com', 995), smtp: tls('smtp.gmail.com', 465), auth: 'app-password', appPasswordUrl: 'https://myaccount.google.com/apppasswords', color: '#ea4335' },
  { id: 'outlook', name: 'Outlook / Hotmail', domains: ['outlook.com', 'hotmail.com', 'live.com', 'msn.com', 'outlook.com.br', 'hotmail.com.br'], incomingProtocol: 'imap', imap: tls('outlook.office365.com', 993), pop3: tls('outlook.office365.com', 995), smtp: starttls('smtp-mail.outlook.com', 587), auth: 'oauth2', color: '#0078d4' },
  { id: 'office365', name: 'Microsoft 365', domains: [], incomingProtocol: 'imap', imap: tls('outlook.office365.com', 993), smtp: starttls('smtp.office365.com', 587), auth: 'oauth2', color: '#d83b01' },
  { id: 'yahoo', name: 'Yahoo Mail', domains: ['yahoo.com', 'yahoo.com.br', 'ymail.com', 'rocketmail.com'], incomingProtocol: 'imap', imap: tls('imap.mail.yahoo.com', 993), pop3: tls('pop.mail.yahoo.com', 995), smtp: tls('smtp.mail.yahoo.com', 465), auth: 'app-password', appPasswordUrl: 'https://login.yahoo.com/account/security', color: '#6001d2' },
  { id: 'icloud', name: 'iCloud Mail', domains: ['icloud.com', 'me.com', 'mac.com'], incomingProtocol: 'imap', imap: tls('imap.mail.me.com', 993), smtp: starttls('smtp.mail.me.com', 587), auth: 'app-password', appPasswordUrl: 'https://account.apple.com', color: '#3693f3' },
  { id: 'zoho', name: 'Zoho Mail', domains: ['zoho.com', 'zohomail.com'], incomingProtocol: 'imap', imap: tls('imap.zoho.com', 993), pop3: tls('pop.zoho.com', 995), smtp: tls('smtp.zoho.com', 465), auth: 'app-password', appPasswordUrl: 'https://accounts.zoho.com/home#security/app_password', color: '#e42527' },
  { id: 'proton', name: 'Proton Mail Bridge', domains: ['proton.me', 'protonmail.com', 'pm.me'], incomingProtocol: 'imap', imap: starttls('127.0.0.1', 1143), smtp: starttls('127.0.0.1', 1025), auth: 'password', color: '#6d4aff' },
  { id: 'uol', name: 'UOL Mail', domains: ['uol.com.br'], incomingProtocol: 'imap', imap: tls('imap.uol.com.br', 993), pop3: tls('pop3.uol.com.br', 995), smtp: tls('smtps.uol.com.br', 465), auth: 'password', color: '#f5a623' },
  { id: 'bol', name: 'BOL Mail', domains: ['bol.com.br'], incomingProtocol: 'imap', imap: tls('imap.bol.com.br', 993), pop3: tls('pop3.bol.com.br', 995), smtp: tls('smtps.bol.com.br', 465), auth: 'password', color: '#e4002b' },
  { id: 'terra', name: 'Terra', domains: ['terra.com.br'], incomingProtocol: 'imap', imap: tls('imap.terra.com.br', 993), pop3: tls('pop.terra.com.br', 995), smtp: starttls('smtp.terra.com.br', 587), auth: 'password', color: '#00a651' },
  { id: 'locaweb', name: 'Locaweb', domains: [], incomingProtocol: 'imap', imap: tls('email-ssl.com.br', 993), pop3: tls('email-ssl.com.br', 995), smtp: tls('email-ssl.com.br', 465), auth: 'password', color: '#c4161c' },
  { id: 'hostinger', name: 'Hostinger', domains: [], incomingProtocol: 'imap', imap: tls('imap.hostinger.com', 993), pop3: tls('pop.hostinger.com', 995), smtp: tls('smtp.hostinger.com', 465), auth: 'password', color: '#673de6' },
  { id: 'kinghost', name: 'KingHost', domains: [], incomingProtocol: 'imap', imap: tls('imap.kinghost.net', 993), pop3: tls('pop.kinghost.net', 995), smtp: tls('smtp.kinghost.net', 465), auth: 'password', color: '#0057b8' },
  { id: 'gmx', name: 'GMX', domains: ['gmx.com', 'gmx.net', 'gmx.de'], incomingProtocol: 'imap', imap: tls('imap.gmx.com', 993), smtp: tls('mail.gmx.com', 465), auth: 'password', color: '#1c449b' },
  { id: 'aol', name: 'AOL Mail', domains: ['aol.com'], incomingProtocol: 'imap', imap: tls('imap.aol.com', 993), smtp: tls('smtp.aol.com', 465), auth: 'app-password', appPasswordUrl: 'https://login.aol.com/account/security', color: '#31459b' },
  { id: 'yandex', name: 'Yandex Mail', domains: ['yandex.com', 'yandex.ru'], incomingProtocol: 'imap', imap: tls('imap.yandex.com', 993), smtp: tls('smtp.yandex.com', 465), auth: 'app-password', appPasswordUrl: 'https://id.yandex.com/security/app-passwords', color: '#fc3f1d' },
  { id: 'fastmail', name: 'Fastmail', domains: ['fastmail.com', 'fastmail.fm'], incomingProtocol: 'imap', imap: tls('imap.fastmail.com', 993), smtp: tls('smtp.fastmail.com', 465), auth: 'app-password', appPasswordUrl: 'https://app.fastmail.com/settings/security/apps', color: '#0067b9' },
  { id: 'titan', name: 'Titan Mail', domains: [], incomingProtocol: 'imap', imap: tls('imap.titan.email', 993), pop3: tls('pop.titan.email', 995), smtp: tls('smtp.titan.email', 465), auth: 'password', color: '#1e5eff' },
  { id: 'godaddy', name: 'GoDaddy Email', domains: [], incomingProtocol: 'imap', imap: tls('imap.secureserver.net', 993), pop3: tls('pop.secureserver.net', 995), smtp: tls('smtpout.secureserver.net', 465), auth: 'password', color: '#1bdbdb' },
  { id: 'ionos', name: 'IONOS', domains: [], incomingProtocol: 'imap', imap: tls('imap.ionos.com', 993), pop3: tls('pop.ionos.com', 995), smtp: tls('smtp.ionos.com', 465), auth: 'password', color: '#003d8f' },
  { id: 'umbler', name: 'Umbler', domains: [], incomingProtocol: 'imap', imap: tls('imap.umbler.com', 993), pop3: tls('pop.umbler.com', 995), smtp: starttls('smtp.umbler.com', 587), auth: 'password', color: '#1a73e8' },
  { id: 'mailcom', name: 'Mail.com', domains: ['mail.com', 'email.com'], incomingProtocol: 'imap', imap: tls('imap.mail.com', 993), pop3: tls('pop.mail.com', 995), smtp: starttls('smtp.mail.com', 587), auth: 'password', color: '#004788' },
  { id: 'hostgator', name: 'HostGator', domains: [], incomingProtocol: 'imap', imap: tls('', 993), pop3: tls('', 995), smtp: tls('', 465), auth: 'password', color: '#ffcf00', notes: 'mail.seudominio.com.br' },
  { id: 'custom-imap', name: 'IMAP + SMTP', domains: [], incomingProtocol: 'imap', imap: tls('', 993), smtp: tls('', 465), auth: 'password', color: '#5e3feb' },
  { id: 'custom-pop3', name: 'POP3 + SMTP', domains: [], incomingProtocol: 'pop3', pop3: tls('', 995), smtp: tls('', 465), auth: 'password', color: '#0e9f6e' },
];

/** Provedores destacados na tela inicial (o restante fica em "Mais provedores"). */
export const FEATURED = ['gmail', 'outlook', 'yahoo', 'icloud', 'hostinger', 'kinghost', 'locaweb', 'proton', 'custom-imap', 'custom-pop3'];
