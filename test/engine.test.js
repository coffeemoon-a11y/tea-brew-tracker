const test = require('node:test'), assert = require('node:assert');
const E = require('../engine.js'), D = require('../teas.js');
const tea = D.TEAS.find(t => t.id === 'da-hong-pao'), here = { ml: 100, water: 'hard' };
let n = 0;
const brew = o => ({ id: 'b' + ++n, tea: tea.id, temp: 100, ml: 100, water: 'hard', leaf: 4, sec: 10, rating: 3, tastes: [], note: '', at: n, ...o });

test('every tea has a usable starting point and an https source', () => {
  for (const t of D.TEAS) {
    assert.ok(t.temp >= 70 && t.temp <= 100 && t.leaf > 0 && t.first > 0, t.id);
    // Every steep the guide covers, and a few after, must be a sensible length.
    for (let i = 0; i < 12; i++) { const x = E.steepSec(t.first, t.add, i); assert.ok(x >= 3 && x <= 1200, t.id + ' steep ' + i); }
    assert.match(t.src[1], /^https:\/\//); assert.match(t.liquor, /^#[0-9a-f]{6}$/);
  }
  assert.equal(new Set(D.TEAS.map(t => t.id)).size, D.TEAS.length);
});
test('no brews: the published starting point', () => {
  const s = E.suggest(tea, here, []);
  assert.deepEqual([s.temp, s.leaf, s.sec, s.from], [100, 4, 10, 'source']);
});
test('bitter: cooler first, one change only', () => {
  const s = E.suggest(tea, here, [brew({ rating: 2, tastes: ['bitter'] })]);
  assert.deepEqual([s.temp, s.leaf, s.sec], [95, 4, 10]);
});
test('a comment never moves the suggestion by itself', () => {
  const quiet = E.suggest(tea, here, [brew({ rating: 2 })]);
  assert.deepEqual(E.suggest(tea, here, [brew({ rating: 2, note: 'a bit bitter' })]), quiet);
  assert.deepEqual(E.tastesOf(brew({ note: 'bitter and weak', tastes: ['good'] })), []);
});
test('the reader drops faults that are absent, gone or only expected', () => {
  for (const t of ['Not a trace of bitterness', 'Astringency was gone with cooler water', 'neither bitter nor weak', '苦味完全没有了', '不苦不涩', '香气淡雅', 'x'.repeat(500), 'dry '.repeat(120)])
    assert.deepEqual(E.readComment(t), [], t);
});
test('a confirmed comment does', () => {
  assert.equal(E.suggest(tea, here, [brew({ rating: 2, note: 'a bit bitter', tastes: ['bitter'] })]).temp, 95);
  assert.deepEqual(E.readComment('not bitter but watery'), ['weak']);
});
test('never repeats a combination that already failed', () => {
  const bs = [brew({ rating: 3, tastes: ['bitter'] }), brew({ temp: 95, rating: 2, tastes: ['bitter'] })];
  const s = E.suggest(tea, here, bs);
  assert.ok(!bs.some(b => b.temp === s.temp && b.leaf === s.leaf && b.sec === s.sec));
});
test('liked once: repeat. Liked twice: best', () => {
  assert.equal(E.suggest(tea, here, [brew({ rating: 5 })]).from, 'repeat');
  assert.equal(E.suggest(tea, here, [brew({ rating: 5 }), brew({ rating: 4 })]).from, 'best');
});
test('brews with other water do not count as proof here', () => {
  const s = E.suggest(tea, here, [brew({ water: 'soft', temp: 90, rating: 5 })]);
  assert.deepEqual([s.from, s.temp], ['other', 90]);
});
test('long chains always end in a valid suggestion', () => {
  for (const t of D.TEAS) for (const taste of ['bitter', 'dry', 'weak', 'strong']) {
    const bs = [];
    for (let i = 0; i < 40; i++) {
      const s = E.suggest(t, here, bs);
      assert.ok(s.temp >= 65 && s.temp <= 100 && s.sec >= 3 && s.leaf >= 1 && s.leaf <= 10, t.id + JSON.stringify(s));
      const b = brew({ tea: t.id, temp: s.temp, leaf: s.leaf, sec: s.sec, rating: 2, tastes: [taste] });
      assert.ok(E.validBrew(b)); bs.push(b);
    }
  }
});
test('a low rating with no reason changes exactly one thing, and never repeats', () => {
  for (const t of D.TEAS) {
    const bs = [];
    for (let i = 0; i < 6; i++) {
      const s = E.suggest(t, here, bs);
      assert.ok(!bs.some(b => b.temp === s.temp && b.leaf === s.leaf && b.sec === s.sec), t.id + ' repeats at brew ' + (i + 1));
      if (i) assert.ok(bs.some(b => (b.temp !== s.temp) + (b.leaf !== s.leaf) + (b.sec !== s.sec) === 1), t.id);
      bs.push(brew({ tea: t.id, temp: s.temp, leaf: s.leaf, sec: s.sec, rating: 2 }));
    }
  }
});
test('liked but bitter every time: one change, then back to the best', () => {
  const bs = [1, 2, 3].map(() => brew({ rating: 4, tastes: ['bitter'] }));
  let s = E.suggest(tea, here, bs); assert.deepEqual([s.from, s.temp], ['improve', 95]);
  for (let i = 0; i < 3; i++) { bs.push(brew({ temp: s.temp, leaf: s.leaf, sec: s.sec, rating: 2 })); s = E.suggest(tea, here, bs); }
  assert.deepEqual([s.from, s.temp], ['best', 100]);
});
test('an added green tea starts like the listed ones', () => {
  const g = D.customTea({ id: 'my-1', name: 'x', type: 'green' }); assert.deepEqual([g.temp, g.leaf, g.rinse], [80, 2, false]);
  assert.equal(D.customTea({ id: 'my-2', name: 'x', type: 'puerh' }).rinse, true);
});
test('three good cups rank above one great cup', () => {
  const c = E.combos([brew({ rating: 5, temp: 90 }), brew({ rating: 4.6 }), brew({ rating: 4.6 }), brew({ rating: 4.6 })]);
  assert.equal(c[0].temp, 100);
});
test('compare holds the other factors equal and needs two brews each', () => {
  assert.equal(E.compare([brew({ rating: 5 }), brew({ temp: 90, rating: 1 })], 'temp'), null);
  assert.equal(E.compare([brew({}), brew({}), brew({ temp: 90, sec: 20 }), brew({ temp: 90, sec: 20 })], 'temp'), null);
  const r = E.compare([brew({ rating: 5 }), brew({ rating: 5 }), brew({ temp: 90, rating: 2 }), brew({ temp: 90, rating: 2 })], 'temp');
  assert.deepEqual([r.rows[0].value, r.gap], ['100', 3]);
});
test('water bands follow the inspectorate edges', () => {
  assert.deepEqual([100, 101, 200, 201].map(E.waterBand), ['soft', 'medium', 'medium', 'hard']);
});
test('bad backups are refused', () => {
  assert.ok(!E.validBrew({ ...brew({}), temp: '100' })); assert.ok(!E.validBrew(null)); assert.ok(!E.validBrew({ ...brew({}), water: 'constructor' }));
});

test('a guide that lists each steep is followed, then carried on', () => {
  const times = (id, n) => { const t = D.TEAS.find(x => x.id === id); return Array.from({ length: n }, (_, i) => E.steepSec(t.first, t.add, i)); };
  assert.deepEqual(times('alishan', 6), [65, 40, 50, 60, 70, 80]); assert.deepEqual(times('ruby-18', 5), [40, 30, 30, 40, 50]); assert.deepEqual(times('jasmine-pearls', 6), [40, 30, 30, 40, 50, 60]);
  assert.deepEqual(times('ya-shi-xiang', 6), [15, 15, 15, 20, 25, 30]); assert.deepEqual(times('longjing', 3), [120, 180, 240]);
});
