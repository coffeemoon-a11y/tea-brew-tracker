// Accessibility: axe on every screen, in light and dark and in English and Chinese, and the layout at twice the text size.
// node test/access.js     A tool finds only part of what matters: it cannot say whether the app makes sense when heard.
const pw = require('playwright'), http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const ROOT = path.join(__dirname, '..'), TYPE = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'), problems = new Map();
const server = http.createServer((q, r) => {
  const f = path.join(ROOT, path.normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/[\\/]$/, '/index.html'));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': TYPE[path.extname(f).slice(1)] || 'text/plain' }).end(fs.readFileSync(f));
});
const add = (key, where) => problems.set(key, [...(problems.get(key) || []), where]);
async function walk(p, see) {
  const tab = n => p.click(`nav button:nth-child(${n})`), star = n => p.click(`#stars button:nth-child(${n})`);
  await see('brew'); await star(2); await p.fill('#note', 'bitter 苦'); await see('question'); await p.click('.ask button'); await p.click('#waters button:nth-child(3)'); await p.click('#save'); await see('message');
  await star(5); await p.click('#save'); await p.click('#go'); await see('timer'); await p.click('#go');
  await p.click('#offer .chips button:nth-child(2)'); await see('test offer'); await p.click('#offer .start'); await see('test started'); for (const n of [5, 4, 4, 5]) { await star(n); await p.click('#save'); } await see('test finished');
  await tab(1); await p.click('#wherebuy'); await see('shops');
  await tab(2); await see('results'); await p.click('#log .entry button >> nth=0'); await see('share'); await p.click('#sharedrop'); await p.click('#sample'); await p.click('#opened button >> nth=1'); await see('cards');
  await tab(4); await p.fill('#newname', 'My green tea with a rather long name to show how it wraps'); await p.selectOption('#newtype', 'green'); await p.click('#addtea'); await tab(4); await p.click('#wipe'); await see('settings');
}
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${server.address().port}/`, browser = await pw.chromium.launch();
  const run = async (name, opts, before, see) => { const c = await browser.newContext({ viewport: { width: 360, height: 700 }, serviceWorkers: 'block', bypassCSP: true, reducedMotion: 'reduce', ...opts }), p = await c.newPage(); p.setDefaultTimeout(8000); await p.goto(url); await p.waitForSelector('.num'); await before?.(p); await walk(p, at => see(p, `${name}, ${at}`)); await c.close(); };
  const audit = async (p, at) => {
    await p.evaluate(axe); const r = await p.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
    for (const v of r.violations) for (const n of v.nodes) add(`${v.id}: ${n.target} ${(n.any[0] || n.all[0] || n.none[0])?.message || ''}`.slice(0, 260), at);
  };
  // Text cut off or running off the side when the person's browser text is twice the usual size.
  const fits = async (p, at) => {
    for (const x of await p.evaluate(() => [...(document.documentElement.scrollWidth > innerWidth ? ['page wider than the screen'] : []), ...[...document.querySelectorAll('body *')].filter(e => e.checkVisibility() && !e.closest('svg,select,.unseen') && !['TEXTAREA', 'INPUT'].includes(e.tagName) && (e.scrollWidth > e.clientWidth + 2 && e.clientWidth && getComputedStyle(e).display !== 'inline')).map(e => 'cut off: ' + e.tagName + (e.id && '#' + e.id) + ' ' + e.textContent.trim().slice(0, 30))])) add(x, at);
    for (const x of await p.evaluate(() => {
      const own = [...document.querySelectorAll('header *, main *')].filter(e => e.checkVisibility() && !e.closest('svg,select,.unseen') && [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())), box = own.map(e => e.getBoundingClientRect()), out = [];
      own.forEach((a, i) => own.forEach((b, j) => { const A = box[i], B = box[j]; if (j > i && !a.contains(b) && Math.min(A.right, B.right) - Math.max(A.left, B.left) > 3 && Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top) > 3) out.push('overlap: ' + a.textContent.trim().slice(0, 30) + ' / ' + b.textContent.trim().slice(0, 30)); }));
      return out;
    })) add(x, at);
  };
  const big = async p => { await p.addStyleTag({ content: 'html{font-size:200%!important}' }); };
  await Promise.all([run('light', { colorScheme: 'light' }, null, audit), run('dark', { colorScheme: 'dark' }, null, audit), run('Chinese', { locale: 'zh-HK' }, null, audit), run('double text', {}, big, fits), run('double text, Chinese', { locale: 'zh-HK' }, big, fits), run('320 wide', { viewport: { width: 320, height: 600 } }, null, fits),
    ...['privacy.html', 'privacy-zh-hant.html'].map(async f => { const c = await browser.newContext({ bypassCSP: true }), p = await c.newPage(); await p.goto(url + f); await audit(p, f); await c.close(); })]);
  await browser.close(); server.close();
  for (const [k, at] of problems) console.log('FAIL ' + k + '\n     ' + [...new Set(at)].join('; '));
  console.log(problems.size ? problems.size + ' problems' : 'No problems found'); process.exit(problems.size ? 1 : 0);
})();
