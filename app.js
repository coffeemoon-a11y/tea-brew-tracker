{
const $ = id => document.getElementById(id), D = TeaData, E = TeaEngine, L = TeaLink, C = TeaCard, H = TeaLang, T = H.T, KEY = 'teabrew.v1';
const TASTES = [['good', 'Nothing, it was good'], ['bitter', 'Bitter'], ['dry', 'Mouth-drying'], ['weak', 'Weak'], ['strong', 'Too strong']];
const STAR = ['Poor', 'So-so', 'Fine', 'Good', 'Superb'], NAME = Object.fromEntries(TASTES);
const POTS = [60, 80, 100, 120, 150, 200, 300];
let st = { tea: 'da-hong-pao', ml: 100, water: null, brews: [], custom: [], cards: [], trials: [], v: 2 }, stored = true;
const okTea = c => c && typeof c.id === 'string' && /^my-/.test(c.id) && typeof c.name === 'string' && c.name && c.name.length <= 60 && Object.hasOwn(D.TYPES, c.type);
const within = (v, lo, hi) => typeof v === 'number' && v >= lo && v <= hi;
function cleanTea(c) {
  const t = { id: c.id, name: c.name, type: c.type };
  if (typeof c.url === 'string' && c.url.length <= 500 && /^https:\/\//.test(c.url)) t.url = c.url;
  if (D.TEAS.some(x => x.id === c.like && x.type === c.type)) t.like = c.like;
  if (within(c.temp, 50, 100)) t.temp = c.temp;
  if (within(c.leaf, .1, 20)) t.leaf = c.leaf;
  if (within(c.first, 1, 1800)) t.first = c.first;
  return t;
}
function clean(o) {
  if (!o || !Array.isArray(o.brews)) return null;
  const custom = (Array.isArray(o.custom) ? o.custom : []).filter(okTea).map(cleanTea);
  const ids = new Set([...D.TEAS, ...custom].map(t => t.id));
  return { tea: ids.has(o.tea) ? o.tea : 'da-hong-pao', ml: o.ml >= 30 && o.ml <= 2000 ? +o.ml : 100, // Version 1 chose hard water for everyone, so it only counts if a brew was saved with it.
    water: Object.hasOwn(E.WATER, o.water) && (o.v >= 2 || o.brews.length) ? o.water : null, v: 2,
    brews: o.brews.filter(b => E.validBrew(b) && ids.has(b.tea)), custom,
    trials: (Array.isArray(o.trials) ? o.trials : []).map(E.readTrial).filter((t, i, all) => E.validTrial(t) && ids.has(t.tea) && all.findIndex(x => x?.tea === t.tea) === i),
    cards: (Array.isArray(o.cards) ? o.cards : []).map(C.clean).filter(Boolean).slice(0, 200) };
}
try { st = clean(JSON.parse(localStorage.getItem(KEY))) || st; } catch { }
function persist() { try { localStorage.setItem(KEY, JSON.stringify(st)); stored = true; } catch { stored = false; } }

const teas = () => [...D.TEAS, ...st.custom.map(D.customTea)];
const tea = () => teas().find(t => t.id === st.tea) || D.TEAS[0];
// Listed teas have a Chinese name. A tea somebody added keeps the name they typed.
const called = t => t.custom ? t.name : T(t.name);
const waterName = k => T(E.WATER[k].toLowerCase()), grams = (leaf, ml) => T`${E.grams(leaf, ml)} g`;
const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const time = s => s >= 60 ? Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') : T`${s} s`;
let plan, cur, rating = 0, picked = new Set(), steep = 0, end = 0, tick = 0, lock = null, audio = null;

function chips(box, rows, on, click) {
  box.replaceChildren(...rows.map(([v, label]) => { const b = el('button', { type: 'button', textContent: label, onclick: () => click(v) }); b.setAttribute('aria-pressed', on(v)); return b; }));
}
function drawTeas() {
  const g = {}; for (const t of teas()) (g[t.type] ||= []).push(t);
  $('tea').replaceChildren(...Object.entries(g).map(([k, list]) => { const o = el('optgroup', { label: T(D.TYPES[k].label) }); o.append(...list.map(t => new Option(called(t), t.id))); return o; }));
  $('tea').value = st.tea; drawMine();
}
function setup() {
  chips($('pots'), POTS.map(p => [p, T`${p} ml`]), v => v === st.ml, v => { st.ml = v; changed(); });
  chips($('waters'), Object.entries(E.WATER).map(([k, v]) => [k, T(v.replace(' water', ''))]), v => v === st.water, v => { st.water = v; changed(); });
  if (document.activeElement !== $('ml')) $('ml').value = st.ml;
}
// At most one temperature test for each tea. Its brews only count in the pot and water the test asks for.
const trial = () => st.trials.find(x => x.tea === st.tea);
const fitsTrial = (x, value) => { const s = E.trialSetup(x, value); return s.ml === st.ml && s.water === st.water; };
const drafting = () => !!(rating || picked.size || $('note').value.trim());
// `trying` is the card whose numbers are on the Brew page. It stays until the brew is saved or put back.
let trying = null;
const midBrew = () => !!(end || steep || trying || drafting());
function changed() { persist(); setup(); replan(); }
// A brew in progress keeps its numbers and its timer. Only a new tea or a saved brew starts afresh.
function replan(fresh) {
  const x = trial(), step = x && E.trialNext(x, st.brews), next = step && fitsTrial(x, step.value);
  plan = next ? { temp: E.trialSetup(x, step.value).temp, leaf: x.leaf, sec: x.sec, trial: x, value: step.value } : E.suggest(tea(), st, st.brews);
  if (fresh) trying = null;
  if (fresh || !cur || !midBrew()) { cur = { temp: plan.temp, leaf: plan.leaf, sec: plan.sec }; stopTimer(); steep = 0; }
  drawTea(); drawPlan(); drawResults(); drawTrial();
}
// Each tea keeps its own unsaved rating, so it can never be saved to another tea.
const drafts = new Map();
function pickTea(id) {
  const was = { id: st.tea, ml: st.ml, water: st.water, cur, steep, end, name: called(tea()) }, had = drafting(), ran = !!end;
  drafts.set(was.id, { rating, picked: [...picked], refused: [...refused], note: $('note').value, cur, steep });
  if (trial() && E.trialNext(trial(), st.brews)) { usual(trial()); setup(); }
  st.tea = id; persist(); replan(true);
  const d = drafts.get(id);
  rating = d?.rating || 0; picked = new Set(d?.picked); refused = new Set(d?.refused); $('note').value = d?.note || '';
  if (d && drafting()) { cur = d.cur; steep = d.steep; drawPlan(); }
  $('tea').value = id; drawRate();
  if (ran || had) toast((ran ? T('Timer stopped. ') : '') + (had ? T`Your unsaved rating is kept with ${was.name}.` : T('You changed the tea.')),
    () => { pickTea(was.id); st.ml = was.ml; st.water = was.water; changed(); cur = was.cur; steep = was.steep; if (was.end > Date.now()) startTimer(was.end); drawPlan(); });
}
function drawTea() {
  const t = tea(), n = st.brews.filter(b => b.tea === t.id).length;
  $('zh').textContent = H.lang === 'en' ? t.zh : t.custom ? '' : t.name; $('zh').lang = H.lang === 'en' ? 'zh-Hans' : 'en'; $('liquor').setAttribute('fill', t.liquor);
  $('count').textContent = n === 1 ? T('1 brew saved') : n ? T`${n} brews saved` : T('No brews saved yet');
}
const FIELDS = [['temp', 'Water', c => c.temp + '°C', 1, 50, 100], ['leaf', 'Leaf', c => grams(c.leaf, st.ml), 0, .1, 20], ['sec', 'First steep', c => time(c.sec), 0, 1, 1800]];
function bump(k, dir) {
  if (k === 'temp') cur.temp = E.clamp(cur.temp + dir * 5, 50, 100);
  if (k === 'leaf') cur.leaf = E.clamp(+(cur.leaf + dir * .5).toFixed(1), .5, 20);
  if (k === 'sec') cur.sec = E.clamp(cur.sec + dir * (cur.sec + (dir < 0 ? -1 : 0) >= 60 ? 15 : 5), 5, 1800);
  if (k === 'sec') { if (end) toast(T('Timer stopped, because you changed the steep time.')); stopTimer(); steep = 0; }
  drawPlan();
}
function drawPlan() {
  const t = tea(), focus = document.activeElement?.dataset?.b;
  const own = cur.temp !== plan.temp || cur.leaf !== plan.leaf || cur.sec !== plan.sec;
  $('why').textContent = trying ? T`From a card, made in ${trying.ml} ml with ${waterName(trying.water)}. The leaf is scaled to your pot.` + (st.water && st.water !== trying.water ? T(' Your water is different, so it may taste different.') : '') : plan.trial ? (own ? T('These are not the numbers for the test, so this brew will not count in it.') : T`Next in your test: ${TRIAL[plan.trial.factor].long(plan.value)}. Use fresh leaves.`) : own && midBrew() ? T('These are the numbers for the brew you are making.') : own ? T('Your own numbers.') : T(plan.why);
  $('nums').replaceChildren(...FIELDS.map(([k, label, show]) => {
    const b = (d, s) => { const x = el('button', { type: 'button', textContent: s, onclick: () => bump(k, d) }); x.dataset.b = k + d; x.setAttribute('aria-label', (d < 0 ? T('Less: ') : T('More: ')) + T(label)); return x; };
    return el('div', { className: 'num' }, el('span', { textContent: T(label) }), el('div', { className: 'step' }, b(-1, '−'), el('b', { textContent: show(cur) }), b(1, '+')));
  }));
  if (focus) document.querySelector(`[data-b="${focus}"]`)?.focus();
  $('rinse').textContent = t.rinse ? T('Rinse the leaves quickly with hot water first, and pour that away.') : '';
  $('reset').hidden = !own && !trying;
  const a = el('a', { href: t.src[1], textContent: t.src[0] });
  const got = t.pack ? stepText(st.custom.find(c => c.id === t.id)) : '';
  $('source').replaceChildren(...(t.url ? [el('a', { href: t.url, textContent: T('Product page') }), T('. ')] : []), ...(got ? [T`From your instructions: ${got}. The rest: `] : [T('Starting point: ')]), a, T('. ') + T(t.note));
  const say = {
    pot: ['Warm a small pot well. In ', ['one test', 'https://hojotea.com/en-en/blogs/blog/posts-1089'], ', boiling water in a cold 100 ml pot fell to 79°C after a minute, against 85°C in a 300 ml pot. Rinsing the smallest pot twice with boiling water kept it at 89°C.'],
    hard: ['Hard water can make tea more drying and dull its other flavours, according to ', ['studies summarised by Barista Hustle', 'https://www.baristahustle.com/water-chemistry-for-tea/'], '. Try the same brew once with softer bottled water and compare.'],
    hardGreen: ['Hard water affects green tea more than black tea, according to ', ['studies summarised by Barista Hustle', 'https://www.baristahustle.com/water-chemistry-for-tea/'], '. Try the same brew once with softer bottled water and compare.'],
  };
  $('tips').replaceChildren(...E.tips(t, st).map(k => { const [x, [n, u], y] = say[k]; return el('p', {}, T(x), el('a', { href: u, textContent: T(n) }), T(y)); }));
  drawTimer();
}

// ---- timer: works from the end time, so a locked or slowed phone still shows the right figure ----
const dur = () => E.steepSec(cur.sec, tea().add, steep);
function drawTimer() {
  const t = tea(), left = end ? Math.max(0, Math.ceil((end - Date.now()) / 1000)) : dur();
  const done = t.steeps && steep >= t.steeps;
  $('tlabel').textContent = done ? T`Steep ${steep + 1}, past what the guide expects` : t.steeps ? T`Steep ${steep + 1} of about ${t.steeps}` : T`Steep ${steep + 1}, until the taste fades`;
  $('clock').textContent = time(left); $('fill').style.width = (end ? 100 - left / dur() * 100 : 0) + '%';
  $('go').textContent = end ? T('Stop') : T`Start steep ${steep + 1}`; $('again').hidden = !steep && !end;
}
function stopTimer() { clearInterval(tick); end = 0; document.body.classList.remove('on'); lock?.release?.().catch(() => { }); lock = null; }
function beep() {
  try { for (const d of [0, .25, .5]) { const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = 880; o.connect(g).connect(audio.destination); const t = audio.currentTime + d; g.gain.setValueAtTime(.25, t); g.gain.exponentialRampToValueAtTime(.001, t + .2); o.start(t); o.stop(t + .2); } } catch { }
  try { navigator.vibrate?.([200, 100, 200]); } catch { }
}
$('go').onclick = () => {
  if (end) { stopTimer(); return drawTimer(); }
  try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch { }
  startTimer(Date.now() + dur() * 1000);
};
function startTimer(at) {
  clearInterval(tick); end = at; document.body.classList.add('on');
  navigator.wakeLock?.request('screen').then(l => { if (end) lock = l; else l.release(); }).catch(() => { });
  tick = setInterval(() => { if (Date.now() >= end) { stopTimer(); beep(); steep++; toast(T`Pour now. Steep ${steep} is done.`); } drawTimer(); }, 200);
  drawTimer();
}
$('again').onclick = () => { stopTimer(); steep = 0; drawTimer(); };

// ---- rating ----
function drawRate() {
  $('ratehead').textContent = T`How was the ${called(tea())}?`;
  $('stars').replaceChildren(...STAR.map((s, i) => { const b = el('button', { type: 'button', onclick: () => { rating = i + 1; drawRate(); $('stars').children[i].focus(); } }, String(i + 1), el('small', { textContent: T(s) })); b.setAttribute('aria-pressed', rating === i + 1); return b; }));
  chips($('tastes'), TASTES.map(([k, v]) => [k, T(v)]), v => picked.has(v), v => { if (picked.has(v)) picked.delete(v); else { if (v === 'good') picked.clear(); else picked.delete('good'); picked.add(v); } drawRate(); });
  hear();
}
// The comment reader often guesses wrong, so its guess is only a question. Nothing counts until the person says yes.
const ASK = { bitter: 'Was it bitter?', dry: 'Did it dry your mouth?', weak: 'Was it weak?', strong: 'Was it too strong?' };
let refused = new Set(), asked = '';
function hear() {
  const r = E.readComment(H.simple($('note').value)).filter(x => !picked.has(x) && !refused.has(x));
  if (r.join() === asked) return;
  asked = r.join();
  const answer = (x, yes) => {
    if (yes) { picked.delete('good'); picked.add(x); } else refused.add(x);
    drawRate(); ($('heard').querySelector('button') || $('save')).focus();
  };
  $('heard').replaceChildren(...r.map(x => {
    const b = (text, yes, cls) => { const e = el('button', { type: 'button', textContent: text, className: cls, onclick: () => answer(x, yes) }); e.setAttribute('aria-label', text + T(', ') + T(ASK[x])); return e; };
    return el('div', { className: 'ask' }, el('span', { textContent: T(ASK[x]) }), b(T('Yes'), true, ''), b(T('No'), false, ''));
  }));
  if (r.length) $('heard').append(el('p', { className: 'small', textContent: T('Your answer changes the next suggestion. If you skip this, the comment is only kept as a note.') }));
}
let skipWhy = false;
$('note').oninput = hear;
$('save').onclick = () => {
  if (!rating) { toast(T('Choose a rating from 1 to 5 first.')); $('stars').children[0].focus(); return; }
  if (!st.water) { toast(T('Choose soft, medium or hard water first, so this brew is compared fairly.')); $('waters').children[0].focus(); return; }
  if (rating <= 3 && !picked.size && !skipWhy) { skipWhy = true; toast(T('What was off? Choose one for a better next idea, or press Save again.')); $('tastes').children[0].focus(); return; }
  const b = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), tea: st.tea, temp: cur.temp, ml: st.ml, water: st.water, leaf: cur.leaf, sec: cur.sec, rating, tastes: [...picked], note: $('note').value.trim(), at: Date.now() };
  const x = !trying && plan.trial; if (x && b.temp === plan.temp && b.leaf === plan.leaf && b.sec === plan.sec) x.brews.push(b.id);
  st.brews.push(b); const counted = x && x.brews.includes(b.id), ended = counted && E.trialResult(x, st.brews);
  if (ended) usual(x); else if (counted) setStep(x);
  persist(); setup(); drafts.delete(st.tea); skipWhy = false; rating = 0; picked.clear(); refused.clear(); $('note').value = ''; replan(true); drawRate();
  toast(stored && ended ? T('Saved. Your test is finished.') : stored ? T`Saved. Next idea: ${plan.temp}°C, ${grams(plan.leaf, st.ml)}, ${time(plan.sec)}.` : T('This browser would not store the brew. Copy your brews before you close the page.'));
  $(ended ? 'trial' : 'why').scrollIntoView({ block: 'center' });
};

// ---- guided test ----
const TRIAL = {
  temp: { title: 'Temperature test', pick: 'Temperature', only: 'Use fresh leaves each time, and change only the temperature.', short: v => v + '°C', long: v => v + '°C' },
  water: { title: 'Water test', pick: 'Water', only: 'Use fresh leaves each time, and change only the water.', short: v => T(E.WATER[v].replace(' water', '')), long: waterName },
  pot: { title: 'Pot size test', pick: 'Pot size', only: 'Use fresh leaves each time, and change only the pot.', short: v => T`${v} ml`, long: v => T`the ${v} ml pot` },
};
let ask = 'temp', other = {};
// A water or pot test sets the page to what each brew needs. Afterwards the person's usual pot and water come back, so the
// next brew of any tea is not recorded with the wrong ones.
function setStep(x) { const s = E.trialSetup(x, E.trialNext(x, st.brews).value); st.ml = s.ml; st.water = s.water; }
function usual(x) { if (x && [x.a, x.b].some(v => fitsTrial(x, v))) { st.ml = x.ml; st.water = x.water; } }
function drawOffer() {
  const opts = E.trialOptions(ask, st, POTS); if (!opts.includes(other[ask])) other[ask] = ask === 'water' && st.water !== 'soft' ? 'soft' : opts.at(-1);
  const b = other[ask], kinds = el('div', { className: 'chips' }), ways = el('div', { className: 'chips' }), x = E.startTrial(tea(), st, st.brews, 0);
  const pick = (box, rows, on, set) => chips(box, rows, on, v => { set(v); drawOffer(); [...$('offer').querySelectorAll('.chips')][box === kinds ? 0 : 1].querySelector('[aria-pressed=true]')?.focus(); });
  pick(kinds, Object.entries(TRIAL).map(([k, v]) => [k, T(v.pick)]), v => v === ask, v => { ask = v; });
  pick(ways, opts.map(v => [v, TRIAL[ask].short(v)]), v => v === b, v => { other[ask] = v; });
  const group = (legend, box) => el('fieldset', {}, el('legend', { textContent: T(legend) }), box);
  const text = ask === 'temp' ? T`Brew this tea four times, twice at ${x.a}°C and twice at ${x.b}°C, and change nothing else. The app then shows which you liked more.`
    : ask === 'pot' ? T`Brew this tea four times, twice in your ${st.ml} ml pot and twice in a ${b} ml pot, with the same leaf for every 100 ml. The app then shows which you liked more.`
    : st.water ? T`Brew this tea four times, twice with ${waterName(st.water)} and twice with ${waterName(b)}, and change nothing else. You need both, such as your tap water and a bottled water. The app then shows which you liked more.` : T('Choose the water you normally use at the top of this page first.');
  $('offer').replaceChildren(el('h2', { textContent: T('Find what suits you') }), group('What do you want to compare?', kinds), ...(ask === 'temp' || ask === 'water' && !st.water ? [] : [group('Compare with', ways)]), el('p', { textContent: text }), btn(T('Start the test'), startTrial, 'start'));
}
function drawTrial() {
  const x = trial(), t = tea();
  if (!x) { $('trial').replaceChildren(); return drawOffer(); }
  $('offer').replaceChildren();
  const k = TRIAL[x.factor], res = E.trialResult(x, st.brews), head = el('h2', { textContent: T(k.title) });
  const end = text => btn(text, () => { const was = { trials: st.trials, ml: st.ml, water: st.water }; st.trials = st.trials.filter(y => y !== x); if (!res) usual(x); changed(); toast(T('Test closed. Its brews are still saved.'), () => { Object.assign(st, was); changed(); }); $('offer').querySelector('.start')?.focus({ preventScroll: true }); });
  const steps = E.trialSteps(x, st.brews), at = steps.findIndex(s => !s.done);
  const cups = el('ol', { className: 'cups' }, ...steps.map((s, i) => {
    const cup = el('i'); if (s.done) cup.style.background = t.liquor; cup.setAttribute('aria-hidden', 'true');
    return el('li', { className: i === at ? 'next' : '' }, el('b', { textContent: k.short(s.value) }), cup, el('span', { textContent: res ? s.rating + ' / 5' : s.done ? T('Done') : i === at ? T('Next') : T('Later') }));
  }));
  if (!res) {
    const need = E.trialSetup(x, steps[at].value), fits = fitsTrial(x, steps[at].value);
    return $('trial').replaceChildren(head, el('p', { textContent: T`Brew ${at + 1} of ${steps.length}.` + ' ' + T(k.only) }), cups,
      ...(fits ? [] : [el('p', { textContent: T`This step uses a ${need.ml} ml pot and ${waterName(need.water)}. Brews made another way will not count in the test.` })]),
      el('div', { className: 'row' }, ...(fits ? [] : [btn(T('Use this pot and water'), () => { setStep(x); changed(); }, 'main')]), end(T('End the test'))));
  }
  const [a] = res.rows;
  const say = res.kind === 'same' ? T('You liked both equally. Use whichever is easier.') : res.kind === 'clear' ? T`You preferred ${k.long(a.value)}. Each of its cups scored higher than each of the others.` : T`You leaned towards ${k.long(a.value)}, but the scores overlap, so this is not certain.`;
  const luck = res.kind !== 'clear' ? '' : x.rounds === 1 ? T('Four cups is a small test. Luck alone can give a result like this up to one time in three.') : T('Luck alone would give a result this clear less than 3 times in 100.');
  const name = v => x.factor === 'water' ? T(E.WATER[v]) : k.short(v);
  $('trial').replaceChildren(head, el('p', {}, el('b', { textContent: say })), cups, el('p', { textContent: res.rows.map(r => T`${name(r.value)} averaged ${r.avg.toFixed(1)} over ${r.n} brews`).join(T('. ')) + T('. ') + luck }),
    el('div', { className: 'row' }, ...(x.rounds === 1 ? [btn(T('Add four more brews'), () => { if (busy()) return; x.rounds = 2; begin(x); }, 'main')] : []), end(T('Close the test'))));
}
function begin(x) { setStep(x); persist(); setup(); replan(true); $('trial').scrollIntoView({ block: 'center' }); }
// A test sets the numbers on the page, so it waits until the brew in progress is finished.
function busy() {
  if (end || steep) { toast(T('Finish the brew you are making first, or press Start over.')); return true; }
  if (drafting()) { toast(T('You have an unsaved rating for this tea. Save it or clear it first.')); return true; }
}
function startTrial() {
  if (!st.water) { toast(T('Choose soft, medium or hard water first, so this brew is compared fairly.')); $('waters').children[0].focus(); return; }
  if (busy()) return;
  const x = E.startTrial(tea(), st, st.brews, Date.now(), ask, other[ask]); st.trials.push(x); begin(x);
  toast(stored ? T('Test started. The first brew is set.') : T('This browser would not store the test.'));
}

// ---- results ----
const comboText = c => T`${c.temp}°C, ${T(E.POT[c.pot])}, ${waterName(c.water)}, ${c.leaf} g per 100 ml, ${time(c.sec)}`;
const when = b => new Date(b.at).toLocaleDateString(H.lang === 'en' ? undefined : H.lang === 'hant' ? 'zh-Hant-TW' : 'zh-Hans-CN', { day: 'numeric', month: 'short', year: 'numeric' });
let example = false;
function sample() {
  const t = tea(), mk = (temp, water, rating, i) => ({ id: 'x' + i, tea: t.id, temp, ml: 100, water, leaf: t.leaf, sec: t.first, rating, tastes: [], note: '', at: i });
  const hi = t.temp, lo = t.temp - 5;
  return [mk(hi, 'hard', 2, 1), mk(hi, 'hard', 3, 2), mk(lo, 'hard', 3, 3), mk(lo, 'hard', 4, 4), mk(lo, 'soft', 5, 5), mk(lo, 'soft', 4, 6), mk(hi, 'soft', 4, 7)];
}
function drawResults() {
  const t = tea(), mine = st.brews.filter(b => b.tea === t.id), show = mine.length ? mine : example ? sample() : [];
  $('rtitle').textContent = T`Best combinations for ${called(t)}`;
  $('rlead').textContent = mine.length ? T('Your ratings, best first. One good cup counts for less than several.') : example ? T('This is an example with made-up ratings. Nothing here is saved.') : T('Rate a brew and it will appear here, with the temperature, pot, water, leaf and time you used.');
  const cs = E.combos(show).slice(0, 8);
  $('combos').replaceChildren(...cs.map(c => { const i = el('i'); i.style.width = c.avg * 20 + '%'; return el('div', { className: 'combo' }, el('div', {}, el('span', { textContent: comboText(c) }), el('b', { textContent: c.avg.toFixed(1) + ' / 5' })), el('div', { className: 'track' }, i), el('span', { className: 'small', textContent: c.n === 1 ? T('1 brew, so not certain yet') : T`${c.n} brews` })); }));
  if (!mine.length) $('combos').append(el('button', { type: 'button', textContent: example ? T('Hide the example') : T('Show me an example'), onclick: () => { example = !example; drawResults(); } }));
  const f = [];
  for (const [k, title, val] of [['temp', 'Water temperature', v => v + '°C'], ['water', 'Hard or soft water', v => T(E.WATER[v])], ['pot', 'Pot size', v => { const x = T(E.POT[v]); return x[0].toUpperCase() + x.slice(1); }]]) {
    const r = E.compare(show, k); if (!r) continue;
    const text = r.gap < .5 ? T('Little difference so far: ') : T`${val(r.rows[0].value)} did better: `;
    f.push(el('p', {}, el('b', { textContent: T(title) + T('. ') }), text + r.rows.map(x => T`${val(x.value)} averaged ${x.avg.toFixed(1)} over ${x.n} brews`).join(T(', ')) + T('.')));
  }
  $('factors').replaceChildren(...(show.length ? [el('h2', { textContent: T('What made the difference') }), ...(f.length ? f : [el('p', { textContent: T('Brew the same tea twice each way, changing only the temperature, water or pot, and the comparison will show here.') })])] : []));
  $('log').replaceChildren(...(mine.length ? [el('h2', { textContent: T('Every brew') })] : []), ...mine.slice().reverse().map(b => el('div', { className: 'entry' },
    el('div', {}, el('p', {}, el('b', { textContent: b.rating + ' / 5' }), T(', ') + when(b)),
      el('p', { className: 'small', textContent: T`${b.temp}°C, ${b.ml} ml, ${waterName(b.water)}, ${grams(b.leaf, b.ml)}, ${time(b.sec)}` + (E.tastesOf(b).length ? T('. ') + E.tastesOf(b).map(x => NAME[x] ? T(NAME[x]) : x).join(T(', ')) : '') }),
      ...(b.note ? [el('p', { textContent: b.note })] : [])),
    el('div', { className: 'acts' }, el('button', { type: 'button', textContent: T('Share'), ariaLabel: T('Share') + T(', ') + when(b), onclick: () => shareBrew(b) }), el('button', { type: 'button', textContent: T('Delete'), ariaLabel: T('Delete') + T(', ') + when(b), onclick: () => { const i = st.brews.indexOf(b); st.brews.splice(i, 1); persist(); replan(); toast(T('Brew deleted.'), () => { st.brews.splice(i, 0, b); persist(); replan(); }); } })))));
}

// ---- brew cards ----
const cardTea = c => c.tea ? D.TEAS.find(t => t.id === c.tea) : { name: c.name, zh: '', liquor: D.TYPES[c.type].liquor };
function cardView(c, ...actions) {
  const t = cardTea(c), name = c.tea ? T(t.name) : t.name, dot = el('i'); dot.style.background = t.liquor; dot.setAttribute('aria-hidden', 'true');
  const zh = el('span', { textContent: !c.tea ? T(D.TYPES[c.type].label) : H.lang === 'en' ? t.zh : t.name }); if (c.tea) zh.lang = H.lang === 'en' ? 'zh-Hans' : 'en';
  const rows = [['Water', c.temp + '°C'], ['Leaf', grams(c.leaf, c.ml)], ['First steep', time(c.sec)], ['Pot', T`${c.ml} ml`], ['Hardness', T(E.WATER[c.water].replace(' water', ''))]];
  if (c.rating) rows.push(['Rating', c.rating + ' / 5']);
  return el('article', { className: 'card' }, el('header', {}, el('b', { textContent: name }), dot, zh),
    el('dl', {}, ...rows.map(([k, v]) => el('div', {}, el('dt', { textContent: T(k) }), el('dd', { textContent: v })))),
    ...(c.twist ? [el('blockquote', { textContent: c.twist })] : []), ...(actions.length ? [el('div', { className: 'row' }, ...actions)] : []));
}
const btn = (textContent, onclick, className = '') => el('button', { type: 'button', textContent, onclick, className });
let sharing = null, opened = null;
function shareBrew(b) {
  const c = st.custom.find(x => x.id === b.tea);
  sharing = { ...(c ? { name: c.name, type: c.type } : { tea: b.tea }), temp: b.temp, ml: b.ml, water: b.water, leaf: b.leaf, sec: b.sec, rating: b.rating, twist: '' };
  $('twist').value = ''; $('sendout').textContent = ''; $('cardtext').hidden = true; drawShare(); tab('cards'); $('twist').focus({ preventScroll: true });
}
function drawShare() {
  $('sharebox').hidden = !sharing; $('pickbrew').hidden = $('sharelead').hidden = !!sharing; if (!sharing) return;
  sharing.twist = $('twist').value; $('mycard').replaceChildren(cardView(C.clean(sharing)));
  const found = C.contact(sharing.twist), named = C.contact(sharing.name || '');
  $('twistout').textContent = named ? T`The tea's name looks like it holds ${T(named)}. Add the tea again under another name before you share it.` : found ? T`This looks like ${T(found)}. Remove it before you share the card.` : T('What do you do differently? This is optional.');
}
$('twist').oninput = drawShare;
$('pickbrew').onclick = () => { tab('results'); toast(st.brews.length ? T('Press Share next to a brew. Change the tea at the top to see others.') : T('Save a brew first, then share it from here.')); };
$('sharedrop').onclick = () => { sharing = null; drawShare(); $('pickbrew').focus(); };
$('send').onclick = async () => {
  if (C.contact(sharing.twist) || C.contact(sharing.name || '')) { $('twist').focus(); return; }
  const c = C.clean(sharing), t = cardTea(c), live = !!document.querySelector('link[rel=manifest]');
  const text = T`${c.tea ? T(t.name) : t.name}: ${c.temp}°C, ${grams(c.leaf, c.ml)} in ${c.ml} ml, ${waterName(c.water)}, first steep ${time(c.sec)}. I gave it ${c.rating} out of 5.` + (c.twist ? '\n' + T('My twist: ') + c.twist : '')
    + '\n' + (live ? T('Open the card: ') + location.origin + location.pathname : T('Paste this message under Cards in the tea app: ')) + C.pack(c);
  const done = say => { sharing = null; drawShare(); $('sendout').textContent = say; };
  if (navigator.share) { try { await navigator.share({ text }); return done(T('Card shared.')); } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(text); done(T('Card copied. Paste it into a message.')); }
  catch { $('cardtext').value = text; $('cardtext').hidden = false; done(T('Copy the text below and paste it into a message.')); $('cardtext').select(); }
};
function openCard(text) {
  opened = C.unpack(text);
  $('cardout').textContent = opened ? '' : text.trim() ? T('There is no complete card in that. Copy the whole message and try again.') : '';
  drawCards(); return !!opened;
}
function tryCard(c) {
  if (end) return toast(T('Stop the timer first, then try this card.'));
  let id = c.tea;
  if (!id) {
    let own = st.custom.find(x => x.name.toLowerCase() === c.name.toLowerCase() && x.type === c.type);
    if (!own) { own = cleanTea({ id: 'my-' + Date.now().toString(36), name: c.name, type: c.type, like: L.likeOf(H.simple(c.name)) }); st.custom.push(own); persist(); drawTeas(); }
    id = own.id;
  }
  if (id !== st.tea) pickTea(id);
  if (drafting()) { tab('brew'); return toast(T('You have an unsaved rating for this tea. Save it or clear it, then try the card.')); }
  trying = c; cur = { temp: c.temp, leaf: c.leaf, sec: c.sec }; stopTimer(); steep = 0; drawPlan(); tab('brew'); $('why').scrollIntoView({ block: 'center' });
  toast(T('The numbers from the card are ready. Rate the brew to compare it with your own.'));
}
function drawCards() {
  const keep = c => btn(T('Keep card'), () => {
    if (st.cards.length >= 200) return toast(T('You have 200 cards. Remove one first.'));
    st.cards.unshift(c); persist(); opened = null; $('cardin').value = ''; drawCards(); toast(stored ? T('Card kept on this phone.') : T('This browser would not store the card.'));
  });
  $('opened').replaceChildren(...(opened ? [cardView(opened, btn(T('Brew this'), () => tryCard(opened), 'main'), ...(st.cards.some(c => C.same(c, opened)) ? [] : [keep(opened)]))] : []));
  $('sample').hidden = !!(opened || st.cards.length);
  $('kept').replaceChildren(...(st.cards.length ? [el('h2', { textContent: T('Cards you kept') })] : []), ...st.cards.map(c => cardView(c, btn(T('Brew this'), () => tryCard(c), 'main'),
    btn(T('Remove'), () => { const old = st.cards; st.cards = old.filter(x => x !== c); persist(); drawCards(); toast(T('Card removed.'), () => { st.cards = old; persist(); drawCards(); }); }))));
}
$('sample').onclick = () => {
  const t = D.TEAS.find(x => x.id === 'ten-ren-913');
  opened = C.clean({ tea: t.id, temp: t.temp, ml: 150, water: 'soft', leaf: t.leaf, sec: t.first, rating: 0, twist: T('An example with the numbers from the maker, not a rated brew. Your own card has your rating and your twist here.') });
  drawCards(); $('opened').scrollIntoView({ block: 'center' });
};
$('cardin').oninput = () => openCard($('cardin').value);
// A card link opens here. Its text is then taken out of the address, so it is not left in the address bar or shared by accident.
function fromAddress() {
  if (!location.hash.startsWith('#brew=')) return;
  const h = location.hash; history.replaceState(null, '', location.pathname); $('cardin').value = '';
  if (!openCard(h)) $('cardout').textContent = T('This card is damaged or cut short. Ask for it to be sent again.');
  tab('cards'); ($('opened').querySelector('.card') || $('cardout')).scrollIntoView({ block: 'center' });
}
addEventListener('hashchange', fromAddress);

// ---- settings ----
$('mg').oninput = () => {
  const v = $('mg').value, n = +v;
  if (v === '' || !(n >= 0)) { $('mgout').textContent = ''; return; }
  st.water = E.waterBand(n); changed(); $('mgout').textContent = T`${T(E.WATER[st.water])}. The Brew page now uses this.`;
};
function drawTypes() { const v = $('newtype').value; $('newtype').replaceChildren(new Option(T('Choose a type'), ''), ...Object.entries(D.TYPES).map(([k, t]) => new Option(T(t.label), k))); $('newtype').value = v; }
// What the app filled in by itself, so a new link can replace it without touching anything the person typed.
let auto = { name: '', type: '' };
const stepText = s => [s.temp && s.temp + '°C', s.leaf && T`${s.leaf} g per 100 ml`, s.first && time(s.first)].filter(Boolean).join(T(', '));
function readForm() {
  const raw = $('link').value.trim(), r = L.readLink(raw);
  if ($('newname').value === auto.name) $('newname').value = auto.name = r?.name || '';
  if ($('newtype').value === auto.type) $('newtype').value = auto.type = r?.type || L.kindOf(H.simple(r?.name || ''));
  const dup = r && st.custom.find(c => c.url === r.url);
  $('linkout').textContent = !raw ? T("The app reads the name from the link itself. It cannot open the shop's page. You can also leave this empty and type a name.")
    : !r ? T('That is not a web link yet. Copy the whole address, starting with https://.')
    : dup ? T`You already added this product as ${dup.name}.`
    : r.name ? T`Read from the ${r.site} link. Check the name and type below.` : T`This ${r.site} link has no product name in it, so type the name below.`;
  return { r, dup };
}
$('link').oninput = readForm;
$('newname').oninput = () => { if ($('newtype').value === auto.type) $('newtype').value = auto.type = L.kindOf(H.simple($('newname').value)); };
$('steps').oninput = () => {
  const v = $('steps').value.trim(), s = stepText(L.readSteps(H.simple(v)));
  $('stepsout').textContent = !v ? '' : s ? T`The app will start with: ${s}.` : T('No temperature, dose or time found, so the app will use a general guide.');
};
$('addtea').onclick = () => {
  const say = (t, id) => { $('addout').textContent = t; if (id) $(id).focus(); };
  const { r, dup } = readForm(), name = $('newname').value.trim(), type = $('newtype').value;
  if ($('link').value.trim() && !r) return say(T('Fix the link, or clear it.'), 'link');
  if (dup) { pickTea(dup.id); return say(T`${dup.name} is already in your list, and is now selected.`); }
  if (!name) return say(T('Type a name first.'), 'newname');
  if (!type) return say(T('Choose the type of tea first.'), 'newtype');
  if (teas().some(t => [t.name, called(t)].some(x => x.toLowerCase() === name.toLowerCase()))) return say(T('A tea with that name is already in the list. Change the name a little.'), 'newname');
  const c = cleanTea({ id: 'my-' + Date.now().toString(36), name, type, url: r?.url, like: L.likeOf(H.simple(name)), ...L.readSteps(H.simple($('steps').value)) });
  st.custom.push(c); persist(); clearForm(); drawTeas(); pickTea(c.id); say(''); tab('brew'); toast(T`${name} added and selected.`);
};
function clearForm() { for (const i of ['link', 'newname', 'newtype', 'steps']) $(i).value = ''; auto = { name: '', type: '' }; $('stepsout').textContent = ''; readForm(); }
function drawMine() {
  $('mine').replaceChildren(...(st.custom.length ? [el('h2', { textContent: T('Teas you added') })] : []), ...st.custom.map(c => el('div', { className: 'entry' },
    el('div', {}, el('p', {}, el('b', { textContent: c.name })), el('p', { className: 'small' }, T(D.TYPES[c.type].label), ...(c.url ? [T(', '), el('a', { href: c.url, textContent: T('product page') })] : []))),
    el('button', { type: 'button', textContent: T('Remove'), ariaLabel: T('Remove') + T(', ') + c.name, onclick: () => {
      const old = { tea: st.tea, custom: st.custom, brews: st.brews, trials: st.trials, ml: st.ml, water: st.water }, n = st.brews.filter(b => b.tea === c.id).length;
      st.custom = st.custom.filter(x => x !== c); st.brews = st.brews.filter(b => b.tea !== c.id); st.trials = st.trials.filter(x => x.tea !== c.id);
      if (st.tea === c.id) { usual(old.trials.find(x => x.tea === c.id && E.trialNext(x, old.brews))); setup(); st.tea = 'da-hong-pao'; replan(true); } else replan();
      persist(); drawTeas(); drawRate(); toast(n === 1 ? T`${c.name} removed, with 1 brew.` : n ? T`${c.name} removed, with ${n} brews.` : T`${c.name} removed.`, () => { Object.assign(st, old); persist(); setup(); drawTeas(); replan(true); drawRate(); });
    } }))));
}
$('copy').onclick = async () => {
  const text = JSON.stringify(st);
  try { await navigator.clipboard.writeText(text); $('bout').textContent = T('Copied. Paste it into a note or an email to yourself.'); }
  catch { $('backup').value = text; $('backup').select(); $('bout').textContent = T('Copy the selected text from the box above.'); }
};
$('restore').onclick = () => {
  let o = null; try { o = clean(JSON.parse($('backup').value)); } catch { }
  if (!o) { $('bout').textContent = T('That does not look like a copy of your brews.'); return; }
  const have = new Set(st.brews.map(b => b.id)), extra = o.brews.filter(b => !have.has(b.id));
  st.custom.push(...o.custom.filter(c => !st.custom.some(x => x.id === c.id)));
  st.trials.push(...o.trials.filter(t => !st.trials.some(x => x.tea === t.tea)));
  st.cards.push(...o.cards.filter(c => !st.cards.some(x => C.same(x, c)))); drawCards();
  st.brews = [...st.brews, ...extra].sort((a, b) => a.at - b.at); persist(); drawTeas(); replan(); $('backup').value = '';
  $('bout').textContent = extra.length === 1 ? T('1 brew added.') : T`${extra.length} brews added.`;
};

$('wipe').onclick = () => {
  const n = st.brews.length, m = st.custom.length, q = st.cards.length;
  $('surewhat').textContent = T`This deletes ${n === 1 ? T('1 brew') : T`${n} brews`}, ${m === 1 ? T('1 tea') : T`${m} teas`} you added and ${q === 1 ? T('1 card') : T`${q} cards`}. It cannot be undone, so copy your brews first if you want to keep them.`;
  $('sure').hidden = false; $('wipe').hidden = true; $('wipeout').textContent = ''; $('wipeno').focus();
};
$('wipeno').onclick = () => { $('sure').hidden = true; $('wipe').hidden = false; $('wipe').focus(); };
$('wipeyes').onclick = () => {
  let gone = true; try { localStorage.removeItem(KEY); H.forget(); } catch { gone = false; }
  st = { tea: 'da-hong-pao', ml: 100, water: null, brews: [], custom: [], cards: [], trials: [], v: 2 };
  sharing = opened = null; $('sendout').textContent = $('cardout').textContent = ''; $('cardtext').hidden = true; drafts.clear(); rating = 0; picked.clear(); refused.clear(); undoFn = null; $('toast').hidden = true;
  for (const i of ['note', 'backup', 'mg', 'twist', 'cardin', 'cardtext']) $(i).value = ''; $('mgout').textContent = $('bout').textContent = '';
  clearForm(); drawTeas(); setup(); replan(true); drawRate(); drawShare(); drawCards(); $('wipeno').onclick();
  $('wipeout').textContent = gone ? T('Everything is deleted.') : T('This browser would not delete it. Clear this site in your browser settings instead.');
};

let undoFn = null, tt = 0;
function toast(text, undo) { undoFn = undo || null; $('toast').firstElementChild.textContent = text; $('say').textContent = ''; setTimeout(() => $('say').textContent = text, 50); $('undo').hidden = !undo; $('toast').hidden = false; clearTimeout(tt); tt = setTimeout(() => $('toast').hidden = true, undo ? 8000 : 4500); }
$('undo').onclick = () => { undoFn?.(); $('toast').hidden = true; };
function tab(name, focus) {
  for (const s of ['brew', 'results', 'cards', 'more', 'buy']) $(s).hidden = s !== name;
  for (const b of document.querySelectorAll('nav button')) b.dataset.tab === name ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  scrollTo(0, 0); if (focus) $(focus).scrollIntoView();
}
for (const b of document.querySelectorAll('nav button')) b.onclick = () => tab(b.dataset.tab);
$('wherebuy').onclick = () => { tab('buy'); $('buyhead').focus({ preventScroll: true }); };
$('buyback').onclick = () => { tab('brew'); $('wherebuy').focus(); };
$('addlink').onclick = () => { tab('more', 'addhead'); $('link').focus({ preventScroll: true }); };
$('findwater').onclick = () => tab('more', 'waterhelp');
$('tea').onchange = () => pickTea($('tea').value);
$('ml').oninput = () => { const v = +$('ml').value; if (v >= 30 && v <= 2000) { st.ml = v; changed(); } };
$('ml').onblur = () => { $('ml').value = st.ml; };
$('reset').onclick = () => { trying = null; cur = { temp: plan.temp, leaf: plan.leaf, sec: plan.sec }; stopTimer(); steep = 0; drawPlan(); };

// ---- language ----
function speak(lang, keep) {
  H.set(lang, keep); $('lang').value = H.lang; $('privacy').href = { en: 'privacy.html', hant: 'privacy-zh-hant.html', hans: 'privacy-zh-hans.html' }[H.lang];
  if (!cur) return;
  // Everything on the page is drawn again. A brew, a timer and a half-written comment stay as they are.
  for (const i of ['mgout', 'bout', 'sendout', 'cardout', 'wipeout', 'addout']) $(i).textContent = '';
  $('toast').hidden = true; asked = null; drawTypes(); drawTeas(); setup(); drawTea(); drawPlan(); drawResults(); drawTrial(); drawRate(); drawShare(); drawCards(); readForm(); $('steps').oninput();
  if (!$('sure').hidden) $('wipeno').onclick();
}
$('lang').onchange = () => speak($('lang').value, true);

// Keep half-finished input when a new version of the page loads.
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ add: ['link', 'newname', 'newtype', 'steps'].map(i => $(i).value), rating, picked: [...picked], refused: [...refused], note: $('note').value, cur, tea: st.tea }));
function boot(d) {
  speak(H.lang); drawTypes(); drawTeas(); setup(); replan(true); tab('brew');
  if (d && d.tea === st.tea) { rating = d.rating || 0; picked = new Set(d.picked || []); refused = new Set(d.refused || []); $('note').value = d.note || ''; if (d.cur) { cur = d.cur; drawPlan(); } }
  drawRate(); drawCards(); fromAddress();
  if (d?.add?.some(Boolean)) ['link', 'newname', 'newtype', 'steps'].forEach((i, n) => $(i).value = d.add[n]);
}
hot?.ready ? hot.ready(boot) : boot(hot?.data);
if ('serviceWorker' in navigator && document.querySelector('link[rel=manifest]')) navigator.serviceWorker.register('sw.js').catch(() => { });
}
