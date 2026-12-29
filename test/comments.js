// Scores the comment reader on labelled comments. node test/comments.js
const E = require('../engine.js'), set = require('./comments.json');
let ok = 0; const miss = [];
for (const [text, want] of set) {
  const got = E.readComment(text);
  if (got.slice().sort().join() === want.slice().sort().join()) ok++; else miss.push({ text, want, got });
}
console.log(`${ok} of ${set.length} comments read correctly`); for (const m of miss) console.log(JSON.stringify(m));
