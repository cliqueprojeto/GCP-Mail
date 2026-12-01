import { api } from './api';
import type { Rule } from './types';
import { useApp } from '../store/app';

export async function ruleDestinations() {
  const s = useApp.getState();
  const folders = (await Promise.all(s.accounts.filter((a) => a.incomingProtocol === 'imap').map(async (account) =>
    (await api.folders(account.id).catch(() => [])).filter((f) => f.role === 'other' || f.role === 'archive')
      .map((f) => ({ accountId: account.id, email: account.email, path: f.path, name: f.name }))))).flat();
  return {
    tags: s.tags.map(({ id, name }) => ({ id, name })),
    categories: s.categories.map(({ id, name }) => ({ id, name })),
    folders,
  };
}

export async function assistantRule(a: Record<string, unknown>): Promise<Rule | undefined> {
  if (typeof a.name !== 'string' || !a.name.trim() || !Array.isArray(a.conditions) || !Array.isArray(a.actions) ||
      !a.conditions.length || a.conditions.length > 12 || !a.actions.length || a.actions.length > 8) return;
  const dest = await ruleDestinations();
  const conditions: Rule['conditions'] = [];
  for (const c of a.conditions) {
    if (!c || !['from', 'domain', 'subject', 'to', 'body'].includes(c.field) || !['contains', 'equals', 'startsWith'].includes(c.op) || typeof c.value !== 'string' || !c.value.trim() || c.value.length > 500) return;
    conditions.push({ field: c.field, op: c.op, value: c.value.trim() });
  }
  const actions: Rule['actions'] = [];
  for (const x of a.actions) {
    if (!x) return;
    if (x.type === 'folder') {
      if (actions.some((act) => act.type === 'folder') || !dest.folders.some((f) => f.accountId === x.accountId && f.path === x.value)) return;
      actions.push({ type: 'folder', value: x.value, accountId: x.accountId });
    } else if (x.type === 'tag' || x.type === 'category') {
      if (!(x.type === 'tag' ? dest.tags : dest.categories).some((item) => item.id === x.value)) return;
      actions.push({ type: x.type, value: x.value });
    } else if (x.type === 'star' || x.type === 'read' || x.type === 'archive') {
      actions.push({ type: x.type });
    } else return;
  }
  return { id: `rule-${crypto.randomUUID()}`, name: a.name.trim().slice(0, 140), enabled: true, matchAll: a.matchAll !== false, conditions, actions };
}
