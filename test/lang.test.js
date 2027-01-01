const test = require('node:test'), A = require('node:assert'), fs = require('node:fs'), path = require('node:path'), H = require('../lang.js'), Z = require('../zh.js'), D = require('../teas.js'), E = require('../engine.js'), L = require('../link.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
// Every text passed to T in app.js, with ${...} turned into {0}, {1}...
function used(js) {
  const keys = new Set([...js.matchAll(/\bT\('((?:[^'\\]|\\.)*)'\)/g)].map(m => m[1])); for (const m of js.matchAll(/\bT\("([^"]*)"\)/g)) keys.add(m[1]);
  for (const m of js.matchAll(/\bT`/g)) {
    let i = m.index + 2, key = '', n = 0;
    while (js[i] !== '`') if (js.startsWith('${', i)) { let depth = 1; i += 2; while (depth) { if (js[i] === '{') depth++; if (js[i] === '}') depth--; i++; } key += `{${n++}}`; } else key += js[i++];
    keys.add(key);
  }
  return keys;
}
test('every text in the app has Chinese', () => {
  const need = used(read('app.js')); A.ok(need.size > 90);
  for (const t of D.TEAS) { need.add(t.name); if (t.note) need.add(t.note); } for (const t of Object.values(D.TYPES)) need.add(t.label);
  for (const v of [...Object.values(E.WATER), ...Object.values(E.POT)]) need.add(v);
  for (const m of read('engine.js').matchAll(/'((?:It was|It left|You |A starting)[^']*\.)'/g)) need.add(m[1]);
  for (const m of read('app.js').matchAll(/\b(?:title|pick|only): '([^']+)'|\bgroup\('([^']+)'/g)) need.add(m[1] || m[2]);
  for (const m of read('card.js').matchAll(/'(an? [a-z ]+)'/g)) need.add(m[1]);
  A.deepEqual([...need].filter(k => !Object.hasOwn(Z.hans, k)), []);
});
test('both scripts keep every number in its sentence', () => {
  const slots = s => (s.match(/\{\d\}/g) || []).sort().join();
  for (const k of Object.keys(Z.hans)) for (const l of ['hans', 'hant']) A.equal(slots(Z[l][k]), slots(k), k);
});
test('sentences the rules build are translated', () => {
  H.lang = 'hant'; const b = (rating, tastes, i) => ({ id: 'a' + i, tea: 'longjing', temp: 80, ml: 100, water: 'soft', leaf: 2, sec: 120, rating, tastes, note: '', at: i });
  const tea = D.TEAS[0]; for (const brews of [[], [b(2, ['bitter'], 1)], [b(3, [], 1)], [b(5, [], 1)], [b(5, [], 1), b(4, [], 2)], [b(5, ['bitter'], 1), b(4, ['bitter'], 2)]]) A.doesNotMatch(H.T(E.suggest(tea, { ml: 100, water: 'soft' }, brews).why), /[a-z]{2}/i);
  A.match(H.T(D.customTea({ id: 'my-1', name: 'x', type: 'green', like: 'longjing' }).note), /龍井/); A.deepEqual([...H.missing], []); H.lang = 'en';
});
test('Traditional characters are read like Simplified ones', () => {
  A.deepEqual(E.readComment(H.simple('苦澀味很重')), E.readComment('苦涩味很重')); A.ok(E.readComment(H.simple('太濃了')).includes('strong'));
  A.equal(L.kindOf(H.simple('凍頂烏龍')), 'oolong'); A.equal(L.likeOf(H.simple('鐵觀音')), 'tieguanyin'); A.deepEqual(L.readSteps(H.simple('每200毫升3克，95度，2分鐘')), L.readSteps('每200毫升3克，95度，2分钟'));
});
test('the first language follows the phone', () => { for (const [l, want] of [[['en-GB', 'zh-HK'], 'en'], [['zh-HK'], 'hant'], [['zh-TW', 'en'], 'hant'], [['zh-CN'], 'hans'], [['zh-Hant-GB'], 'hant'], [['fr', 'zh'], 'hans'], [undefined, 'en']]) A.equal(H.guess(l), want); });
