const test = require('node:test'), A = require('node:assert'), C = require('../card.js');
const base = { tea: 'longjing', temp: 80, ml: 150, water: 'soft', leaf: 2.5, sec: 60, rating: 5, twist: '先温杯 🍵 & <b>slowly</b>' };
const raw = a => '#brew=' + Buffer.from(JSON.stringify(a)).toString('base64url');
test('a card survives the trip, also inside a message', () => {
  A.deepEqual(C.unpack(C.pack(base)), base);
  A.deepEqual(C.unpack('Try this! https://example.org/app/' + C.pack(base) + ' see you'), base);
  const own = { name: '我的大红袍 No. 2', type: 'oolong', temp: 95, ml: 100, water: 'hard', leaf: 5, sec: 20, rating: 4, twist: '' }; A.deepEqual(C.unpack(C.pack(own)), own);
});
test('the longest card still opens', () => { const c = { name: '茶'.repeat(60), type: 'green', temp: 80, ml: 100, water: 'soft', leaf: 2, sec: 60, rating: 5, twist: '🍵'.repeat(200) }; A.deepEqual(C.unpack(C.pack(c)), c); });
test('a broken or hostile card is refused', () => {
  const ok = [1, 'longjing', 80, 150, 0, 2.5, 60, 5, '']; A.ok(C.unpack(raw(ok)));
  for (const [i, v] of [[0, 2], [1, 'constructor'], [1, ['', 'green']], [1, ['x', 'constructor']], [1, null], [2, 900], [2, '80'], [3, 1], [4, 9], [4, 'length'], [5, 0], [6, 1e9], [7, 4.5], [7, 6], [7, -1]]) { const a = [...ok]; a[i] = v; A.equal(C.unpack(raw(a)), null, `${i}=${v}`); }
  for (const s of ['', '#brew=', '#brew=' + 'A'.repeat(40), raw({ a: 1, bbbbbbbbbbbbbbbb: 2 }), raw(null), undefined]) A.equal(C.unpack(s), null);
});
test('hidden characters and length are trimmed', () => { const c = C.unpack(raw([1, 'longjing', 80, 150, 0, 2, 60, 5, 'a\u202Eb\u0000\n c' + 'x'.repeat(500)])); A.ok(c.twist.startsWith('a b c')); A.equal(c.twist.length, 200); });
test('contact details are noticed, ordinary notes are not', () => {
  for (const s of ['write to a.b@mail.com', 'see www.shop.cn', 'call 07700 900 123', '微信: teafan88', 'find me @teafan', 'I live at SW1A 1AA', 'near ec1a 1bb', 'M11AE']) A.ok(C.contact(s), s);
  for (const s of ['5 g, 95°C, then 20, 30, 40 seconds', 'Warm the pot.Then pour high', '先温杯，第二泡 15 秒', 'rinse 2x @ 95', 'Sea Dyke AT102A', 'Dayi 7542, 2nd steep at 15 s', 'Ten Ren 913 150g']) A.equal(C.contact(s), '', s);
});
