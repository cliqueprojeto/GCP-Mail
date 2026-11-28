// Gera as capturas de docs/screenshots a partir do modo demonstração. Uso: node tests/docs-shots.cjs http://localhost:1420
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://localhost:1420';
const shots = [
  ['caixa', 'gcp', async (p) => { await p.click('.mrow >> nth=0'); }],
  ['neuro', 'tokyo-night', async (p) => { await p.click('.mrow >> nth=0'); await p.waitForTimeout(800); await p.click('[aria-label="Enviar ao Neuro Mails"] >> nth=0'); await p.waitForTimeout(1200); await p.keyboard.press('f'); }],
  ['templates', 'gcp-dark', async (p) => { await p.click('.sb-item:has-text("Modelos")'); }],
  ['temas', 'catppuccin', async (p) => { await p.click('.sb-item:has-text("Configurações")'); await p.waitForTimeout(300); await p.click('.settings-nav-item >> nth=1'); }],
  ['editor', 'gcp', async (p) => { await p.click('.sb-compose'); await p.waitForTimeout(800); await p.waitForSelector('[contenteditable=true]'); await p.click('[contenteditable=true]'); await p.keyboard.type('Olá, Marina!'); await p.keyboard.press('Enter'); await p.keyboard.type('/'); }],
  ['conta', 'gcp-dark', null],
];
(async () => {
  const b = await chromium.launch();
  for (const [name, theme, act] of shots) {
    const p = await b.newPage({ viewport: { width: 1360, height: 860 }, deviceScaleFactor: 2 });
    await p.addInitScript(([t, ob]) => localStorage.setItem('gcp-mock:settings', JSON.stringify([{ id: 'app', onboarded: ob, theme: t, lang: 'pt' }])), [theme, name !== 'conta']);
    await p.goto(BASE); await p.waitForTimeout(900);
    if (act) await act(p);
    else { await p.click('text=Contas'); await p.waitForTimeout(300); await p.click('.provider-card >> nth=0'); await p.fill('input[type=email]', 'bruno@gmail.com'); await p.fill('input[type=password]', 'errada'); await p.click('button[type=submit]'); await p.waitForTimeout(1500); }
    await p.waitForTimeout(900);
    await p.screenshot({ path: `docs/screenshots/${name}.png` });
    await p.close();
  }
  await b.close();
})();
