// Scores the comment reader. node test/comments.js
// comments.json shaped the word list, so its score flatters. comments-fresh.json never did: do not tune to it.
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
const fresh = require('./comments-fresh.json'), zh = c => /[\u4e00-\u9fff]/.test(c[0]), show = process.argv.includes('--show');
score('Set used to build the word list', require('./comments.json'), show);
score('Fresh set, English', fresh.filter(c => !zh(c)), show);
score('Fresh set, Chinese', fresh.filter(zh), show);
score('Fresh set, all', fresh, false);
