// Pure rules: no page, no storage, no network. Same input, same answer.
// A brew is {id, tea, temp, ml, water, leaf, sec, rating 1-5, tastes[], note, at}.
(function (root) {
  const WATER = {
    soft: 'Soft water', medium: 'Medium water', hard: 'Hard water',
  };
  // mg/l calcium carbonate. Edges follow the Drinking Water Inspectorate bands, grouped into three.
  const waterBand = mg => mg <= 100 ? 'soft' : mg <= 200 ? 'medium' : 'hard';
  const potBand = ml => ml <= 120 ? 'small' : ml <= 200 ? 'medium' : 'large';
  const POT = { small: 'small pot (up to 120 ml)', medium: 'medium pot (121 to 200 ml)', large: 'large pot (over 200 ml)' };

  // ---- reading a comment ----
  // English is matched word by word, Chinese phrase by phrase. A fault is dropped when its own clause says it is absent, gone,
  // less than before, or only expected.
  const EN = {
    bitter: /\b(bitter\w*|medicinal|like medicine)\b/g,
    dry: /\b(astringen\w+|puckery|puckering|rough|harsh|tannic|tannins?|sandpaper|chalky|gripp(y|ed)|(mouth|tongue|throat)[- ](\w+ ){0,2}(dry|drying)|dry(ing)?( \w+){0,5} (mouth|tongue|throat)|(was|felt|too|very|bit|slightly|quite|and|little|longer|never|not) dry(ing)?)\b/g,
    weak: /\b(weak\w*|water(y|ed down)|thin|bland|insipid|tasteless|dull|flat|washed out|too (light|mild)|like (hot )?water|just (hot )?water|(no|little|lack\w*|barely any|hardly any|(did|does|do)(n't| not) have (much|any|enough)|not (much|enough)|needs? more|more) (of )?(flavou?r|taste|body|depth)|(barely|hardly|could not|couldn't|can't) taste|not strong enough)\b/g,
    strong: /\b((too|way|overly|far) (\w+ )?(strong|intense|heavy|thick|concentrated|much tea)|overpower\w+|overbearing|over-?brewed|over-?steeped|stewed|like tar|stronger than)\b/g,
  };
  const ZH = {
    bitter: /苦/g,
    dry: /涩|澀|收敛|锁喉|(舌头|舌面|嘴巴|嘴|口腔|喉咙|喉)[^，。]{0,3}(干|燥)|发干/g,
    weak: /(太|偏|有点|有点儿|有些|很|好|挺|蛮|比较|较|略|略微|稍|稍微|微微|过于|更|越来越|特别|非常|十分|味道?|滋味|茶汤|口感)淡(?![淡甜雅香苦涩然定])|淡了|淡得|寡淡|平淡|没(有)?(什么|啥|多少|太多)?(茶)?(味|滋味)|水味|像(白)?开水|像水|不够浓|单薄|味道不足|茶味不足|(太|偏|有点|有些|比较|较|略)薄(?!荷)/g,
    strong: /太浓|太濃|过浓|浓得|有点浓|太重|过重|有点重|酽|太厚/g,
  };
  const ABSENT = /\b(no|not|never|without|neither|nor|isn't|wasn't|aren't|weren't|didn't|doesn't|hardly|barely|less|least|free of|expect\w*|worried|afraid|thought)\b|\bn't\b/;
  const GONE = /^\s*(\w+ ){0,3}(gone|disappear\w*|vanish\w*|fade[sd]?|faded away)\b/;
  // Pale in colour, or light on sweetness or scent, is not a weak brew.
  const ZH_OTHER = /(甜|香|苦|涩|酸|烟|色|回甘|花|果)[^，。]{0,4}$/;
  const ZH_ABSENT = /(不(?!太舒|过)|没有?|沒有?|无|無|不再|少了|怕|以为|担心)[^，。]{0,6}$/, ZH_GONE = /^[^，。]{0,4}(没有了|没了|消失|不见|退去|减少)/;
  function readComment(text) {
    const s = String(text || '').toLowerCase().replace(/[’‘]/g, "'"), found = new Set();
    for (const clause of s.split(/[.,;:!?。，；：！？\n]|\bbut\b|\bthen\b|但/)) {
      for (const [taste, re] of Object.entries(EN)) for (const m of clause.matchAll(re)) {
        // "not strong enough" and "no flavour" carry their own "no", so only the words before the match can cancel it.
        if (!ABSENT.test(clause.slice(0, m.index)) && !/^(never|not|longer) dry/.test(m[0]) && !GONE.test(clause.slice(m.index + m[0].length))) found.add(taste);
      }
      for (const [taste, re] of Object.entries(ZH)) for (const m of clause.matchAll(re))
        if (!(taste === 'weak' && /淡/.test(m[0]) && ZH_OTHER.test(clause.slice(0, m.index) + m[0].replace(/淡.*/, ''))) && !ZH_ABSENT.test(clause.slice(0, m.index)) && !ZH_GONE.test(clause.slice(m.index + m[0].length))) found.add(taste);
    }
    return Object.keys(EN).filter(x => found.has(x));
  }
  // Only what the person chose or confirmed counts. readComment is a guess, so the page asks about it instead.
  const tastesOf = b => (b.tastes || []).filter(x => x !== 'good');

  // ---- comparing combinations ----
  const comboKey = b => [b.temp, potBand(b.ml), b.water, b.leaf, b.sec].join('|');
  function combos(brews) {
    const m = new Map();
    for (const b of brews) {
      const k = comboKey(b);
      if (!m.has(k)) m.set(k, { key: k, temp: b.temp, pot: potBand(b.ml), water: b.water, leaf: b.leaf, sec: b.sec, sum: 0, n: 0, last: 0 });
      const c = m.get(k); c.sum += b.rating; c.n++; c.last = Math.max(c.last, b.at);
    }
    // One great cup should not beat three good ones, so each average is pulled towards 3 by one imaginary brew.
    return [...m.values()].map(c => ({ ...c, avg: c.sum / c.n, score: (c.sum + 3) / (c.n + 1) }))
      .sort((a, b) => b.score - a.score || b.n - a.n || b.last - a.last);
  }

  // Compares one factor while every other factor is the same.
  function compare(brews, factor) {
    const val = b => factor === 'pot' ? potBand(b.ml) : b[factor];
    const rest = b => ['temp', 'pot', 'water', 'leaf', 'sec'].filter(f => f !== factor).map(f => f === 'pot' ? potBand(b.ml) : b[f]).join('|');
    const groups = {};
    for (const b of brews) ((groups[rest(b)] ||= {})[val(b)] ||= []).push(b.rating);
    let best = null;
    for (const g of Object.values(groups)) {
      const rows = Object.entries(g).filter(([, r]) => r.length >= 2)
        .map(([value, r]) => ({ value, n: r.length, avg: r.reduce((a, x) => a + x, 0) / r.length })).sort((a, b) => b.avg - a.avg);
      if (rows.length < 2) continue;
      const gap = rows[0].avg - rows[rows.length - 1].avg;
      if (!best || gap > best.gap) best = { factor, rows, gap };
    }
    return best;
  }

  // ---- what to brew next ----
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const start = tea => ({ temp: tea.temp, leaf: tea.leaf, sec: tea.first });
  const same = (a, b) => a.temp === b.temp && a.leaf === b.leaf && a.sec === b.sec;
  function moves(c, tastes, tea) {
    const shorter = Math.max(3, c.sec - Math.max(5, Math.round(c.sec * .25 / 5) * 5));
    const longer = Math.min(Math.max(60, tea.first * 3), c.sec + Math.max(5, Math.round(c.sec * .25 / 5) * 5));
    const cooler = Math.max(tea.temp - 15, 70, c.temp - 5), hotter = Math.min(100, c.temp + 5);
    const lessLeaf = Math.max(1, +(c.leaf - .5).toFixed(1)), moreLeaf = Math.min(10, +(c.leaf + .5).toFixed(1));
    const T = (temp, why) => ({ ...c, temp, why, lever: 'temp' }), S = (sec, why) => ({ ...c, sec, why, lever: 'sec' }), L = (leaf, why) => ({ ...c, leaf, why, lever: 'leaf' });
    let list = [];
    if (tastes.includes('bitter')) list = [T(cooler, 'It was bitter, so try cooler water.'), S(shorter, 'It was bitter, so try a shorter steep.'), L(lessLeaf, 'It was bitter, so try a little less leaf.')];
    else if (tastes.includes('dry')) list = [S(shorter, 'It left your mouth dry, so try a shorter steep.'), T(cooler, 'It left your mouth dry, so try cooler water.'), L(lessLeaf, 'It left your mouth dry, so try a little less leaf.')];
    else if (tastes.includes('strong')) list = [S(shorter, 'It was too strong, so try a shorter steep.'), L(lessLeaf, 'It was too strong, so try a little less leaf.')];
    else if (tastes.includes('weak')) list = [S(longer, 'It was weak, so try a longer steep.'), T(hotter, 'It was weak, so try hotter water.'), L(moreLeaf, 'It was weak, so try a little more leaf.')];
    return list.filter(m => !same(m, c));
  }
  // One small change when the person gave no reason. Temperature first, because it is the easiest to repeat exactly.
  function explore(c, tea) {
    const step = Math.max(5, Math.round(c.sec * .25 / 5) * 5), say = 'You did not say what was off, so this changes one thing: ';
    return [{ ...c, temp: Math.max(tea.temp - 15, 70, c.temp - 5), why: say + 'cooler water.' }, { ...c, temp: Math.min(100, c.temp + 5), why: say + 'hotter water.' },
      { ...c, sec: Math.min(Math.max(60, tea.first * 3), c.sec + step), why: say + 'a longer steep.' }, { ...c, sec: Math.max(3, c.sec - step), why: say + 'a shorter steep.' }]
      .filter(m => !same(m, c) && m.temp >= Math.max(tea.temp - 15, 70));
  }
  // here = {ml, water}. Only brews of this tea with a similar pot and the same water are used.
  function suggest(tea, here, brews) {
    const mine = brews.filter(b => b.tea === tea.id && b.water === here.water && potBand(b.ml) === potBand(here.ml)).sort((a, b) => a.at - b.at);
    const base = start(tea);
    if (!mine.length) {
      const elsewhere = combos(brews.filter(b => b.tea === tea.id)).find(c => c.avg >= 4);
      if (elsewhere) return { temp: elsewhere.temp, leaf: elsewhere.leaf, sec: elsewhere.sec, from: 'other', why: 'You liked this with a different pot or water. See if it holds up here.' };
      return { ...base, from: 'source', why: tea.pack ? 'A starting point from the instructions you pasted.' : 'A starting point from a published guide.' };
    }
    const top = combos(mine)[0], last = mine[mine.length - 1];
    const best = { temp: top.temp, leaf: top.leaf, sec: top.sec };
    const tried = c => mine.some(b => same({ temp: b.temp, leaf: b.leaf, sec: b.sec }, c));
    const topBrews = mine.filter(b => same(b, best));
    if (top.avg >= 4 && top.n >= 2) {
      // Liked, but the same fault keeps coming up: offer one untried change, and leave the best in place if it is worse.
      const fault = ['bitter', 'dry', 'strong', 'weak'].find(x => topBrews.filter(b => tastesOf(b).includes(x)).length * 2 >= top.n);
      const next = fault && moves(best, [fault], tea).find(m => !tried(m));
      if (next) return { ...next, from: 'improve', why: `You like your best so far, at ${top.avg.toFixed(1)} out of 5, but one thing keeps coming up. ${next.why}` };
    }
    if (top.avg >= 4 && top.n >= 2) return { ...best, from: 'best', why: `Your best so far: ${top.avg.toFixed(1)} out of 5 over ${top.n} brews.` };
    if (top.avg >= 4) return { ...best, from: 'repeat', why: 'You liked this once. Brew it again to be sure.' };
    // Work from the best combination, not simply the latest one, and never offer a combination already tried.
    for (const b of [...topBrews.reverse(), last]) {
      const next = moves({ temp: b.temp, leaf: b.leaf, sec: b.sec }, tastesOf(b), tea).find(m => !tried(m));
      if (next) return { ...next, from: 'change' };
    }
    if (!tried(base)) return { ...base, from: 'source', why: 'You have not tried the published starting point yet.' };
    for (const c of combos(mine)) {
      const next = explore({ temp: c.temp, leaf: c.leaf, sec: c.sec }, tea).find(m => !tried(m));
      if (next) return { ...next, from: 'explore' };
    }
    return { ...best, from: 'best', why: 'You have tried everything near this. It is your highest rated so far.' };
  }

  // ---- the guided test ----
  // Compares two temperatures, two waters or two pots: four brews, two each way, with everything else the same. The order is
  // a, b, b, a (then the reverse for the next four), so getting better at brewing, or the leaves ageing, helps both equally.
  // ml, water and temp are what the person normally uses; the factor under test takes the value a or b instead.
  // The gap of 10 degrees is a choice, not a finding: smaller gaps are harder to taste.
  const GAP = 10, KEY = { temp: 'temp', water: 'water', pot: 'ml' };
  function startTrial(tea, here, brews, at, factor = 'temp', b) {
    const s = suggest(tea, here, brews), hot = s.temp - GAP >= 70 ? s.temp : Math.min(100, s.temp + GAP);
    const [x, y] = factor === 'temp' ? [hot, hot - GAP] : [here[KEY[factor]], b];
    return { tea: tea.id, factor, a: x, b: y, temp: s.temp, ml: here.ml, water: here.water, leaf: s.leaf, sec: s.sec, rounds: 1, brews: [], at };
  }
  // The pot, water and temperature for one brew of the test.
  const trialSetup = (t, value) => ({ temp: t.temp, ml: t.ml, water: t.water, [KEY[t.factor]]: value });
  // A pot has to fall in another size group, or the results page would treat both pots as the same.
  const trialOptions = (factor, here, pots) => factor === 'water' ? Object.keys(WATER).filter(w => w !== here.water) : factor === 'pot' ? pots.filter(p => potBand(p) !== potBand(here.ml)) : [];
  const trialBrews = (trial, brews) => brews.filter(b => trial.brews.includes(b.id));
  // The brews still to make, in order. A deleted brew goes back on the list.
  function trialSteps(trial, brews) {
    const made = trialBrews(trial, brews).sort((x, y) => x.at - y.at), { a, b } = trial, key = KEY[trial.factor];
    return [a, b, b, a, ...(trial.rounds > 1 ? [b, a, a, b] : [])].map(value => { const i = made.findIndex(m => m[key] === value), rating = i >= 0 ? made.splice(i, 1)[0].rating : 0; return { value, done: i >= 0, rating }; });
  }
  const trialNext = (trial, brews) => trialSteps(trial, brews).find(s => !s.done) || null;
  // 'clear' only when every cup one way beat every cup the other way. Averages alone would hide mixed scores.
  function trialResult(trial, brews) {
    if (trialNext(trial, brews)) return null;
    const rows = [trial.a, trial.b].map(value => { const r = trialBrews(trial, brews).filter(b => b[KEY[trial.factor]] === value).map(b => b.rating); return { value, n: r.length, avg: r.reduce((a, x) => a + x, 0) / r.length, lo: Math.min(...r), hi: Math.max(...r) }; }).sort((a, b) => b.avg - a.avg);
    return { rows, kind: rows[0].avg === rows[1].avg ? 'same' : rows[0].lo > rows[1].hi ? 'clear' : 'lean' };
  }
  // Tests saved by the first version held only two temperatures.
  const readTrial = t => t && typeof t === 'object' && !t.factor && t.hot ? { tea: t.tea, factor: 'temp', a: t.hot, b: t.cool, temp: t.hot, ml: t.ml, water: t.water, leaf: t.leaf, sec: t.sec, rounds: t.rounds, brews: t.brews, at: t.at } : t;
  function validTrial(t) {
    const num = (v, lo, hi) => typeof v === 'number' && v >= lo && v <= hi;
    return !!t && typeof t === 'object' && typeof t.tea === 'string' && Object.hasOwn(KEY, t.factor) && Object.hasOwn(WATER, t.water) && (t.rounds === 1 || t.rounds === 2) &&
      (t.factor === 'temp' ? num(t.a, 60, 100) && t.a - t.b === GAP : t.factor === 'water' ? t.a === t.water && Object.hasOwn(WATER, t.b) && t.b !== t.a : t.a === t.ml && num(t.b, 30, 2000) && potBand(t.a) !== potBand(t.b)) &&
      [[t.temp, 50, 100], [t.ml, 30, 2000], [t.leaf, .1, 20], [t.sec, 1, 3600], [t.at, 0, 9e15]].every(x => num(...x)) &&
      Array.isArray(t.brews) && t.brews.length <= 50 && t.brews.every(x => typeof x === 'string');
  }

  // Tips that come from measurements or studies. No made-up numbers.
  function tips(tea, here) {
    const out = [];
    if (potBand(here.ml) === 'small') out.push('pot');
    if (here.water === 'hard') out.push(tea.type === 'green' ? 'hardGreen' : 'hard');
    return out;
  }
  const grams = (leaf, ml) => Math.round(leaf * ml / 10) / 10;
  // When a guide lists each steep, the times past its list keep growing by the last step it gave.
  function steepSec(first, add, i) {
    if (!Array.isArray(add)) return first + add * i;
    const at = add[Math.min(i, add.length) - 1] ?? 0, grow = add.length > 1 ? Math.max(0, add.at(-1) - add.at(-2)) : 0;
    return Math.max(3, first + at + Math.max(0, i - add.length) * grow);
  }
  function validBrew(b) {
    return !!b && typeof b === 'object' && typeof b.id === 'string' && typeof b.tea === 'string' && Object.hasOwn(WATER, b.water) &&
      [[b.temp, 50, 100], [b.ml, 30, 2000], [b.leaf, .1, 20], [b.sec, 1, 3600], [b.rating, 1, 5], [b.at, 0, 9e15]]
        .every(([v, lo, hi]) => typeof v === 'number' && v >= lo && v <= hi) &&
      Array.isArray(b.tastes) && b.tastes.every(x => typeof x === 'string') && typeof b.note === 'string' && b.note.length <= 500;
  }
  const api = { WATER, POT, waterBand, potBand, readComment, tastesOf, combos, compare, suggest, tips, grams, steepSec, validBrew, clamp, startTrial, trialSteps, trialNext, trialResult, trialSetup, trialOptions, readTrial, validTrial };
  if (typeof module !== 'undefined') module.exports = api; else root.TeaEngine = api;
})(globalThis);
