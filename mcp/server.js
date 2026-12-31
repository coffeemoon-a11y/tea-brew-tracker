#!/usr/bin/env node
// Lets an AI assistant use the app's own rules. The assistant does the talking; engine.js decides the numbers, so it gives
// the same answer as the app. Runs on the person's own computer: no network, nothing stored.
import { createRequire } from 'node:module';
import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import * as z from 'zod/v4';
const require = createRequire(import.meta.url), D = require('../teas.js'), E = require('../engine.js'), L = require('../link.js'), H = require('../lang.js');

const ASK = { bitter: 'Was it bitter?', dry: 'Did it dry your mouth?', weak: 'Was it weak?', strong: 'Was it too strong?' };
const TIPS = {
  pot: { text: 'Warm a small pot well. In one test, boiling water in a cold 100 ml pot fell to 79°C after a minute, against 85°C in a 300 ml pot.', source: 'https://hojotea.com/en-en/blogs/blog/posts-1089' },
  hard: { text: 'Hard water can make tea more drying and dull its other flavours. Try the same brew once with softer bottled water.', source: 'https://www.baristahustle.com/water-chemistry-for-tea/' },
  hardGreen: { text: 'Hard water affects green tea more than black tea. Try the same brew once with softer bottled water.', source: 'https://www.baristahustle.com/water-chemistry-for-tea/' },
};
const TYPE = z.enum(Object.keys(D.TYPES)), WATER = z.enum(['soft', 'medium', 'hard']);
const pot = z.number().min(30).max(2000);
const Tea = z.object({ id: z.string(), name: z.string(), chinese: z.string(), type: z.string(), temp_c: z.number(), leaf_g_per_100ml: z.number(), first_steep_s: z.number(), source: z.string(), source_url: z.string(), note: z.string() });
const Source = z.object({ name: z.string(), url: z.string(), note: z.string() });
const teaArgs = {
  tea: z.string().min(1).max(80).describe("Tea id, English name or Chinese name, e.g. 'da-hong-pao', 'Longjing', '鐵觀音'"),
  type: TYPE.optional().describe('Only for a tea that is not in the list: uses the general guide for this type'),
};
const Brew = z.strictObject({
  temp_c: z.number().min(50).max(100).describe('Water temperature in °C'), pot_ml: pot.describe('Pot or gaiwan size in ml'), water: WATER.describe('Hardness: soft up to 100 mg/l, medium 101 to 200, hard over 200'),
  leaf_g: z.number().min(.1).max(200).describe('Leaf used in this pot, in grams'), first_steep_s: z.number().int().min(1).max(3600).describe('First steep in seconds'), rating: z.number().int().min(1).max(5).describe("The person's own rating, 1 poor to 5 superb. Never guess it"),
  tastes: z.array(z.enum(['bitter', 'dry', 'weak', 'strong'])).default([]).describe('Faults the person confirmed. Leave out anything they did not say'), comment: z.string().max(500).default('').describe("The person's comment, word for word. It is only used to suggest a question"),
});
const brews = z.array(Brew).max(500).describe('Brews of this same tea, oldest first');

const lower = s => H.simple(s).trim().toLowerCase();
function findTea({ tea, type }) {
  const q = lower(tea), exact = D.TEAS.find(t => [t.id, t.name, t.zh].some(x => lower(x) === q)) || D.TEAS.find(t => t.id === L.likeOf(H.simple(tea)));
  if (exact) return exact;
  const kind = type || L.kindOf(H.simple(tea));
  if (!kind) throw new Error(`'${tea}' is not in the list, and its type is not clear from the name. Ask the person what type it is, then call again with type set to one of: ${Object.keys(D.TYPES).join(', ')}. tea_list_teas shows the listed teas.`);
  return D.customTea({ id: 'my-asked', name: tea, type: kind });
}
const stored = (tea, list) => list.map((b, i) => ({ id: 'b' + i, tea: tea.id, temp: b.temp_c, ml: b.pot_ml, water: b.water, leaf: Math.round(b.leaf_g / b.pot_ml * 1000) / 10, sec: b.first_steep_s, rating: b.rating, tastes: b.tastes, note: b.comment, at: i + 1 }));
const source = t => ({ name: t.src[0], url: t.src[1], note: t.note });
const reply = data => ({ content: [{ type: 'text', text: JSON.stringify(data, null, 1) }], structuredContent: data });
const annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

function createServer() {
  const server = new McpServer({ name: 'tea-brew-mcp-server', version: '1.0.0' });
  server.registerTool('tea_list_teas', {
    title: 'List teas', annotations,
    description: "List the Chinese and Taiwanese teas the app knows, each with a starting temperature, leaf dose, first steep and the web page those numbers came from.\n\nExamples: \"What oolongs do you know?\" -> type='oolong'. \"Do you have Alishan?\" -> query='Alishan'.\nUse tea_suggest_brew for what to brew next.",
    inputSchema: z.strictObject({ type: TYPE.optional().describe('Only this type of tea'), query: z.string().max(80).optional().describe('Part of an English or Chinese name') }),
    outputSchema: z.object({ count: z.number(), teas: z.array(Tea) }),
  }, async ({ type, query }) => {
    const q = lower(query || ''), teas = D.TEAS.filter(t => (!type || t.type === type) && [t.id, t.name, t.zh].some(x => lower(x).includes(q)))
      .map(t => ({ id: t.id, name: t.name, chinese: t.zh, type: t.type, temp_c: t.temp, leaf_g_per_100ml: t.leaf, first_steep_s: t.first, source: t.src[0], source_url: t.src[1], note: t.note }));
    return reply({ count: teas.length, teas });
  });
  server.registerTool('tea_suggest_brew', {
    title: 'Suggest the next brew', annotations,
    description: "Suggest the next brew of one tea for the person's pot and water, with the reason and source. With no past brews it gives a published starting point. With past brews it changes one thing at a time, or repeats the best one.\n\nGive the numbers and the reason as returned; do not adjust them. If `ask` is not empty, put those questions to the person, then call again with the confirmed faults in `tastes`. Comments never count by themselves.\n\nExample: \"My Longjing was bitter, 80°C, 3 g in 150 ml, two minutes, hard water, 2 out of 5\" -> tea='longjing', pot_ml=150, water='hard', brews=[{temp_c:80, pot_ml:150, water:'hard', leaf_g:3, first_steep_s:120, rating:2, tastes:['bitter']}].",
    inputSchema: z.strictObject({ ...teaArgs, pot_ml: pot.describe('Size of the pot for the next brew, in ml'), water: WATER.describe('Hardness of the water for the next brew. Ask if unknown'), brews: brews.default([]) }),
    outputSchema: z.object({ tea: z.string(), in_list: z.boolean(), temp_c: z.number(), leaf_g: z.number(), steeps_s: z.array(z.number()), rinse_first: z.boolean(), reason: z.string(), basis: z.enum(['source', 'other', 'change', 'repeat', 'best', 'improve', 'explore']), brews_compared: z.number(), ask: z.array(z.object({ brew: z.number(), fault: z.string(), question: z.string() })), tips: z.array(z.object({ text: z.string(), source: z.string() })), source: Source }),
  }, async args => {
    const t = findTea(args), here = { ml: args.pot_ml, water: args.water }, mine = stored(t, args.brews), s = E.suggest(t, here, mine), steeps = Math.min(t.steeps || 4, 8);
    return reply({
      tea: t.name, in_list: !t.custom, temp_c: s.temp, leaf_g: E.grams(s.leaf, here.ml), steeps_s: Array.from({ length: steeps }, (_, i) => E.steepSec(s.sec, t.add, i)), rinse_first: !!t.rinse, reason: s.why, basis: s.from,
      brews_compared: mine.filter(b => b.water === here.water && E.potBand(b.ml) === E.potBand(here.ml)).length,
      ask: args.brews.flatMap((b, i) => E.readComment(H.simple(b.comment)).filter(x => !b.tastes.includes(x)).map(x => ({ brew: i + 1, fault: x, question: ASK[x] }))),
      tips: E.tips(t, here).map(k => TIPS[k]), source: source(t),
    });
  });
  server.registerTool('tea_compare_brews', {
    title: 'Compare past brews', annotations,
    description: "Rank the combinations a person has tried for one tea, best first, and say whether temperature, water or pot size made the difference. A comparison appears only where everything else was the same and each side was brewed at least twice, so an empty `differences` means there is not enough evidence yet. Say so rather than guess.\n\nExample: \"Which way of making my Da Hong Pao worked best?\" with the person's brews.",
    inputSchema: z.strictObject({ ...teaArgs, brews: brews.min(1) }),
    outputSchema: z.object({ tea: z.string(), combinations: z.array(z.object({ temp_c: z.number(), pot: z.string(), water: z.string(), leaf_g_per_100ml: z.number(), first_steep_s: z.number(), average_rating: z.number(), brews: z.number() })), differences: z.array(z.object({ factor: z.string(), clear: z.boolean(), results: z.array(z.object({ value: z.string(), average_rating: z.number(), brews: z.number() })) })) }),
  }, async args => {
    const t = findTea(args), mine = stored(t, args.brews), r1 = x => Math.round(x * 10) / 10;
    return reply({
      tea: t.name, combinations: E.combos(mine).slice(0, 20).map(c => ({ temp_c: c.temp, pot: E.POT[c.pot], water: c.water, leaf_g_per_100ml: c.leaf, first_steep_s: c.sec, average_rating: r1(c.avg), brews: c.n })),
      differences: [['temp', 'water temperature'], ['water', 'water hardness'], ['pot', 'pot size']].flatMap(([k, factor]) => { const r = E.compare(mine, k); return r ? [{ factor, clear: r.gap >= .5, results: r.rows.map(x => ({ value: k === 'temp' ? x.value + '°C' : k === 'pot' ? E.POT[x.value] : x.value, average_rating: r1(x.avg), brews: x.n })) }] : []; }),
    });
  });
  return server;
}
serveStdio(createServer);
console.error('tea-brew-mcp-server is ready'); // stdout carries the protocol
