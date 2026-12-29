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
  const WORDS = {
    bitter: ['bitter', 'bitterness', '苦'],
    dry: ['astringent', 'astringency', 'drying', 'mouth dry', 'dry mouth', 'puckering', 'puckery', 'rough', 'harsh', 'tannic', '涩', '澀'],
    weak: ['weak', 'watery', 'thin', 'bland', 'no flavour', 'no flavor', 'no taste', 'tasteless', 'too light', 'flat', 'like water', 'hardly any taste', 'hardly any flavour', 'could not taste', "couldn't taste", '淡'],
    strong: ['too strong', 'overpowering', 'too heavy', 'too thick', 'stewed', '太浓', '太濃'],
  };
  const NEG = /(\bnot|\bno|\bnever|\bwithout|\bisn't|\bwasn't|\baren't|\bdidn't|\bhardly|\bless|\bno longer|不|没|没有|無|无)\s*(\w+\s+){0,2}$/i;
  function readComment(text) {
    const s = String(text || '').toLowerCase().replace(/[’‘]/g, "'");
    const found = [];
    for (const [taste, words] of Object.entries(WORDS)) {
      let hit = false;
      for (const w of words) {
        const latin = /^[a-z]/.test(w);
        const re = new RegExp(latin ? '\\b' + w + '\\b' : w, 'g');
        for (let m; (m = re.exec(s));) {
          const before = s.slice(0, m.index).split(/[.,;!?。，；！？]|\bbut\b/).pop();
          if (!NEG.test(before)) hit = true;
        }
      }
      if (hit) found.push(taste);
    }
    return found;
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
      return { ...base, from: 'source', why: 'A starting point from a published guide.' };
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

  // Tips that come from measurements or studies. No made-up numbers.
  function tips(tea, here) {
    const out = [];
    if (potBand(here.ml) === 'small') out.push('pot');
    if (here.water === 'hard') out.push(tea.type === 'green' ? 'hardGreen' : 'hard');
    return out;
  }
  const grams = (leaf, ml) => Math.round(leaf * ml / 10) / 10;
  const steepSec = (first, add, i) => first + add * i;
  function validBrew(b) {
    return !!b && typeof b === 'object' && typeof b.id === 'string' && typeof b.tea === 'string' && Object.hasOwn(WATER, b.water) &&
      [[b.temp, 50, 100], [b.ml, 30, 2000], [b.leaf, .1, 20], [b.sec, 1, 3600], [b.rating, 1, 5], [b.at, 0, 9e15]]
        .every(([v, lo, hi]) => typeof v === 'number' && v >= lo && v <= hi) &&
      Array.isArray(b.tastes) && b.tastes.every(x => typeof x === 'string') && typeof b.note === 'string' && b.note.length <= 500;
  }
  const api = { WATER, POT, waterBand, potBand, readComment, tastesOf, combos, compare, suggest, tips, grams, steepSec, validBrew, clamp };
  if (typeof module !== 'undefined') module.exports = api; else root.TeaEngine = api;
})(globalThis);
