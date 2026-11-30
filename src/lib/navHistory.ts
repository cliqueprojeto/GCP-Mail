// Histórico de navegação do app: cada troca de tela, pasta ou e-mail aberto vira um passo do histórico.
// Assim o gesto/botão "voltar" do Android e os botões voltar/avançar do mouse funcionam dentro do app.
import { useApp } from '../store/app';

interface Snap { view: string; mailbox: unknown; selectedId: string | null; composer: boolean }

let started = false;
let applying = false;
let lastKey = '';

const snap = (): Snap => {
  const s = useApp.getState();
  return { view: s.view, mailbox: s.mailbox, selectedId: s.selectedId, composer: !!s.composer };
};
const keyOf = (x: Snap) => JSON.stringify(x);

export function startNavHistory() {
  if (started || typeof window === 'undefined') return;
  started = true;
  const first = snap();
  lastKey = keyOf(first);
  try { history.replaceState({ gcp: first }, ''); } catch { /* sem histórico */ }

  useApp.subscribe(() => {
    if (applying) return;
    const s = snap();
    const k = keyOf(s);
    if (k === lastKey) return;
    lastKey = k;
    try { history.pushState({ gcp: s }, ''); } catch { /* ignora */ }
  });

  window.addEventListener('popstate', (e) => {
    const target = (e.state as { gcp?: Snap } | null)?.gcp;
    if (!target) return;
    applying = true;
    const cur = useApp.getState();
    const patch: Record<string, unknown> = { view: target.view, mailbox: target.mailbox, selectedId: target.selectedId };
    // voltar fecha o editor aberto; avançar não o reabre (o rascunho continua salvo)
    if (!target.composer && cur.composer) patch.composer = null;
    useApp.setState(patch as Partial<ReturnType<typeof useApp.getState>>);
    lastKey = keyOf(snap());
    applying = false;
  });
}

export const navBack = () => { try { history.back(); } catch { /* ignora */ } };
export const navForward = () => { try { history.forward(); } catch { /* ignora */ } };
