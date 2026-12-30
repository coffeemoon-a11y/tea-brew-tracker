// Language. English text in the code is the key, and zh.js holds the Chinese for it, in Traditional and Simplified characters.
(function (root) {
  const Z = typeof module !== 'undefined' ? require('./zh.js') : root.TeaZh, KEY = 'teabrew.lang', LANGS = { en: 'en', hant: 'zh-Hant', hans: 'zh-Hans' };
  const fill = (s, args) => s.replace(/\{(\d)\}/g, (_, i) => args[i]);
  // Sentences the rules in engine.js build themselves arrive already filled in, so they are matched against the pattern.
  const MADE = Object.keys(Z.hans).filter(k => /^You.* out of 5|^This is the guide for/.test(k)).map(k => [k, new RegExp('^' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{\d\\\}/g, '(.+?)') + '$')]);
  const H = { lang: 'en', missing: new Set(), T(s, ...args) {
    const key = typeof s === 'string' ? s : s.reduce((a, part, i) => a + '{' + (i - 1) + '}' + part);
    if (H.lang === 'en' || key === '') return fill(key, args);
    const d = Z[H.lang]; if (Object.hasOwn(d, key)) return fill(d[key], args);
    for (const [k, re] of MADE) { const m = re.exec(key); if (m) return fill(d[k], m.slice(1).map(x => Object.hasOwn(d, x) ? d[x] : x)); }
    H.missing.add(key); return fill(key, args);
  },
  // The comment and link readers know Simplified characters, so Traditional ones are changed before reading. What the person wrote is kept as it is.
  simple: s => Array.from(String(s)).map(c => Object.hasOwn(Z.simple, c) ? Z.simple[c] : c).join(''),
  guess: list => { const l = (list || []).find(x => /^(zh|en)\b/i.test(x)) || ''; return !/^zh/i.test(l) ? 'en' : /hant|-(tw|hk|mo)\b/i.test(l) ? 'hant' : 'hans'; },
  };
  if (typeof module !== 'undefined') { module.exports = H; return; }
  // The page's own words, remembered in English before anything is drawn.
  const page = [], walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode());) if (n.data.trim() && !n.parentElement.closest('script,#lang')) page.push([n, n.data.replace(/\s+/g, ' ')]);
  const attrs = [...document.querySelectorAll('[aria-label],[placeholder]')].flatMap(e => ['aria-label', 'placeholder'].filter(a => e.hasAttribute(a) && e.id !== 'lang' && e.getAttribute(a) !== 'https://').map(a => [e, a, e.getAttribute(a)]));
  const title = document.title;
  H.set = (lang, keep) => {
    H.lang = Object.hasOwn(LANGS, lang) ? lang : 'en'; document.documentElement.lang = LANGS[H.lang]; document.title = H.T(title);
    if (keep) try { localStorage.setItem(KEY, H.lang); } catch { }
    for (const [n, s] of page) if (n.isConnected) n.data = H.lang === 'en' ? s : s.trim() === s ? H.T(s) : H.T(s.trim());
    for (const [e, a, s] of attrs) e.setAttribute(a, H.T(s));
  };
  H.forget = () => localStorage.removeItem(KEY);
  let kept = null; try { kept = localStorage.getItem(KEY); } catch { }
  H.lang = Object.hasOwn(LANGS, kept || '') ? kept : H.guess(navigator.languages);
  root.TeaLang = H;
})(globalThis);
