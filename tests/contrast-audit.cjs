// Auditoria de contraste na interface real: para cada texto visível, compara a cor com o fundo efetivo.
// Uso: node tests/contrast-audit.cjs http://localhost:5180 [temas separados por vírgula]
const { chromium } = require('playwright');

const BASE = process.argv[2] || 'http://localhost:1420';
const THEMES = (process.argv[3] || 'gcp,gcp-dark,tokyo-night,catppuccin,dracula,nord,gruvbox,retro-phosphor,retro-amber,retro-synthwave,retro-classic,noir,cyber,catppuccin-latte,solarized-light').split(',');
const VIEWS = [
  ['Caixa de entrada', null],
  ['Neuro Mails', null],
  ['Calendário', null],
  ['Tarefas', null],
  ['WebApps', null],
  ['Contatos', null],
  ['Mail marketing', null],
  ['Modelos', null],
  ['Configurações', null],
  ['Apoie o projeto', null],
];

async function audit(page) {
  return page.evaluate(() => {
    const parse = (c) => {
      const m = c.match(/rgba?\(([^)]+)\)/);
      if (!m) return null;
      const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
      return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
    };
    const lum = ({ r, g, b }) => {
      const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const blend = (top, bottom) => ({ r: top.r * top.a + bottom.r * (1 - top.a), g: top.g * top.a + bottom.g * (1 - top.a), b: top.b * top.a + bottom.b * (1 - top.a), a: 1 });
    const bgOf = (el) => {
      const stack = [];
      for (let e = el; e; e = e.parentElement) {
        const cs = getComputedStyle(e);
        if (cs.backgroundImage && cs.backgroundImage !== 'none' && !cs.backgroundImage.startsWith('radial')) return null; // gradiente/imagem: ignora
        const c = parse(cs.backgroundColor);
        if (c && c.a > 0) { stack.push(c); if (c.a >= 1) break; }
      }
      let acc = { r: 255, g: 255, b: 255, a: 1 };
      for (let i = stack.length - 1; i >= 0; i--) acc = blend(stack[i], acc);
      return acc;
    };
    const issues = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const seen = new Set();
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!node.textContent.trim()) continue;
      const el = node.parentElement;
      if (!el || seen.has(el)) continue;
      seen.add(el);
      if (el.closest('iframe, svg, .msg-body, .canvas-email, [data-email-canvas], .email-canvas, .tp-swatch, .sup-qr, option')) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2 || rect.bottom < 0 || rect.top > innerHeight) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || Number(cs.opacity) < 0.3) continue;
      const fg = parse(cs.color);
      const bg = bgOf(el);
      if (!fg || !bg) continue;
      const fgb = fg.a < 1 ? blend(fg, bg) : fg;
      const [a, b] = [lum(fgb), lum(bg)];
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      const size = parseFloat(cs.fontSize);
      const bold = Number(cs.fontWeight) >= 700;
      const min = size >= 24 || (size >= 18.6 && bold) ? 3 : 4.5;
      if (ratio < min - 0.05) issues.push({ text: node.textContent.trim().slice(0, 40), ratio: Math.round(ratio * 100) / 100, cls: el.className && typeof el.className === 'string' ? el.className.slice(0, 50) : el.tagName });
    }
    return issues;
  });
}

(async () => {
  const browser = await chromium.launch();
  let total = 0;
  for (const theme of THEMES) {
    const page = await browser.newPage({ viewport: { width: 1360, height: 860 } });
    await page.addInitScript((t) => localStorage.setItem('gcp-mock:settings', JSON.stringify([{ id: 'app', onboarded: true, theme: t, lang: 'pt' }])), theme);
    await page.goto(BASE);
    await page.waitForTimeout(700);
    for (const [label] of VIEWS) {
      try {
        if (label === 'Caixa de entrada') { await page.click('.sb-item:has-text("Caixa de entrada")'); await page.waitForTimeout(300); await page.click('.mrow >> nth=0'); }
        else await page.click(`.sb-item:has-text("${label}")`);
        await page.waitForTimeout(600);
        const issues = await audit(page);
        if (issues.length) {
          total += issues.length;
          console.log(`✗ ${theme} · ${label}: ${issues.length}`);
          for (const i of issues.slice(0, 6)) console.log(`    ${i.ratio}:1  "${i.text}"  (${i.cls})`);
        }
      } catch (e) { console.log(`! ${theme} · ${label}: ${e.message.split('\n')[0]}`); }
    }
    await page.close();
  }
  await browser.close();
  console.log(total ? `\n${total} textos com contraste insuficiente.` : '\nContraste OK em todas as telas e temas verificados.');
  process.exit(total ? 1 : 0);
})();
