// Gera as capturas de docs/screenshots a partir do modo demonstração (dados fictícios), no tema padrão.
// Uso: npm run build && npx vite preview --port 4173 & node tests/docs-shots.cjs http://localhost:4173
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://localhost:4173';
const THEME = process.argv[3] || 'gcp';
const day = (d, h = 10) => { const x = new Date(); x.setDate(x.getDate() + d); x.setHours(h, 0, 0, 0); return x.toISOString(); };
const now = new Date().toISOString();
const TASKS = [
  { id: 'list-default', kind: 'list', name: 'Projetos culturais', order: 0 },
  { id: 'list-2', kind: 'list', name: 'Captação', order: 1, color: '#16a34a' },
  ...[
    ['Enviar proposta ao edital Rumos', 'list-default', 'doing', 1, true, 'Revisar orçamento e contrapartida'],
    ['Montar cronograma da oficina de teatro', 'list-default', 'todo', 2, false, ''],
    ['Fechar ficha técnica do espetáculo', 'list-default', 'done', -1, false, ''],
    ['Reunião com patrocinador — cota Ouro', 'list-2', 'todo', 0, true, 'Levar apresentação e plano de mídia'],
    ['Prestação de contas — Festival de Inverno', 'list-2', 'doing', 4, false, ''],
    ['Atualizar portfólio do coletivo', 'list-default', 'todo', 6, false, ''],
  ].map(([title, listId, status, d, starred, notes], i) => ({ id: `t${i}`, kind: 'task', listId, title, notes, status, done: status === 'done', starred, due: day(d, 9 + i), order: i, createdAt: now })),
];

const at = (d, h, m = 0) => { const x = new Date(); x.setDate(x.getDate() + d); x.setHours(h, m, 0, 0); return x.toISOString(); };
const EVENTS = [
  ['Reunião com a Fundação Arte', 0, 10, 11, '#5e3feb', 'https://meet.google.com/abc-defg-hij'],
  ['Ensaio geral — Festival de Inverno', 1, 14, 18, '#16a34a'],
  ['Prazo: Edital Rumos 2027', 3, 9, 10, '#dc2626'],
  ['Oficina de teatro (turma A)', 5, 19, 21, '#0ea5e9'],
  ['Prestação de contas LEIC', 8, 15, 16, '#f59e0b'],
  ['Sarau no centro cultural', -2, 20, 22, '#c026d3'],
  ['Visita técnica ao espaço', -5, 9, 11, '#16a34a'],
  ['Call com patrocinador', 10, 11, 12, '#5e3feb', 'https://zoom.us/j/123456789'],
].map(([title, d, h1, h2, color, url], i) => ({ id: `e${i}`, uid: `e${i}@demo`, calendarId: 'local', title, start: at(d, h1), end: at(d, h2), allDay: false, attendees: [], reminders: [], color, url }));
const shots = [
  ['caixa', async (p) => { await p.click('.mrow >> nth=0'); }],
  ['neuro', async (p) => { await p.click('.mrow >> nth=0'); await p.waitForTimeout(700); await p.click('[aria-label="Enviar ao Neuro Mails"] >> nth=0').catch(() => {}); await p.waitForTimeout(400); await p.click('.sb-item:has-text("Neuro Mails")'); await p.waitForTimeout(1600); await p.click('button:has-text("Criar sinapse") >> nth=0').catch(() => {}); await p.waitForTimeout(700); await p.click('.modal button.btn-primary').catch(() => {}); await p.waitForTimeout(1200); await p.mouse.click(1100, 1000); await p.keyboard.press('f'); }],
  ['editor', async (p) => { await p.click('.sb-compose'); await p.waitForTimeout(800); await p.click('[aria-label="Maximizar"]').catch(() => {}); await p.waitForTimeout(400); await p.fill('.rcpt-input >> nth=0', 'marina.costa@fundacaoarte.org.br'); await p.keyboard.press('Enter'); await p.click('.cmp-row input >> nth=0').catch(() => {}); await p.keyboard.type('Cronograma atualizado — Edital Rumos 2027'); await p.click('[contenteditable=true]'); await p.waitForTimeout(300); await p.keyboard.type('Olá, Marina!'); await p.keyboard.press('Enter'); await p.keyboard.type('Segue o cronograma com as oficinas gratuitas incluídas como contrapartida.'); await p.keyboard.press('Enter'); await p.keyboard.type('/'); }],
  ['busca', async (p) => { await p.click('[aria-label*="avançada"], [title*="avançada"]').catch(() => {}); await p.waitForTimeout(500); await p.click('.adv-head strong'); await p.click('.adv-chip:has-text("Últimos 30 dias")').catch(() => {}); await p.click('.adv-chip:has-text("Com anexo")').catch(() => {}); }],
  ['templates', async (p) => { await p.click('.sb-item:has-text("Modelos")'); await p.waitForTimeout(1200); }],
  ['construtor', async (p) => { await p.click('.sb-item:has-text("Modelos")'); await p.waitForTimeout(1000); await p.click('.mk-card >> nth=0').catch(() => {}); await p.waitForTimeout(1500); }],
  ['campanhas', async (p) => { await p.click('.sb-item:has-text("Mail marketing")'); await p.waitForTimeout(400); await p.click('button:has-text("Nova campanha") >> nth=0'); await p.waitForTimeout(800); }],
  ['tarefas', async (p) => { await p.click('.sb-item:has-text("Tarefas")'); await p.waitForTimeout(500); await p.click('button:has-text("Kanban")'); }],
  ['calendario', async (p) => { await p.click('.sb-item:has-text("Calendário")'); await p.waitForTimeout(400); await p.click('button:has-text("Semana")'); }],
  ['contatos', async (p) => { await p.click('.sb-item:has-text("Contatos")'); await p.waitForTimeout(400); await p.click('.ct-row >> nth=0').catch(() => {}); await p.waitForTimeout(300); await p.click('.toast button').catch(() => {}); await p.waitForTimeout(300); await p.click('.toast button').catch(() => {}); }],
  ['webapps', async (p) => { await p.click('.wa-dock-btn[aria-label="WhatsApp Web"]'); await p.waitForTimeout(400); await p.click('.sb-item:has-text("WebApps")'); }],
  ['temas', async (p) => { await p.click('.sb-item:has-text("Configurações")'); await p.waitForTimeout(300); await p.click('.settings-nav-item >> nth=1'); }],
  ['conta', null],
  // Temas escuros
  ['escuro-caixa', async (p) => { await p.click('.mrow >> nth=0'); }, { theme: 'gcp-dark' }],
  ['escuro-neuro', async (p) => { await p.click('.mrow >> nth=0'); await p.waitForTimeout(700); await p.click('[aria-label="Enviar ao Neuro Mails"] >> nth=0').catch(() => {}); await p.waitForTimeout(400); await p.click('.sb-item:has-text("Neuro Mails")'); await p.waitForTimeout(1600); await p.click('button:has-text("Criar sinapse") >> nth=0').catch(() => {}); await p.waitForTimeout(700); await p.click('.modal button.btn-primary').catch(() => {}); await p.waitForTimeout(1200); await p.mouse.click(1100, 1000); await p.keyboard.press('f'); }, { theme: 'tokyo-night' }],
  ['escuro-tarefas', async (p) => { await p.click('.sb-item:has-text("Tarefas")'); await p.waitForTimeout(500); await p.click('button:has-text("Tabela")'); }, { theme: 'catppuccin' }],
  // Android (celular)
  ['android/01-caixa', null, { mobile: true, act: async () => {} }],
  ['android/02-leitor', null, { mobile: true, act: async (p) => { await p.click('.mrow >> nth=0'); } }],
  ['android/03-editor', null, { mobile: true, act: async (p) => { await p.click('.topbar-menu'); await p.waitForTimeout(400); await p.click('.sb-compose'); await p.waitForTimeout(800); await p.click('[contenteditable=true]').catch(() => {}); await p.keyboard.type('Olá, Marina! Segue o cronograma atualizado.'); } }],
  ['android/04-tarefas', null, { mobile: true, act: async (p) => { await p.evaluate(() => { const s = window.__gcpStore; }); await p.click('[aria-label="Menu"], .topbar-menu').catch(() => {}); await p.waitForTimeout(400); await p.click('.sb-item:has-text("Tarefas")').catch(() => {}); } }],
  ['android/05-calendario', null, { mobile: true, act: async (p) => { await p.click('[aria-label="Menu"], .topbar-menu').catch(() => {}); await p.waitForTimeout(400); await p.click('.sb-item:has-text("Calendário")').catch(() => {}); await p.waitForTimeout(400); await p.click('button:has-text("Agenda")').catch(() => {}); } }],
  ['android/06-contatos', null, { mobile: true, act: async (p) => { await p.click('.topbar-menu'); await p.waitForTimeout(400); await p.click('.sb-item:has-text("Contatos")'); await p.waitForTimeout(500); await p.addStyleTag({ content: '.toasts{display:none!important}' }); } }],
];

(async () => {
  const only = process.argv[4]?.split(',');
  const b = await chromium.launch();
  for (const [name, act0, opt = {}] of shots) {
    if (only && !only.includes(name)) continue;
    const act = act0 ?? opt.act ?? null;
    const p = await b.newPage(opt.mobile ? { viewport: { width: 400, height: 860 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    p.on('pageerror', (e) => console.log(name, 'PAGEERROR', e.message));
    await p.addInitScript(([t, ob, tasks, events]) => {
      localStorage.setItem('gcp-mock:settings', JSON.stringify([{ id: 'app', onboarded: ob, theme: t, lang: 'pt' }]));
      localStorage.setItem('gcp-mock:tasks', JSON.stringify(tasks));
      localStorage.setItem('gcp-mock:events', JSON.stringify(events));
    }, [opt.theme ?? THEME, name !== 'conta', TASKS, EVENTS]);
    await p.goto(BASE); await p.waitForTimeout(1000);
    if (act) await act(p);
    else if (name === 'conta') { await p.click('text=Contas'); await p.waitForTimeout(300); await p.click('.provider-card >> nth=0'); await p.fill('input[type=email]', 'ana.demo@gmail.com'); await p.fill('input[type=password]', 'errada'); await p.click('button[type=submit]'); await p.waitForTimeout(1500); }
    await p.waitForTimeout(1000);
    await p.addStyleTag({ content: '.toasts{display:none!important}' });
    await p.screenshot({ path: `docs/screenshots/${name}.png` });
    console.log('ok', name);
    await p.close();
  }
  await b.close();
})();
