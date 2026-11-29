// Armazenamento no Google Cloud Firestore (cota gratuita diária) para o servidor de rastreamento no Cloud Run.
//
// Coleções: workspaces/{ws} · campaigns/{ws~cid} · events/{auto} · meta/{key}
// Todas as consultas usam só igualdades (índices automáticos do Firestore): nenhum índice composto é necessário.
import { Firestore, FieldValue } from '@google-cloud/firestore';

export function firestoreStore(db = new Firestore({ ignoreUndefinedProperties: true })) {
  const ws = (id) => db.collection('workspaces').doc(id);
  const cmp = (w, c) => db.collection('campaigns').doc(`${w}~${c}`);
  const events = db.collection('events');
  const meta = (k) => db.collection('meta').doc(k.replace(/\//g, '_'));
  const data = async (ref) => { const s = await ref.get(); return s.exists ? s.data() : null; };

  async function deleteQuery(query) {
    for (;;) {
      const snap = await query.limit(400).get();
      if (snap.empty) return;
      const batch = db.batch();
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      if (snap.size < 400) return;
    }
  }

  return {
    name: 'google-firestore',
    async init() {},
    getWorkspace: (id) => data(ws(id)),
    resetDay: (id, day) => ws(id).update({ day, day_events: 0, day_campaigns: 0 }),
    increment: (id, col) => ws(id).update({ [col === 'day_events' ? 'day_events' : 'day_campaigns']: FieldValue.increment(1) }),
    createWorkspace: (w) => ws(w.id).create({ secret_hash: w.secret_hash, created_at: w.created_at, day: w.day, day_events: 0, day_campaigns: 0 }),
    getCampaign: (w, c) => data(cmp(w, c)),
    async upsertCampaign(w, c, links, at) {
      const ref = cmp(w, c);
      const cur = await data(ref);
      await ref.set({ ws: w, id: c, links, created_at: cur?.created_at ?? at });
    },
    async deleteCampaign(w, c) {
      await deleteQuery(events.where('ws', '==', w).where('campaign', '==', c));
      await cmp(w, c).delete();
    },
    insertEvent: (e) => events.add({ ws: e.ws, campaign: e.campaign, token: e.token, type: e.type, link: e.link ?? null, at: e.at }),
    async hasRecentOpen(token, since) {
      const snap = await events.where('token', '==', token).where('type', '==', 'open').get();
      return snap.docs.some((d) => d.get('at') > since);
    },
    async hasUnsub(token) {
      return !(await events.where('token', '==', token).where('type', '==', 'unsub').limit(1).get()).empty;
    },
    async listEvents(w, c) {
      const snap = await events.where('ws', '==', w).where('campaign', '==', c).get();
      return snap.docs.map((d) => ({ token: d.get('token'), type: d.get('type'), link: d.get('link') }));
    },
    async listUnsubs(w, since) {
      const snap = await events.where('ws', '==', w).where('type', '==', 'unsub').get();
      return snap.docs.map((d) => ({ token: d.get('token'), campaign: d.get('campaign'), at: d.get('at') }))
        .filter((r) => r.at > since).sort((a, b) => a.at - b.at).slice(0, 5000);
    },
    getMeta: async (k) => (await data(meta(k)))?.value ?? null,
    setMeta: (k, value) => meta(k).set({ value }),
    async cleanup(cutoff, oldRegKey) {
      await deleteQuery(events.where('at', '<', cutoff));
      const old = await db.collection('campaigns').where('created_at', '<', cutoff).get();
      for (const d of old.docs) {
        const any = await events.where('ws', '==', d.get('ws')).where('campaign', '==', d.get('id')).limit(1).get();
        if (any.empty) await d.ref.delete();
      }
      const regs = await db.collection('meta').get();
      for (const d of regs.docs) if (d.id.startsWith('reg:') && d.id < oldRegKey) await d.ref.delete();
    },
  };
}
