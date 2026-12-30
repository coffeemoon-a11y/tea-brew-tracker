// Scores the comment reader. node test/comments.js
// The first two sets shaped the reader, so their scores flatter it. Add --held for the set it was not built on: do not tune to that one.
const E = require('../engine.js');
function score(name, set, show) {
  let exact = 0, hit = 0, extra = 0, missed = 0; const wrong = [];
  for (const [text, want] of set) {
    const got = E.readComment(text), h = got.filter(x => want.includes(x)).length;
    hit += h; extra += got.length - h; missed += want.length - h;
    if (!(got.length - h) && !(want.length - h)) exact++; else wrong.push({ text, want, got });
  }
  console.log(`${name}: ${exact} of ${set.length} read correctly. Faults found ${hit} of ${hit + missed}. False alarms ${extra}.`);
  if (show) for (const w of wrong) console.log('  ' + JSON.stringify(w));
}
const show = process.argv.includes('--show'), zh = c => /[\u4e00-\u9fff]/.test(c[0]);
const held = require('./comments-held.json');
score('Used to build it, first set', require('./comments.json'), show);
score('Used to build it, second set', require('./comments-fresh.json'), show);
if (process.argv.includes('--held')) {
  score('Held back, English', held.filter(c => !zh(c)), show);
  score('Held back, Chinese', held.filter(zh), show);
  score('Held back, all', held, false);
}
