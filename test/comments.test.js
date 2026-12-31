// Stops a change from quietly making the comment reader worse. The numbers are today's scores, not a target.
const test = require('node:test'), assert = require('node:assert'), E = require('../engine.js');
const tally = set => set.reduce((n, [text, want]) => { const got = E.readComment(text), hit = got.filter(x => want.includes(x)).length;
  return { right: n.right + (hit === got.length && hit === want.length), alarms: n.alarms + got.length - hit }; }, { right: 0, alarms: 0 });
for (const [file, right, alarms] of [['comments', 29, 1], ['comments-fresh', 60, 0], ['comments-held', 57, 0]])
  test(file + ' scores no worse than before', () => { const t = tally(require(`./${file}.json`)); assert.ok(t.right >= right && t.alarms <= alarms, JSON.stringify(t)); });
test('mild Chinese weakness is noticed, and pale colour or light sweetness is not', () => {
  for (const t of ['味道比较淡', '茶汤较淡', '口感略淡', '喝着没啥味', '泡久一点还是没多少滋味', '第二泡特别淡', '有点薄']) assert.deepStrictEqual(E.readComment(t), ['weak'], t);
  for (const t of ['汤色比较淡', '甜味较淡', '香气有点淡', '味道淡雅', '淡淡的甜', '入口淡甜', '没有杂味', '不会太淡', '有点薄荷香']) assert.deepStrictEqual(E.readComment(t), [], t);
});
