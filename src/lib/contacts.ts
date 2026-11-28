import type { Contact, Segment, SegmentRule } from './types';

function ruleMatch(c: Contact, r: SegmentRule): boolean {
  const v = r.value.trim().toLowerCase();
  const field = (): string[] => {
    switch (r.field) {
      case 'tag': return c.tags.map((t) => t.toLowerCase());
      case 'domain': return [c.email.split('@')[1]?.toLowerCase() ?? ''];
      case 'email': return [c.email.toLowerCase()];
      case 'name': return [c.name.toLowerCase()];
      case 'org': return [(c.org ?? '').toLowerCase()];
    }
  };
  const vals = field();
  const hit = r.op === 'equals' ? vals.some((x) => x === v) : vals.some((x) => x.includes(v));
  return r.op === 'notContains' ? !vals.some((x) => x.includes(v)) : hit;
}

/** Contatos de um segmento (regras + membros fixos), excluindo descadastrados. */
export function segmentMembers(segment: Segment, contacts: Contact[]): Contact[] {
  const fixed = new Set(segment.contactIds ?? []);
  return contacts.filter((c) => {
    if (c.unsubscribed) return false;
    if (fixed.has(c.id)) return true;
    if (!segment.rules.length) return false;
    return segment.matchAll ? segment.rules.every((r) => ruleMatch(c, r)) : segment.rules.some((r) => ruleMatch(c, r));
  });
}

/** Interpreta "Nome <email>, outro@x.com; ..." */
export function parseAddressList(input: string): { name?: string; email: string }[] {
  return input.split(/[,;\n]/).map((part) => {
    const p = part.trim();
    if (!p) return null;
    const m = p.match(/^(.*)<([^>]+)>$/);
    if (m) return { name: m[1].trim().replace(/^"|"$/g, '') || undefined, email: m[2].trim() };
    return { email: p };
  }).filter((x): x is { name?: string; email: string } => !!x && /.+@.+\..+/.test(x.email));
}

export function formatAddress(a: { name?: string; email: string }): string {
  return a.name ? `${a.name} <${a.email}>` : a.email;
}
