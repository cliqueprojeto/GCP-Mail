import type { EmailDesign } from '../../lib/blocks/model';
import { api } from '../../lib/api';
import { segmentMembers } from '../../lib/contacts';
import type { Contact, Segment } from '../../lib/types';

export type CampaignStatus = 'draft' | 'scheduled' | 'sending' | 'sent' | 'paused' | 'failed' | 'cancelled';

export interface CampaignStats {
  total: number;
  sent: number;
  failed: number;
  opens?: number;
  uniqueOpens?: number;
  clicks?: number;
  uniqueClicks?: number;
  unsubscribes?: number;
  replies?: number;
}

export interface Campaign {
  id: string;
  name: string;
  goal?: string;
  status: CampaignStatus;
  accountId: string;
  subject: string;
  subjectB?: string;
  abSplit?: number; // % que recebe o assunto B
  preheader: string;
  segmentIds: string[];
  tagFilters: string[];
  extraEmails?: string; // endereços avulsos
  design: EmailDesign;
  html: string;
  scheduledAt?: string;
  createdAt: string;
  updatedAt?: string;
  sentAt?: string;
  ratePerMinute?: number;
  stats: CampaignStats;
  lastError?: string;
}

export interface Recipient {
  id: string; // `${campaignId}:${email}`
  campaignId: string;
  email: string;
  name: string;
  empresa?: string;
  status: 'pending' | 'sent' | 'failed';
  variant?: 'A' | 'B';
  error?: string;
  sentAt?: string;
  token: string;
}

export interface MarketingSettings {
  id: 'marketing';
  trackingBase?: string;
  ratePerMinute: number;
  defaultAccountId?: string;
}

export const DEFAULT_MK: MarketingSettings = { id: 'marketing', ratePerMinute: 20 };

export async function loadMarketingSettings(): Promise<MarketingSettings> {
  const s = await api.get<MarketingSettings>('settings', 'marketing').catch(() => null);
  return { ...DEFAULT_MK, ...(s ?? {}) };
}

export const token = () => Array.from(crypto.getRandomValues(new Uint8Array(12))).map((b) => b.toString(16).padStart(2, '0')).join('');

/** Público final da campanha: segmentos + tags + endereços avulsos, sem duplicados e sem descadastrados. */
export function resolveAudience(c: Pick<Campaign, 'segmentIds' | 'tagFilters' | 'extraEmails'>, contacts: Contact[], segments: Segment[]): { email: string; name: string; empresa?: string }[] {
  const out = new Map<string, { email: string; name: string; empresa?: string }>();
  const blocked = new Set(contacts.filter((x) => x.unsubscribed).map((x) => x.email.toLowerCase()));
  const add = (email: string, name = '', empresa?: string) => {
    const e = email.trim().toLowerCase();
    if (!/.+@.+\..+/.test(e) || blocked.has(e) || out.has(e)) return;
    out.set(e, { email: e, name, empresa });
  };
  for (const id of c.segmentIds) {
    const seg = segments.find((s) => s.id === id);
    if (seg) for (const m of segmentMembers(seg, contacts)) add(m.email, m.name, m.org);
  }
  if (c.tagFilters.length) {
    const tags = c.tagFilters.map((t) => t.toLowerCase());
    for (const m of contacts) if (!m.unsubscribed && m.tags.some((t) => tags.includes(t.toLowerCase()))) add(m.email, m.name, m.org);
  }
  for (const part of (c.extraEmails ?? '').split(/[,;\n]/)) {
    const m = part.trim().match(/^(.*)<([^>]+)>$/);
    if (m) add(m[2], m[1].trim().replace(/^"|"$/g, ''));
    else if (part.trim()) add(part.trim());
  }
  return [...out.values()];
}

export const STATUS_TONE: Record<CampaignStatus, 'neutral' | 'accent' | 'danger' | 'success' | 'warning'> = {
  draft: 'neutral', scheduled: 'accent', sending: 'warning', sent: 'success', paused: 'warning', failed: 'danger', cancelled: 'neutral',
};
