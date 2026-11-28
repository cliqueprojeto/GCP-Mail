// Fila de envios agendados. Os itens ficam na coleção 'scheduled' e são enviados
// enquanto o aplicativo estiver aberto (verificação a cada 30 s).
import { api, isTauri } from './api';
import type { OutgoingMail } from './types';
import { useApp } from '../store/app';
import { translate } from '../i18n';
import '../i18n/editor';

export interface ScheduledItem {
  id: string;
  sendAt: string;
  status: 'pending' | 'sending' | 'sent' | 'failed';
  mail: OutgoingMail;
  error?: string;
  createdAt: string;
  sentAt?: string;
}

export async function listScheduled(): Promise<ScheduledItem[]> {
  const items = await api.list<ScheduledItem>('scheduled');
  return [...items].sort((a, b) => a.sendAt.localeCompare(b.sendAt));
}

export async function scheduleMail(mail: OutgoingMail, sendAt: Date): Promise<ScheduledItem> {
  const item: ScheduledItem = { id: `sch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, sendAt: sendAt.toISOString(), status: 'pending', mail, createdAt: new Date().toISOString() };
  await api.put('scheduled', item);
  return item;
}

export async function cancelScheduled(id: string) {
  await api.remove('scheduled', id);
}

async function notify(body: string) {
  if (!useApp.getState().settings.notifications || !isTauri) return;
  try {
    const n = await import('@tauri-apps/plugin-notification');
    let ok = await n.isPermissionGranted();
    if (!ok) ok = (await n.requestPermission()) === 'granted';
    if (ok) n.sendNotification({ title: 'GCP-Mail', body });
  } catch { /* sem notificações */ }
}

let running = false;
let timer: ReturnType<typeof setInterval> | undefined;

export async function runDue() {
  if (running) return;
  running = true;
  try {
    const now = Date.now();
    const due = (await listScheduled()).filter((i) => i.status === 'pending' && new Date(i.sendAt).getTime() <= now);
    for (const item of due) {
      const st = useApp.getState();
      const t = (k: string, v?: Record<string, string | number>) => translate(st.lang, k, v);
      await api.put('scheduled', { ...item, status: 'sending' });
      try {
        const res = await api.send(item.mail);
        if (res.ok) {
          await api.put('scheduled', { ...item, status: 'sent', sentAt: new Date().toISOString() });
          st.toast(t('editor.scheduledSent', { s: item.mail.subject || t('editor.noSubject') }), 'success');
          void notify(t('editor.scheduledSent', { s: item.mail.subject || t('editor.noSubject') }));
          st.refresh();
        } else {
          const err = res.errorDetail || res.errorCode || 'erro';
          await api.put('scheduled', { ...item, status: 'failed', error: err });
          st.toast(t('editor.scheduledFailed', { s: err }), 'error');
          void notify(t('editor.scheduledFailed', { s: err }));
        }
      } catch (e) {
        await api.put('scheduled', { ...item, status: 'failed', error: String(e) });
        st.toast(t('editor.scheduledFailed', { s: String(e) }), 'error');
      }
    }
  } finally {
    running = false;
  }
}

export function startScheduler() {
  if (timer) return;
  void runDue();
  timer = setInterval(() => { void runDue(); }, 30_000);
}

export function stopScheduler() {
  if (timer) clearInterval(timer);
  timer = undefined;
}
