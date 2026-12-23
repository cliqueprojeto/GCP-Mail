import { api } from '../../lib/api';
import { useApp } from '../../store/app';
import { translate } from '../../i18n';
import { shortDateTime } from '../../lib/format';
import type { MessageSummary } from '../../lib/types';

const t = (k: string, v?: Record<string, string | number>) => translate(useApp.getState().lang, k, v);
/** Atualiza a lista na tela imediatamente (o servidor confirma em segundo plano). */
function patchList(msgs: MessageSummary[], patch: Partial<MessageSummary>) {
  window.dispatchEvent(new CustomEvent('gcp-msg-patch', { detail: { ids: msgs.map((m) => m.id), patch } }));
}
const done = () => { const s = useApp.getState(); s.refresh(); };
/** Recarrega listas e contadores depois de uma ação. */
export const refreshMail = done;

async function guard(fn: () => Promise<void>) {
  try { await fn(); } catch (e) { useApp.getState().toast(t('common.error', { e: String(e) }), 'error'); }
}

export async function fileSentReply(sourceId: string, archive: boolean) {
  await guard(async () => {
    const source = await api.message(sourceId);
    const [thread, folders] = await Promise.all([
      api.query({ accountIds: [source.accountId], threadId: source.threadId, limit: 500 }),
      api.folders(source.accountId),
    ]);
    const roles = new Map(folders.map((folder) => [folder.path, folder.role]));
    const now = Date.now();
    const isSnoozed = (message: MessageSummary) => Date.parse(message.snoozedUntil ?? '') > now;
    const eligible = (thread.some((message) => message.id === source.id) ? thread : [...thread, source])
      .filter((message) => !['trash', 'spam', 'drafts', 'sent'].includes(roles.get(message.folder) ?? ''));
    if (!archive && !eligible.some(isSnoozed)) return;
    const originals = eligible.filter((message) => isSnoozed(message) || (roles.get(message.folder) === 'inbox' && !message.archived));
    if (originals.length) await mailActions.archive(originals);
  });
}

export async function refreshSentFolder(accountId: string) {
  try {
    const sent = (await api.folders(accountId)).find((folder) => folder.role === 'sent' && folder.path !== 'local/Enviados');
    if (sent) await api.sync(accountId, sent.path, 30);
  } catch { /* a sincronização periódica pode atualizar a pasta depois */ }
}

export const mailActions = {
  archive: (msgs: MessageSummary[]) => guard(async () => {
    const ids = msgs.map((m) => m.id);
    await api.move(ids, 'archive');
    if (useApp.getState().selectedId && ids.includes(useApp.getState().selectedId!)) useApp.getState().select(null);
    done();
    useApp.getState().toast(t('mail.archived'), 'success', { label: t('common.undo'), run: () => void api.move(ids.map((id) => id), 'inbox').then(done) });
  }),
  unarchive: (msgs: MessageSummary[]) => guard(async () => { await api.move(msgs.map((m) => m.id), 'inbox'); await api.updateLocal(msgs.map((m) => m.id), { archived: false }); done(); }),
  trash: (msgs: MessageSummary[]) => guard(async () => {
    const ids = msgs.map((m) => m.id);
    await api.move(ids, 'trash');
    if (ids.includes(useApp.getState().selectedId ?? '')) useApp.getState().select(null);
    done();
    useApp.getState().toast(t('mail.deleted'), 'success');
  }),
  spam: (msgs: MessageSummary[]) => guard(async () => {
    await api.move(msgs.map((m) => m.id), 'spam');
    useApp.getState().select(null);
    done();
    useApp.getState().toast(t('mail.spammed'), 'success');
  }),
  read: (msgs: MessageSummary[], seen: boolean) => guard(async () => { patchList(msgs, { seen }); await api.setFlags(msgs.map((m) => m.id), { seen }); done(); }),
  star: (msgs: MessageSummary[], flagged: boolean) => guard(async () => { patchList(msgs, { flagged }); await api.setFlags(msgs.map((m) => m.id), { flagged }); done(); }),
  snooze: (msgs: MessageSummary[], until: Date | null) => guard(async () => {
    await api.updateLocal(msgs.map((m) => m.id), { snoozedUntil: until ? until.toISOString() : null });
    if (until) {
      if (msgs.some((m) => m.id === useApp.getState().selectedId)) useApp.getState().select(null);
      useApp.getState().toast(t('mail.snoozedUntil', { d: shortDateTime(until, useApp.getState().lang) }), 'success', { label: t('common.undo'), run: () => void api.updateLocal(msgs.map((m) => m.id), { snoozedUntil: null }).then(done) });
    }
    done();
  }),
  tag: (msgs: MessageSummary[], tagId: string, add: boolean) => guard(async () => {
    await api.updateLocal(msgs.map((m) => m.id), add ? { addTags: [tagId] } : { removeTags: [tagId] });
    done();
  }),
  category: (msgs: MessageSummary[], category: string) => guard(async () => { await api.updateLocal(msgs.map((m) => m.id), { category }); done(); }),
  neuro: (msgs: MessageSummary[]) => { useApp.getState().sendToNeuro(msgs.map((m) => m.id)); },
};

/** Avisa quando mensagens adiadas voltam para a caixa de entrada. */
export function startSnoozeWatcher() {
  const notified = new Set<string>();
  const tick = async () => {
    try {
      const list = await api.query({ folderRole: 'all', snoozed: true, limit: 500 });
      const soon = list.filter((m) => m.snoozedUntil && new Date(m.snoozedUntil).getTime() - Date.now() < 60_000);
      for (const m of soon) {
        if (notified.has(m.id)) continue;
        notified.add(m.id);
        setTimeout(async () => {
          await api.updateLocal([m.id], { resurface: true }).catch(() => {});
          await api.setFlags([m.id], { seen: false }).catch(() => {});
          useApp.getState().refresh();
          useApp.getState().toast(t('snooze.back', { s: m.subject }), 'info', { label: t('common.open'), run: () => { useApp.getState().setMailbox({ scope: 'all', role: 'inbox' }, true); useApp.getState().select(m.id); } });
          void notifyNative(m.from.name || m.from.email, t('snooze.back', { s: m.subject }), { largeBody: `${t('snooze.returned')}\n${m.subject}${m.snippet ? `\n${m.snippet}` : ''}`, summary: t('snooze.returned') });
        }, Math.max(0, new Date(m.snoozedUntil!).getTime() - Date.now()));
      }
    } catch { /* ignora */ }
  };
  void tick();
  setInterval(tick, 45_000);
}

export interface NotifyExtra {
  /** texto expandido (Android: estilo "texto grande") */
  largeBody?: string;
  /** linha de resumo (Android: conta de e-mail) */
  summary?: string;
  /** linhas no estilo caixa de entrada (várias mensagens) */
  inboxLines?: string[];
  group?: string;
}

const isAndroid = typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent);
let channelReady = false;

export async function notifyNative(title: string, body: string, extra: NotifyExtra = {}) {
  if (!useApp.getState().settings.notifications) return;
  try {
    const { isTauri } = await import('../../lib/api');
    if (isTauri) {
      const n = await import('@tauri-apps/plugin-notification');
      let ok = await n.isPermissionGranted();
      if (!ok) ok = (await n.requestPermission()) === 'granted';
      if (!ok) return;
      if (isAndroid) {
        // Canal próprio de e-mails (som e destaque), ícone do GCP-Mail e o logo colorido ao lado, como no Gmail
        if (!channelReady) {
          channelReady = true;
          await n.createChannel({ id: 'mail', name: 'E-mails', description: 'Novos e-mails e lembretes', importance: n.Importance.High, visibility: n.Visibility.Private, vibration: true, lights: true, lightColor: '#5E3FEB' }).catch(() => {});
        }
        n.sendNotification({
          title, body, channelId: 'mail', icon: 'ic_stat_gcpmail', largeIcon: 'ic_large_gcpmail', iconColor: '#5E3FEB', autoCancel: true,
          ...(extra.inboxLines?.length ? { inboxLines: extra.inboxLines.slice(0, 5) } : extra.largeBody ? { largeBody: extra.largeBody } : {}),
          ...(extra.summary ? { summary: extra.summary } : {}),
          ...(extra.group ? { group: extra.group } : {}),
        });
      } else {
        n.sendNotification({ title, body: extra.largeBody ?? body });
      }
    } else if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(title, { body: extra.largeBody ?? body, icon: '/icon.svg' });
    }
  } catch { /* sem notificações */ }
}
