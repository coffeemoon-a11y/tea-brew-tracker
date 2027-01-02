// Uses the app as a person would, at phone sizes, in Chrome's and Safari's engines. Starts its own server.
// node test/browser.js            both engines      node test/browser.js chromium     one engine
const pw = require('playwright'), A = require('node:assert'), http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const ROOT = path.join(__dirname, '..'), TYPE = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
// The real security headers, so a rule that breaks the app fails here first.
const HEAD = Object.fromEntries(fs.readFileSync(path.join(ROOT, '_headers'), 'utf8').split('\n').filter(l => /^\s+\S/.test(l)).map(l => l.trim().split(/:\s*(.*)/).slice(0, 2)));
const server = http.createServer((q, r) => {
  const f = path.join(ROOT, path.normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/[\\/]$/, '/index.html'));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.writeHead(404).end();
  r.writeHead(200, { ...HEAD, 'content-type': TYPE[path.extname(f).slice(1)] || 'text/plain' }).end(fs.readFileSync(f));
});
const small = { viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true };
const SCREENS = { chromium: { pixel: pw.devices['Pixel 7'], small, wide: { viewport: { width: 1100, height: 800 } } }, webkit: { iphone: pw.devices['iPhone 14'], iphoneSE: pw.devices['iPhone SE'] } };
const AMAZON = 'https://www.amazon.co.uk/Taiwan-Master-Oolong-Loose-Vintage/dp/B08V58D849/ref=sr_1_5_sspa?crid=3MRZ&keywords=oolong%2Btea&sr=8-5-spons&th=1';

const CHECKS = {
  async 'comments ask before they count'(p, h) {
    await h.water(3); await h.star(2); await p.fill('#note', '苦涩味很重'); A.equal(await p.locator('.ask').count(), 2);
    await p.click('#save'); await p.click('#save'); A.deepEqual((await h.saved()).brews.at(-1).tastes, []);
    await h.star(2); await p.fill('#note', 'bitter'); await p.click('.ask button:nth-child(3)'); A.equal(await p.locator('.ask').count(), 0);
    await p.fill('#note', ''); await h.star(2); await p.click('#tastes button:first-child'); await p.fill('#note', 'very weak'); await p.click('.ask button:nth-child(2)');
    A.equal(await p.locator('#tastes [aria-pressed=true]').innerText(), 'Weak'); await p.click('#save'); A.deepEqual((await h.saved()).brews.at(-1).tastes, ['weak']);
  },
  async 'a brew is saved with the right tea and water'(p, h) {
    A.equal(await p.locator('#waters [aria-pressed=true]').count(), 0); await h.star(4); await p.click('#save'); A.match(await h.toast(), /water first/);
    await h.water(1); await p.fill('#note', 'lovely'); await p.selectOption('#tea', 'longjing'); A.equal(await p.inputValue('#note'), '');
    await p.selectOption('#tea', 'da-hong-pao'); A.equal(await p.inputValue('#note'), 'lovely'); await p.click('#save');
    A.deepEqual((await h.saved()).brews.map(b => [b.tea, b.note, b.water]), [['da-hong-pao', 'lovely', 'soft']]);
    await p.reload(); await h.tab(2); A.equal(await p.locator('#log .entry').count(), 1); await h.fits();
    await p.click('#log .entry button:text("Delete")'); A.equal(await p.locator('#log .entry').count(), 0); await p.click('#undo'); A.equal(await p.locator('#log .entry').count(), 1);
  },
  async 'the timer survives a pot change, and counts steeps'(p, h) {
    await p.click('[data-b="sec-1"]'); await p.click('#go'); await p.click('#pots button:nth-child(6)'); A.equal(await p.locator('#go').innerText(), 'Stop');
    await p.selectOption('#tea', 'keemun'); A.match(await h.toast(), /Timer stopped/); await p.click('#undo'); A.equal(await p.locator('#go').innerText(), 'Stop');
    await p.locator('#go', { hasText: 'Start steep 2' }).waitFor({ timeout: 9000 }); A.match(await p.locator('#tlabel').innerText(), /^Steep 2/);
  },
  async 'a product link adds a tea once'(p, h) {
    await p.click('#addlink'); await p.fill('#link', AMAZON); A.equal(await p.inputValue('#newname'), 'Taiwan Master Oolong Loose Vintage'); A.equal(await p.inputValue('#newtype'), 'oolong');
    await p.fill('#steps', '5g per 100ml, 95C, 20 seconds'); await h.fits(); await p.click('#addtea');
    A.equal(await p.locator('.num b').first().innerText(), '95°C'); A.equal(await p.locator('#source a').first().getAttribute('href'), 'https://www.amazon.co.uk/dp/B08V58D849');
    await p.click('#addlink'); await p.fill('#link', 'https://www.amazon.co.uk/dp/B08V58D849?tag=x'); await p.click('#addtea'); A.equal((await h.saved()).custom.length, 1);
    await p.fill('#link', ''); await p.fill('#newname', '<img src=x onerror=alert(1)>'); await p.selectOption('#newtype', 'green'); await p.click('#addtea'); A.equal(await p.locator('body img').count(), 0);
    await h.tab(4); await p.click('#mine .entry button >> nth=0'); A.equal((await h.saved()).custom.length, 1); await p.click('#undo'); A.equal((await h.saved()).custom.length, 2);
  },
  async 'a brew card is shared, opened, tried and kept'(p, h) {
    await p.evaluate(() => { Object.defineProperty(navigator, 'share', { configurable: true, value: async d => { window.sent = d.text; } }); });
    await h.tab(3); await p.click('#sample'); A.match(await p.locator('#opened').innerText(), /Ten Ren 913/); await h.fits(); await h.tab(1);
    await h.water(3); await h.star(5); await p.fill('#note', 'private note'); await p.click('#save'); await h.tab(2); await p.click('#log .entry button:text("Share")');
    await p.fill('#twist', 'mail me at a@b.com'); await p.click('#send'); A.match(await p.locator('#twistout').innerText(), /email address/); A.equal(await p.evaluate(() => window.sent), undefined);
    await p.fill('#twist', '先温杯 <img src=x>'); await h.fits(); await p.click('#send'); A.match(await p.locator('#sendout').innerText(), /shared/);
    const sent = await p.evaluate(() => window.sent); A.ok(!sent.includes('private note')); const link = sent.match(/http\S+#brew=\S+/)[0];
    await p.evaluate(() => localStorage.clear()); await p.goto('about:blank'); await p.goto(link); A.equal(await p.locator('#opened blockquote').innerText(), '先温杯 <img src=x>'); A.equal(await p.locator('body img').count(), 0);
    A.ok(!p.url().includes('brew=')); await h.fits(); await p.click('#opened button:text("Keep card")'); A.equal((await h.saved()).cards.length, 1); await h.fits();
    await p.click('#kept button:text("Brew this")'); await p.click('#pots button:nth-child(6)'); A.match(await p.locator('#why').innerText(), /From a card, made in 100 ml with hard water/);
    await h.water(1); A.match(await p.locator('#why').innerText(), /water is different/); await h.star(4); await p.click('#save'); A.equal((await h.saved()).brews[0].ml, 200); A.ok(!/From a card/.test(await p.locator('#why').innerText()));
    const other = require('../card.js').pack({ name: 'Village Oolong', type: 'oolong', temp: 90, ml: 100, water: 'soft', leaf: 5, sec: 25, rating: 4, twist: '' });
    await p.evaluate(x => { location.hash = x; }, other); await p.click('#opened button:text("Brew this")'); A.equal(await p.locator('.num b').first().innerText(), '90°C'); A.equal((await h.saved()).custom[0].name, 'Village Oolong');
    await h.tab(3); A.ok(await p.locator('#sample').isHidden()); await p.fill('#cardin', '#brew=abc'); A.match(await p.locator('#cardout').innerText(), /no complete card/);
  },
  async 'a temperature test runs for four brews and gives an answer'(p, h) {
    const temp = () => p.locator('.num b').first().innerText(), start = () => p.click('#offer .start');
    await start(); A.match(await h.toast(), /water first/); await h.water(1); await h.star(4); await start(); A.match(await h.toast(), /unsaved rating/); await h.star(4); await p.click('#save');
    await start(); A.match(await h.toast(), /Test started/); await h.fits(); const seen = [];
    await p.click('[data-b="temp-1"]'); A.match(await p.locator('#why').innerText(), /will not count/); await h.star(5); await p.click('#tastes button:first-child'); await p.click('#save'); A.match(await p.locator('#trial').innerText(), /Brew 1 of 4/);
    await h.water(3); A.match(await p.locator('#trial').innerText(), /100 ml pot and soft water/); await h.fits(); await p.click('#trial button.main'); A.match(await p.locator('#trial').innerText(), /Brew 1 of 4/);
    for (const r of [3, 5, 4, 2]) {
      seen.push(await temp()); await h.star(r); await p.click('#tastes button:first-child'); await p.click('#save');
      if (seen.length === 2) { await p.reload(); await p.selectOption('#tea', 'longjing'); A.equal(await p.locator('#trial h2').count(), 0); await p.selectOption('#tea', 'da-hong-pao'); }
    }
    A.deepEqual(seen, ['100°C', '90°C', '90°C', '100°C']); A.match(await h.toast(), /finished/); A.match(await p.locator('#trial').innerText(), /You preferred 90°C.*3 \/ 5.*5 \/ 5.*one time in three/s); A.equal(await temp(), '90°C'); await h.fits();
    await h.tab(2); await p.click('#log .entry button:text("Delete") >> nth=0'); await h.tab(1); A.match(await p.locator('#trial').innerText(), /Brew 4 of 4/); await p.click('#undo'); A.match(await p.locator('#trial').innerText(), /You preferred/);
    await p.click('#trial button.main'); A.match(await p.locator('#trial').innerText(), /Brew 5 of 8/); A.equal(await temp(), '90°C'); await h.fits();
    await p.selectOption('#lang', 'hant'); A.match(await p.locator('#trial').innerText(), /第 5 次，共 8 次/); await p.selectOption('#lang', 'en');
    await p.click('#trial button:text("End the test")'); A.equal((await h.saved()).brews.length, 6); A.ok(await p.locator('#offer .start').isVisible()); await p.click('#undo'); A.match(await p.locator('#trial').innerText(), /Brew 5 of 8/);
  },
  async 'a water or pot test sets each brew, then puts the usual ones back'(p, h) {
    const on = id => p.locator(`#${id} [aria-pressed=true]`).innerText(), good = async n => { await h.star(n); await p.click('#tastes button:first-child'); await p.click('#save'); };
    await p.click('#offer .chips button:nth-child(2)'); A.match(await p.locator('#offer').innerText(), /normally use/); await h.water(3); A.match(await p.locator('#offer').innerText(), /twice with hard water and twice with soft water/); await h.fits();
    await p.click('#offer .start'); const seen = [];
    for (const n of [2, 5]) { seen.push(await on('waters')); await good(n); }
    A.equal(await on('waters'), 'Soft'); await p.selectOption('#tea', 'longjing'); A.equal(await on('waters'), 'Hard'); await p.selectOption('#tea', 'da-hong-pao'); A.match(await p.locator('#trial').innerText(), /This step uses a 100 ml pot and soft water/); await h.fits();
    await p.click('#trial button.main'); for (const n of [4, 3]) { seen.push(await on('waters')); await good(n); }
    A.deepEqual(seen, ['Hard', 'Soft', 'Soft', 'Hard']); A.match(await p.locator('#trial').innerText(), /You preferred soft water/); A.equal(await on('waters'), 'Hard'); A.deepEqual((await h.saved()).brews.map(b => b.water), ['hard', 'soft', 'soft', 'hard']);
    await p.click('#trial button:text("Close the test")'); await p.click('#offer .chips button:nth-child(3)'); await p.click('#offer fieldset:nth-of-type(2) button:first-child'); A.match(await p.locator('#offer').innerText(), /your 100 ml pot and twice in a 150 ml pot/); await p.click('#offer .start');
    await good(4); A.equal(await p.inputValue('#ml'), '150'); A.match(await p.locator('#why').innerText(), /the 150 ml pot/); await p.click('#trial button:text("End the test")'); A.equal(await p.inputValue('#ml'), '100'); await p.click('#undo'); A.equal(await p.inputValue('#ml'), '150'); await h.fits();
    await p.click('#go'); await p.selectOption('#tea', 'longjing'); A.equal(await p.inputValue('#ml'), '100'); await p.click('#undo'); A.equal(await p.inputValue('#ml'), '150'); A.equal(await p.locator('#go').innerText(), 'Stop');
  },
  async 'the whole app works in Chinese, and remembers it'(p, h) {
    await h.star(3); await p.fill('#note', '苦澀'); await p.selectOption('#lang', 'hant');
    A.equal(await p.locator('#save').innerText(), '儲存這次沖泡'); A.equal(await p.inputValue('#note'), '苦澀'); A.equal(await p.locator('.ask').count(), 2); A.equal(await p.locator('#stars [aria-pressed=true]').count(), 1);
    // Every word a person sees must be Chinese, apart from links to English pages, units and names.
    const english = () => p.evaluate(() => [...document.querySelectorAll('main *, nav *, #toast *, #count, header label, header button')].filter(e => e.checkVisibility() && !e.closest('a, svg, select')).flatMap(e => [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.data)).filter(t => /[A-Za-z]{3}/.test(t.replace(/iPhone|Android|YS Express UK|Safari|Chrome|https|Barista Hustle|Da Hong Pao|a@b.com|shop.example|Ten Ren 913 King's Tea/g, ''))));
    const check = async () => { A.deepEqual(await english(), []); await h.fits(); };
    await check(); await p.click('#save'); await p.click('.ask button'); await p.click('.ask button'); await p.click('#save'); A.match(await h.toast(), /水/); await h.water(3); await p.click('#save'); await check();
    await p.click('#offer .chips button:nth-child(3)'); await check(); await p.click('#offer .chips button:nth-child(2)'); await check(); await p.click('#offer .start'); await check(); for (let i = 0; i < 4; i++) { await h.star(i % 3 ? 5 : 4); await p.click('#save'); } await check(); await p.click('#trial .row button:last-child'); await check();
    await h.tab(2); await check(); await p.click('#log .entry button >> nth=0'); await check(); await p.fill('#twist', 'a@b.com'); await check(); await p.click('#sharedrop'); await p.click('#sample'); await check(); await p.fill('#cardin', 'x'); await check();
    await h.tab(1); await p.click('#wherebuy'); await check(); await p.click('#buyback');
    await h.tab(4); await check(); await p.fill('#link', 'https://shop.example/products/凍頂烏龍'); A.equal(await p.inputValue('#newtype'), 'oolong'); await p.fill('#steps', '每200毫升3克，95度，2分鐘'); await check(); await p.click('#wipe'); await check(); await p.click('#wipeno'); await p.fill('#mg', '250'); await check();
    await p.reload(); A.equal(await p.locator('html').getAttribute('lang'), 'zh-Hant'); A.match(await p.locator('#why').innerText(), /滿分/); await p.selectOption('#lang', 'hans'); A.match(await p.locator('#why').innerText(), /满分/);
    A.deepEqual(await p.evaluate(() => [...TeaLang.missing]), []); A.ok(await p.evaluate(() => !!TeaLang)); await h.tab(4); await p.click('#privacy'); A.equal(await p.locator('h1').innerText(), '隐私'); await h.fits(); await p.goBack();
    await p.selectOption('#lang', 'en'); A.equal(await p.locator('#save').textContent(), 'Save this brew'); A.equal(await p.locator('#addhead').textContent(), 'Add a tea'); A.equal(await p.locator('nav button').first().innerText(), 'Brew');
  },
  async 'the shop page opens, keeps the brew and has clean links'(p, h) {
    await h.star(4); await p.click('#wherebuy'); A.equal(await p.locator('.shop').count(), 3); await h.fits(); A.equal(await p.evaluate(() => document.activeElement.id), 'buyhead');
    for (const u of await p.locator('#buy a').evaluateAll(l => l.map(a => a.href + ' ' + a.rel))) A.match(u, /^https:\/\/[^?#]+ noreferrer$/);
    await p.click('#buyback'); A.equal(await p.locator('#stars [aria-pressed=true]').count(), 1); await p.click('#wherebuy'); await h.tab(2); A.ok(await p.locator('#buy').isHidden());
  },
  async 'delete everything asks first, then leaves nothing'(p, h) {
    await h.water(1); await h.star(5); await p.fill('#note', 'mine'); await p.click('#save'); await h.star(3); await p.fill('#note', 'half written'); await h.tab(4);
    await p.click('#wipe'); A.match(await p.locator('#surewhat').innerText(), /1 brew, 0 teas you added and 0 cards/); await p.click('#wipeno'); A.equal((await h.saved()).brews.length, 1);
    await p.click('#wipe'); await p.click('#wipeyes'); A.match(await p.locator('#wipeout').innerText(), /deleted/); A.equal(await p.evaluate(() => localStorage.length), 0); await h.fits();
    A.equal(await p.inputValue('#note'), ''); await p.reload(); A.equal(await p.locator('#count').innerText(), 'No brews saved yet');
    await h.tab(4); await p.click('a[href="privacy.html"]'); A.equal(await p.locator('h1').innerText(), 'Privacy'); await h.fits(); A.ok(await p.evaluate(() => document.fonts.ready.then(() => document.fonts.check('16px Figtree'))));
  },
  async 'a copy of the brews restores them'(p, h) {
    await h.water(2); await h.star(5); await p.click('#save'); const copy = JSON.stringify(await h.saved());
    await p.evaluate(() => localStorage.clear()); await p.reload(); await h.tab(4); await p.fill('#backup', copy); await p.click('#restore'); A.match(await p.locator('#bout').innerText(), /^1 brew added/);
    await p.fill('#backup', '{"brews":3}'); await p.click('#restore'); A.match(await p.locator('#bout').innerText(), /does not look like/); await h.fits();
  },
};
async function offline(browser, url) {
  const c = await browser.newContext(), p = await c.newPage(); await p.goto(url);
  await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await c.setOffline(true); await p.reload(); A.equal(await p.locator('.num').count(), 3); await c.close();
}
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${server.address().port}/`;
  let failed = 0; const only = process.argv[2], note = (name, e) => { if (e) failed++; console.log((e ? 'FAIL ' : 'ok   ') + name + (e ? '\n     ' + String(e.message).split('\n').slice(0, 4).join('\n     ') : '')); };
  for (const [engine, screens] of Object.entries(SCREENS)) {
    if (only && only !== engine) continue;
    const browser = await pw[engine].launch();
    await Promise.all(Object.entries(screens).map(async ([size, { defaultBrowserType, ...opts }]) => {
      for (const [name, check] of Object.entries(CHECKS)) {
        const c = await browser.newContext({ ...opts, serviceWorkers: 'block', colorScheme: size === 'pixel' ? 'dark' : 'light' }), p = await c.newPage(), errors = [];
        p.setDefaultTimeout(8000); p.on('pageerror', e => errors.push(String(e)));
        // Nothing may leave the app: no other site, and nothing typed in the address.
        p.on('request', r => { const u = new URL(r.url()); if (/^http/.test(u.protocol) && (u.origin + '/' !== url || u.search || r.method() !== 'GET')) errors.push('sent to ' + u.href); });
        p.on('console', m => { if (/content security policy/i.test(m.text())) errors.push(m.text()); });
        const h = { water: n => p.click(`#waters button:nth-child(${n})`), star: n => p.click(`#stars button:nth-child(${n})`), tab: n => p.click(`nav button:nth-child(${n})`), toast: () => p.locator('#toast span').innerText(),
          saved: () => p.evaluate(() => JSON.parse(localStorage.getItem('teabrew.v1'))), fits: async () => A.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, 'page is wider than the screen') };
        try { await p.goto(url); await p.waitForSelector('.num'); await h.fits(); await check(p, h); A.deepEqual(errors, []); note(`${engine} ${size}: ${name}`); } catch (e) { note(`${engine} ${size}: ${name}`, e); }
        await c.close();
      }
    }));
    if (engine === 'chromium') await offline(browser, url).then(() => note('chromium: opens with no connection'), e => note('chromium: opens with no connection', e));
    await browser.close();
  }
  server.close(); console.log(failed ? failed + ' failed' : 'All passed'); process.exit(failed ? 1 : 0);
})();
