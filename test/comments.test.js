// Stops a change from quietly making the comment reader worse. The numbers are today's scores, not a target.
const test = require('node:test'), assert = require('node:assert'), E = require('../engine.js');
const tally = set => set.reduce((n, [text, want]) => { const got = E.readComment(text), hit = got.filter(x => want.includes(x)).length;
  return { right: n.right + (hit === got.length && hit === want.length), alarms: n.alarms + got.length - hit }; }, { right: 0, alarms: 0 });
for (const [file, right, alarms] of [['comments', 29, 1], ['comments-fresh', 60, 0], ['comments-held', 57, 0]])
  test(file + ' scores no worse than before', () => { const t = tally(require(`./${file}.json`)); assert.ok(t.right >= right && t.alarms <= alarms, JSON.stringify(t)); });
