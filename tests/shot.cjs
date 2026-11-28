// Uso: node tests/shot.cjs <url> <out.png> <largura> <altura> '<settings json>' [ações js]
const { chromium } = require('playwright');
(async () => {
  const [url, out, w, h, settings, script] = process.argv.slice(2);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: +w, height: +h } });
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text()); });
  await page.addInitScript((s) => { if (s) localStorage.setItem('gcp-mock:settings', s); }, settings || '');
  await page.goto(url);
  await page.waitForTimeout(900);
  if (script) { await eval(`(async () => { ${script} })()`); await page.waitForTimeout(700); }
  await page.screenshot({ path: out });
  await browser.close();
})();
