// Talks to the real server the way an assistant does, and checks that it answers exactly as the app's rules do.
import test, { before, after } from 'node:test'; import A from 'node:assert/strict'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client'; import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
const require = createRequire(import.meta.url), E = require('../engine.js'), D = require('../teas.js'), client = new Client({ name: 'test', version: '1.0.0' });
const call = async (name, args) => { const r = await client.callTool({ name, arguments: args }); return r.isError ? { error: r.content[0].text } : r.structuredContent; };
const brew = (o = {}) => ({ temp_c: 80, pot_ml: 150, water: 'hard', leaf_g: 3, first_steep_s: 120, rating: 2, ...o });
before(() => client.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('./server.js', import.meta.url))], stderr: 'ignore' }))); after(() => client.close());

test('three read-only tools, each argument explained', async () => {
  const { tools } = await client.listTools(); A.deepEqual(tools.map(t => t.name).sort(), ['tea_compare_brews', 'tea_list_teas', 'tea_suggest_brew']);
  for (const t of tools) { A.equal(t.annotations.readOnlyHint, true); for (const [k, v] of Object.entries(t.inputSchema.properties)) A.ok(v.description, `${t.name} ${k}`); }
});
test('every listed tea starts exactly where the app starts it', async () => {
  const { teas } = await call('tea_list_teas', {}); A.equal(teas.length, D.TEAS.length);
  await Promise.all(D.TEAS.map(async t => { const r = await call('tea_suggest_brew', { tea: t.id, pot_ml: 100, water: 'soft' }), s = E.suggest(t, { ml: 100, water: 'soft' }, []); A.deepEqual([r.temp_c, r.leaf_g, r.steeps_s[0], r.reason, r.source.url], [s.temp, E.grams(s.leaf, 100), s.sec, s.why, t.src[1]], t.id); }));
});
test('a bitter brew leads to cooler water, and a comment alone only leads to a question', async () => {
  const told = await call('tea_suggest_brew', { tea: 'Longjing', pot_ml: 150, water: 'hard', brews: [brew({ tastes: ['bitter'] })] }); A.equal(told.temp_c, 75); A.equal(told.basis, 'change'); A.deepEqual(told.ask, []);
  const said = await call('tea_suggest_brew', { tea: 'Longjing', pot_ml: 150, water: 'hard', brews: [brew({ comment: '太苦了' })] }); A.deepEqual(said.ask, [{ brew: 1, fault: 'bitter', question: 'Was it bitter?' }]); A.equal(said.basis, 'explore');
});
test('names work in both scripts, and an unknown tea is asked about, not guessed', async () => {
  A.equal((await call('tea_suggest_brew', { tea: '鐵觀音', pot_ml: 100, water: 'soft' })).tea, 'Tieguanyin'); A.equal((await call('tea_list_teas', { query: '烏龍' })).count > 0, true);
  A.match((await call('tea_suggest_brew', { tea: 'Grandma special', pot_ml: 100, water: 'soft' })).error, /Ask the person what type/);
  const r = await call('tea_suggest_brew', { tea: 'Grandma special', type: 'green', pot_ml: 100, water: 'soft' }); A.equal(r.in_list, false); A.equal(r.temp_c, 80);
});
test('a comparison needs two brews each way', async () => {
  const hot = brew({ rating: 2 }), cool = brew({ temp_c: 75, rating: 5 }), few = await call('tea_compare_brews', { tea: 'longjing', brews: [hot, cool] }); A.deepEqual(few.differences, []); A.equal(few.combinations[0].temp_c, 75);
  const r = await call('tea_compare_brews', { tea: 'longjing', brews: [hot, hot, cool, cool] }); A.equal(r.differences[0].factor, 'water temperature'); A.equal(r.differences[0].clear, true); A.equal(r.differences[0].results[0].value, '75°C');
});
test('bad numbers are refused with a reason', async () => { for (const a of [{ tea: 'longjing', pot_ml: 5, water: 'soft' }, { tea: 'longjing', pot_ml: 100, water: 'wet' }, { tea: 'longjing', pot_ml: 100, water: 'soft', brews: [brew({ rating: 9 })] }]) A.match((await call('tea_suggest_brew', a)).error, /Input validation error/); });
