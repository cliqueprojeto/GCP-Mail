// Motor de envio de campanhas: ritmo controlado, personalização por destinatário,
// descadastro (List-Unsubscribe) e rastreamento opcional. Roda com o app aberto.
import { create } from 'zustand';
import { api } from '../../lib/api';
import { useApp } from '../../store/app';
import { translate } from '../../i18n';
import '../../i18n/marketing';
const tr = (k: string, v?: Record<string, string | number>) => translate(useApp.getState().lang, k, v);
import type { Contact, Segment } from '../../lib/types';
import { applyMerge, designToText, renderEmail } from '../../lib/blocks/render';
import { inlineDataImages } from '../../lib/blocks/attachments';
import { loadMarketingSettings, resolveAudience, token, type Campaign, type Recipient } from './model';

interface Job { status: 'running' | 'paused' | 'cancelled' | 'done'; sent: number; failed: number; total: number; current?: string; nextAt?: number }

export const useSender = create<{ jobs: Record<string, Job> }>(() => ({ jobs: {} }));
const setJob = (id: string, patch: Partial<Job>) => useSender.setState((s) => ({ jobs: { ...s.jobs, [id]: { ...(s.jobs[id] ?? { status: 'running', sent: 0, failed: 0, total: 0 }), ...patch } } }));

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function saveCampaign(c: Campaign): Promise<Campaign> {
  const doc = { ...c, updatedAt: new Date().toISOString() };
  await api.put('campaigns', doc as unknown as { id: string });
  return doc;
}

export async function listRecipients(campaignId: string): Promise<Recipient[]> {
  const all = await api.list<Recipient>('campaignRecipients');
  return all.filter((r) => r.campaignId === campaignId);
}

/** Cria (ou completa) a lista de destinatários da campanha. */
export async function prepareRecipients(c: Campaign): Promise<Recipient[]> {
  const [contacts, segments, existing] = await Promise.all([api.list<Contact>('contacts'), api.list<Segment>('segments'), listRecipients(c.id)]);
  const have = new Set(existing.map((r) => r.email));
  const audience = resolveAudience(c, contacts, segments);
  const split = c.subjectB ? Math.max(0, Math.min(100, c.abSplit ?? 50)) : 0;
  const created: Recipient[] = [];
  audience.forEach((a, i) => {
    if (have.has(a.email)) return;
    const variant: 'A' | 'B' = split && (i % 100) < split ? 'B' : 'A';
    created.push({ id: `${c.id}:${a.email}`, campaignId: c.id, email: a.email, name: a.name, empresa: a.empresa, status: 'pending', variant, token: `${c.id}~${token()}` });
  });
  for (const r of created) await api.put('campaignRecipients', r as unknown as { id: string });
  return [...existing, ...created];
}

function trackLinks(html: string, base: string, tk: string): string {
  return html.replace(/href="(https?:\/\/[^"]+)"/g, (m, url: string) => {
    if (url.startsWith(base)) return m;
    return `href="${base}/c/${tk}?u=${encodeURIComponent(url.replace(/&amp;/g, '&'))}"`;
  });
}

const running = new Set<string>();

/** Envia (ou retoma) uma campanha. */
export async function runCampaign(campaignId: string): Promise<void> {
  if (running.has(campaignId)) { setJob(campaignId, { status: 'running' }); return; }
  running.add(campaignId);
  const toast = useApp.getState().toast;
  try {
    let c = await api.get<Campaign & { id: string }>('campaigns', campaignId) as Campaign | null;
    if (!c) return;
    const settings = await loadMarketingSettings();
    const base = settings.trackingBase?.replace(/\/+$/, '');
    const acc = useApp.getState().accounts.find((a) => a.id === c!.accountId);
    if (!acc) { c = await saveCampaign({ ...c, status: 'failed', lastError: tr('mk.noSenderAccount') }); return; }

    const recipients = await prepareRecipients(c);
    const pending = recipients.filter((r) => r.status !== 'sent');
    const total = recipients.length;
    let sent = recipients.filter((r) => r.status === 'sent').length;
    let failed = 0;
    c = await saveCampaign({ ...c, status: 'sending', stats: { ...c.stats, total, sent } });
    setJob(campaignId, { status: 'running', sent, failed, total });

    // HTML base: renderizado uma vez, com imagens convertidas para cid (as tags {{…}} continuam no HTML)
    const design = { ...c.design, settings: { ...c.design.settings, preheader: c.preheader || c.design.settings.preheader } };
    const baseRendered = await inlineDataImages(renderEmail(design));
    const baseText = designToText(design);
    const rate = Math.max(1, c.ratePerMinute ?? settings.ratePerMinute ?? 20);
    const gap = Math.round(60_000 / rate);

    for (const r of pending) {
      // pausa/cancelamento
      for (;;) {
        const st = useSender.getState().jobs[campaignId]?.status;
        if (st === 'cancelled') { await saveCampaign({ ...c, status: 'cancelled', stats: { ...c.stats, total, sent, failed } }); return; }
        if (st !== 'paused') break;
        await sleep(500);
      }
      setJob(campaignId, { current: r.email });
      const mailto = `mailto:${acc.email}?subject=unsubscribe`;
      const unsubUrl = base ? `${base}/u/${r.token}` : mailto;
      const merge = { nome: r.name || '', email: r.email, empresa: r.empresa ?? '', unsubscribe: unsubUrl };
      let html = applyMerge(baseRendered.html, merge);
      if (base) {
        html = trackLinks(html, base, r.token);
        html = html.replace('</body>', `<img src="${base}/o/${r.token}.gif" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0" /></body>`);
      }
      const headers: Record<string, string> = {
        'List-Unsubscribe': base ? `<${mailto}>, <${unsubUrl}>` : `<${mailto}>`,
        'X-GCP-Campaign': campaignId,
        Precedence: 'bulk',
      };
      if (base) headers['List-Unsubscribe-Post'] = 'List-Unsubscribe=One-Click';
      const subject = applyMerge(r.variant === 'B' && c.subjectB ? c.subjectB : c.subject, merge);
      let res;
      try {
        res = await api.send({ accountId: acc.id, to: [{ email: r.email, name: r.name || undefined }], subject, html, text: applyMerge(baseText, merge), attachments: baseRendered.attachments, headers, saveToSent: false });
      } catch (e) { res = { ok: false, errorDetail: String(e) }; }
      const upd: Recipient = res.ok ? { ...r, status: 'sent', sentAt: new Date().toISOString(), error: undefined } : { ...r, status: 'failed', error: res.errorDetail ?? res.errorCode ?? 'erro' };
      await api.put('campaignRecipients', upd as unknown as { id: string });
      if (res.ok) sent++; else failed++;
      c = await saveCampaign({ ...c, stats: { ...c.stats, total, sent, failed } });
      setJob(campaignId, { sent, failed, total, nextAt: Date.now() + gap });
      // se o servidor recusou por limite, pausa para o usuário decidir
      if (!res.ok && /limit|quota|rate|421|451|452|550 5\.4\.5/i.test(String(res.errorDetail ?? ''))) {
        setJob(campaignId, { status: 'paused' });
        toast(tr('mk.limitPaused', { e: String(res.errorDetail) }), 'error');
      }
      if (r !== pending[pending.length - 1]) await sleep(gap);
    }
    const finalStatus = sent === 0 && failed > 0 ? 'failed' : 'sent';
    await saveCampaign({ ...c, status: finalStatus, sentAt: new Date().toISOString(), stats: { ...c.stats, total, sent, failed } });
    setJob(campaignId, { status: 'done', sent, failed, total, current: undefined });
    toast(tr('mk.doneToast', { name: c.name, sent, failed }), failed ? 'error' : 'success');
  } catch (e) {
    toast(String(e), 'error');
  } finally {
    running.delete(campaignId);
  }
}

export function pauseCampaign(id: string) { setJob(id, { status: 'paused' }); void api.get<Campaign & { id: string }>('campaigns', id).then((c) => c && saveCampaign({ ...(c as Campaign), status: 'paused' })); }
export function resumeCampaign(id: string) { setJob(id, { status: 'running' }); void runCampaign(id); }
export function cancelCampaign(id: string) { setJob(id, { status: 'cancelled' }); }

let schedulerStarted = false;

/** Agenda: inicia campanhas programadas e marca envios interrompidos como pausados. */
export function startCampaignScheduler() {
  if (schedulerStarted) return;
  schedulerStarted = true;
  void (async () => {
    const list = await api.list<Campaign & { id: string }>('campaigns').catch(() => []);
    for (const c of list as Campaign[]) if (c.status === 'sending' && !running.has(c.id)) await saveCampaign({ ...c, status: 'paused' });
  })();
  const tick = async () => {
    const list = (await api.list<Campaign & { id: string }>('campaigns').catch(() => [])) as Campaign[];
    const now = Date.now();
    for (const c of list) if (c.status === 'scheduled' && c.scheduledAt && new Date(c.scheduledAt).getTime() <= now && !running.has(c.id)) void runCampaign(c.id);
  };
  void tick();
  setInterval(() => void tick(), 30_000);
}

/** Lê respostas "unsubscribe/descadastrar" na caixa de entrada e marca contatos como descadastrados. */
export async function processUnsubscribes(): Promise<number> {
  const found = new Set<string>();
  for (const q of ['subject:unsubscribe', 'subject:descadastrar', 'subject:cancelar inscrição', 'subject:darse de baja']) {
    const msgs = await api.query({ folderRole: 'inbox', text: q, limit: 500 }).catch(() => []);
    for (const m of msgs) found.add(m.from.email.toLowerCase());
  }
  return markUnsubscribed([...found]);
}

export async function markUnsubscribed(emails: string[]): Promise<number> {
  if (!emails.length) return 0;
  const set = new Set(emails.map((e) => e.toLowerCase()));
  const contacts = await api.list<Contact>('contacts');
  let n = 0;
  for (const c of contacts) if (set.has(c.email.toLowerCase()) && !c.unsubscribed) { await api.put('contacts', { ...c, unsubscribed: true }); n++; }
  return n;
}

/** Respostas recebidas para a campanha (assunto "Re: …"). */
export async function countReplies(c: Campaign): Promise<number> {
  const words = c.subject.replace(/\{\{[^}]+\}\}/g, '').split(/\s+/).filter((w) => w.length > 3).slice(0, 4);
  if (!words.length) return 0;
  const msgs = await api.query({ folderRole: 'inbox', text: words.map((w) => `subject:${w.toLowerCase()}`).join(' '), limit: 500 }).catch(() => []);
  return msgs.filter((m) => /^(re|res|resp|aw|sv)\s*:/i.test(m.subject.trim())).length;
}

/** Estatísticas do endpoint de rastreamento (opcional). */
export async function fetchTracking(c: Campaign): Promise<Partial<Campaign['stats']> & { unsubscribedTokens?: string[] } | null> {
  const settings = await loadMarketingSettings();
  const base = settings.trackingBase?.replace(/\/+$/, '');
  if (!base) return null;
  const text = await api.httpGet(`${base}/stats/${encodeURIComponent(c.id)}`);
  const j = JSON.parse(text) as { opens?: number; uniqueOpens?: number; clicks?: number; uniqueClicks?: number; unsubscribed?: string[] };
  return { opens: j.opens, uniqueOpens: j.uniqueOpens, clicks: j.clicks, uniqueClicks: j.uniqueClicks, unsubscribes: j.unsubscribed?.length, unsubscribedTokens: j.unsubscribed };
}
