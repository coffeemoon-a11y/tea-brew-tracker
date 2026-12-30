{
const $ = id => document.getElementById(id), D = TeaData, E = TeaEngine, L = TeaLink, C = TeaCard, KEY = 'teabrew.v1';
const TASTES = [['good', 'Nothing, it was good'], ['bitter', 'Bitter'], ['dry', 'Mouth-drying'], ['weak', 'Weak'], ['strong', 'Too strong']];
const STAR = ['Poor', 'So-so', 'Fine', 'Good', 'Superb'], NAME = Object.fromEntries(TASTES);
const POTS = [60, 80, 100, 120, 150, 200, 300];
let st = { tea: 'da-hong-pao', ml: 100, water: null, brews: [], custom: [], cards: [], v: 2 }, stored = true;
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
    cards: (Array.isArray(o.cards) ? o.cards : []).map(C.clean).filter(Boolean).slice(0, 200) };
}
try { st = clean(JSON.parse(localStorage.getItem(KEY))) || st; } catch { }
function persist() { try { localStorage.setItem(KEY, JSON.stringify(st)); stored = true; } catch { stored = false; } }

const teas = () => [...D.TEAS, ...st.custom.map(D.customTea)];
const tea = () => teas().find(t => t.id === st.tea) || D.TEAS[0];
const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const time = s => s >= 60 ? Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') : s + ' s';
let plan, cur, rating = 0, picked = new Set(), steep = 0, end = 0, tick = 0, lock = null, audio = null;

function chips(box, rows, on, click) {
  box.replaceChildren(...rows.map(([v, label]) => { const b = el('button', { type: 'button', textContent: label, onclick: () => click(v) }); b.setAttribute('aria-pressed', on(v)); return b; }));
}
function drawTeas() {
  const g = {}; for (const t of teas()) (g[t.type] ||= []).push(t);
  $('tea').replaceChildren(...Object.entries(g).map(([k, list]) => { const o = el('optgroup', { label: D.TYPES[k].label }); o.append(...list.map(t => new Option(t.name, t.id))); return o; }));
  $('tea').value = st.tea; drawMine();
}
function setup() {
  chips($('pots'), POTS.map(p => [p, p + ' ml']), v => v === st.ml, v => { st.ml = v; changed(); });
  chips($('waters'), Object.entries(E.WATER).map(([k, v]) => [k, v.replace(' water', '')]), v => v === st.water, v => { st.water = v; changed(); });
  if (document.activeElement !== $('ml')) $('ml').value = st.ml;
}
const drafting = () => !!(rating || picked.size || $('note').value.trim());
// `trying` is the card whose numbers are on the Brew page. It stays until the brew is saved or put back.
let trying = null;
const midBrew = () => !!(end || steep || trying || drafting());
function changed() { persist(); setup(); replan(); }
// A brew in progress keeps its numbers and its timer. Only a new tea or a saved brew starts afresh.
function replan(fresh) {
  plan = E.suggest(tea(), st, st.brews);
  if (fresh) trying = null;
  if (fresh || !cur || !midBrew()) { cur = { temp: plan.temp, leaf: plan.leaf, sec: plan.sec }; stopTimer(); steep = 0; }
  drawTea(); drawPlan(); drawResults();
}
// Each tea keeps its own unsaved rating, so it can never be saved to another tea.
const drafts = new Map();
function pickTea(id) {
  const was = { id: st.tea, cur, steep, end, name: tea().name }, had = drafting(), ran = !!end;
  drafts.set(was.id, { rating, picked: [...picked], refused: [...refused], note: $('note').value, cur, steep });
  st.tea = id; persist(); replan(true);
  const d = drafts.get(id);
  rating = d?.rating || 0; picked = new Set(d?.picked); refused = new Set(d?.refused); $('note').value = d?.note || '';
  if (d && drafting()) { cur = d.cur; steep = d.steep; drawPlan(); }
  $('tea').value = id; drawRate();
  if (ran || had) toast((ran ? 'Timer stopped. ' : '') + (had ? `Your unsaved rating is kept with ${was.name}.` : 'You changed the tea.'),
    () => { pickTea(was.id); cur = was.cur; steep = was.steep; if (was.end > Date.now()) startTimer(was.end); drawPlan(); });
}
function drawTea() {
  const t = tea(), n = st.brews.filter(b => b.tea === t.id).length;
  $('zh').textContent = t.zh; $('liquor').setAttribute('fill', t.liquor);
  $('count').textContent = n ? n + (n === 1 ? ' brew saved' : ' brews saved') : 'No brews saved yet';
}
const FIELDS = [['temp', 'Water', c => c.temp + '°C', 1, 50, 100], ['leaf', 'Leaf', c => E.grams(c.leaf, st.ml) + ' g', 0, .1, 20], ['sec', 'First steep', c => time(c.sec), 0, 1, 1800]];
function bump(k, dir) {
  if (k === 'temp') cur.temp = E.clamp(cur.temp + dir * 5, 50, 100);
  if (k === 'leaf') cur.leaf = E.clamp(+(cur.leaf + dir * .5).toFixed(1), .5, 20);
  if (k === 'sec') cur.sec = E.clamp(cur.sec + dir * (cur.sec + (dir < 0 ? -1 : 0) >= 60 ? 15 : 5), 5, 1800);
  if (k === 'sec') { if (end) toast('Timer stopped, because you changed the steep time.'); stopTimer(); steep = 0; }
  drawPlan();
}
function drawPlan() {
  const t = tea(), focus = document.activeElement?.dataset?.b;
  const own = cur.temp !== plan.temp || cur.leaf !== plan.leaf || cur.sec !== plan.sec;
  $('why').textContent = trying ? `From a card, made in ${trying.ml} ml with ${E.WATER[trying.water].toLowerCase()}. The leaf is scaled to your pot.` + (st.water && st.water !== trying.water ? ' Your water is different, so it may taste different.' : '') : own && midBrew() ? 'These are the numbers for the brew you are making.' : own ? 'Your own numbers.' : plan.why;
  $('nums').replaceChildren(...FIELDS.map(([k, label, show]) => {
    const b = (d, s) => { const x = el('button', { type: 'button', textContent: s, onclick: () => bump(k, d) }); x.dataset.b = k + d; x.setAttribute('aria-label', (d < 0 ? 'Less: ' : 'More: ') + label); return x; };
    return el('div', { className: 'num' }, el('span', { textContent: label }), b(-1, '−'), el('b', { textContent: show(cur) }), b(1, '+'));
  }));
  if (focus) document.querySelector(`[data-b="${focus}"]`)?.focus();
  $('rinse').textContent = t.rinse ? 'Rinse the leaves quickly with hot water first, and pour that away.' : '';
  $('reset').hidden = !own && !trying;
  const a = el('a', { href: t.src[1], textContent: t.src[0] });
  const got = t.pack ? stepText(st.custom.find(c => c.id === t.id)) : '';
  $('source').replaceChildren(...(t.url ? [el('a', { href: t.url, textContent: 'Product page' }), '. '] : []), ...(got ? [`From your instructions: ${got}. The rest: `] : ['Starting point: ']), a, '. ' + t.note);
  const say = {
    pot: ['Warm a small pot well. In ', ['one test', 'https://hojotea.com/en-en/blogs/blog/posts-1089'], ', boiling water in a cold 100 ml pot fell to 79°C after a minute, against 85°C in a 300 ml pot. Rinsing the smallest pot twice with boiling water kept it at 89°C.'],
    hard: ['Hard water can make tea more drying and dull its other flavours, according to ', ['studies summarised by Barista Hustle', 'https://www.baristahustle.com/water-chemistry-for-tea/'], '. Try the same brew once with softer bottled water and compare.'],
    hardGreen: ['Hard water affects green tea more than black tea, according to ', ['studies summarised by Barista Hustle', 'https://www.baristahustle.com/water-chemistry-for-tea/'], '. Try the same brew once with softer bottled water and compare.'],
  };
  $('tips').replaceChildren(...E.tips(t, st).map(k => { const [x, [n, u], y] = say[k]; return el('p', {}, x, el('a', { href: u, textContent: n }), y); }));
  drawTimer();
}

// ---- timer: works from the end time, so a locked or slowed phone still shows the right figure ----
const dur = () => E.steepSec(cur.sec, tea().add, steep);
function drawTimer() {
  const t = tea(), left = end ? Math.max(0, Math.ceil((end - Date.now()) / 1000)) : dur();
  const done = t.steeps && steep >= t.steeps;
  $('tlabel').textContent = `Steep ${steep + 1}` + (done ? ', past what the guide expects' : t.steeps ? ` of about ${t.steeps}` : ', until the taste fades');
  $('clock').textContent = time(left); $('fill').style.width = (end ? 100 - left / dur() * 100 : 0) + '%';
  $('go').textContent = end ? 'Stop' : 'Start steep ' + (steep + 1); $('again').hidden = !steep && !end;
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
  tick = setInterval(() => { if (Date.now() >= end) { stopTimer(); beep(); steep++; toast('Pour now. Steep ' + steep + ' is done.'); } drawTimer(); }, 200);
  drawTimer();
}
$('again').onclick = () => { stopTimer(); steep = 0; drawTimer(); };

// ---- rating ----
function drawRate() {
  $('ratehead').textContent = 'How was the ' + tea().name + '?';
  $('stars').replaceChildren(...STAR.map((s, i) => { const b = el('button', { type: 'button', onclick: () => { rating = i + 1; drawRate(); $('stars').children[i].focus(); } }, String(i + 1), el('small', { textContent: s })); b.setAttribute('aria-pressed', rating === i + 1); return b; }));
  chips($('tastes'), TASTES, v => picked.has(v), v => { if (picked.has(v)) picked.delete(v); else { if (v === 'good') picked.clear(); else picked.delete('good'); picked.add(v); } drawRate(); });
  hear();
}
// The comment reader often guesses wrong, so its guess is only a question. Nothing counts until the person says yes.
const ASK = { bitter: 'Was it bitter?', dry: 'Did it dry your mouth?', weak: 'Was it weak?', strong: 'Was it too strong?' };
let refused = new Set(), asked = '';
function hear() {
  const r = E.readComment($('note').value).filter(x => !picked.has(x) && !refused.has(x));
  if (r.join() === asked) return;
  asked = r.join();
  const answer = (x, yes) => {
    if (yes) { picked.delete('good'); picked.add(x); } else refused.add(x);
    drawRate(); ($('heard').querySelector('button') || $('save')).focus();
  };
  $('heard').replaceChildren(...r.map(x => {
    const b = (text, yes, cls) => { const e = el('button', { type: 'button', textContent: text, className: cls, onclick: () => answer(x, yes) }); e.setAttribute('aria-label', text + ', ' + ASK[x]); return e; };
    return el('div', { className: 'ask' }, el('span', { textContent: ASK[x] }), b('Yes', true, ''), b('No', false, ''));
  }));
  if (r.length) $('heard').append(el('p', { className: 'small', textContent: 'Your answer changes the next suggestion. If you skip this, the comment is only kept as a note.' }));
}
let skipWhy = false;
$('note').oninput = hear;
$('save').onclick = () => {
  if (!rating) { toast('Choose a rating from 1 to 5 first.'); $('stars').children[0].focus(); return; }
  if (!st.water) { toast('Choose soft, medium or hard water first, so this brew is compared fairly.'); $('waters').children[0].focus(); return; }
  if (rating <= 3 && !picked.size && !skipWhy) { skipWhy = true; toast('What was off? Choose one for a better next idea, or press Save again.'); $('tastes').children[0].focus(); return; }
  const b = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), tea: st.tea, temp: cur.temp, ml: st.ml, water: st.water, leaf: cur.leaf, sec: cur.sec, rating, tastes: [...picked], note: $('note').value.trim(), at: Date.now() };
  st.brews.push(b); persist(); drafts.delete(st.tea); skipWhy = false; rating = 0; picked.clear(); refused.clear(); $('note').value = ''; replan(true); drawRate();
  toast(stored ? 'Saved. Next idea: ' + plan.temp + '°C, ' + E.grams(plan.leaf, st.ml) + ' g, ' + time(plan.sec) + '.' : 'This browser would not store the brew. Copy your brews before you close the page.');
  $('why').scrollIntoView({ block: 'center' });
};

// ---- results ----
const comboText = c => `${c.temp}°C, ${E.POT[c.pot]}, ${E.WATER[c.water].toLowerCase()}, ${c.leaf} g per 100 ml, ${time(c.sec)}`;
let example = false;
function sample() {
  const t = tea(), mk = (temp, water, rating, i) => ({ id: 'x' + i, tea: t.id, temp, ml: 100, water, leaf: t.leaf, sec: t.first, rating, tastes: [], note: '', at: i });
  const hi = t.temp, lo = t.temp - 5;
  return [mk(hi, 'hard', 2, 1), mk(hi, 'hard', 3, 2), mk(lo, 'hard', 3, 3), mk(lo, 'hard', 4, 4), mk(lo, 'soft', 5, 5), mk(lo, 'soft', 4, 6), mk(hi, 'soft', 4, 7)];
}
function drawResults() {
  const t = tea(), mine = st.brews.filter(b => b.tea === t.id), show = mine.length ? mine : example ? sample() : [];
  $('rtitle').textContent = 'Best combinations for ' + t.name;
  $('rlead').textContent = mine.length ? 'Your ratings, best first. One good cup counts for less than several.' : example ? 'This is an example with made-up ratings. Nothing here is saved.' : 'Rate a brew and it will appear here, with the temperature, pot, water, leaf and time you used.';
  const cs = E.combos(show).slice(0, 8);
  $('combos').replaceChildren(...cs.map(c => { const i = el('i'); i.style.width = c.avg * 20 + '%'; return el('div', { className: 'combo' }, el('div', {}, el('span', { textContent: comboText(c) }), el('b', { textContent: c.avg.toFixed(1) + ' / 5' })), el('div', { className: 'track' }, i), el('span', { className: 'small', textContent: c.n === 1 ? '1 brew, so not certain yet' : c.n + ' brews' })); }));
  if (!mine.length) $('combos').append(el('button', { type: 'button', textContent: example ? 'Hide the example' : 'Show me an example', onclick: () => { example = !example; drawResults(); } }));
  const f = [];
  for (const [k, title, val] of [['temp', 'Water temperature', v => v + '°C'], ['water', 'Hard or soft water', v => E.WATER[v]], ['pot', 'Pot size', v => E.POT[v][0].toUpperCase() + E.POT[v].slice(1)]]) {
    const r = E.compare(show, k); if (!r) continue;
    const text = r.gap < .5 ? 'Little difference so far: ' : `${val(r.rows[0].value)} did better: `;
    f.push(el('p', {}, el('b', { textContent: title + '. ' }), text + r.rows.map(x => `${val(x.value)} averaged ${x.avg.toFixed(1)} over ${x.n} brews`).join(', ') + '.'));
  }
  $('factors').replaceChildren(...(show.length ? [el('h2', { textContent: 'What made the difference' }), ...(f.length ? f : [el('p', { textContent: 'Brew the same tea twice each way, changing only the temperature, water or pot, and the comparison will show here.' })])] : []));
  $('log').replaceChildren(...(mine.length ? [el('h2', { textContent: 'Every brew' })] : []), ...mine.slice().reverse().map(b => el('div', { className: 'entry' },
    el('div', {}, el('p', {}, el('b', { textContent: b.rating + ' / 5' }), ', ' + new Date(b.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })),
      el('p', { className: 'small', textContent: `${b.temp}°C, ${b.ml} ml, ${E.WATER[b.water].toLowerCase()}, ${E.grams(b.leaf, b.ml)} g, ${time(b.sec)}` + (E.tastesOf(b).length ? '. ' + E.tastesOf(b).map(x => NAME[x] || x).join(', ') : '') }),
      ...(b.note ? [el('p', { textContent: b.note })] : [])),
    el('div', { className: 'acts' }, el('button', { type: 'button', textContent: 'Share', onclick: () => shareBrew(b) }), el('button', { type: 'button', textContent: 'Delete', onclick: () => { const i = st.brews.indexOf(b); st.brews.splice(i, 1); persist(); replan(); toast('Brew deleted.', () => { st.brews.splice(i, 0, b); persist(); replan(); }); } })))));
}

// ---- brew cards ----
const cardTea = c => c.tea ? D.TEAS.find(t => t.id === c.tea) : { name: c.name, zh: '', liquor: D.TYPES[c.type].liquor };
function cardView(c, ...actions) {
  const t = cardTea(c), dot = el('i'); dot.style.background = t.liquor; dot.setAttribute('aria-hidden', 'true');
  const zh = el('span', { textContent: t.zh || D.TYPES[c.type]?.label || '' }); if (t.zh) zh.lang = 'zh-Hans';
  const rows = [['Water', c.temp + '°C'], ['Leaf', E.grams(c.leaf, c.ml) + ' g'], ['First steep', time(c.sec)], ['Pot', c.ml + ' ml'], ['Hardness', E.WATER[c.water].replace(' water', '')]];
  if (c.rating) rows.push(['Rating', c.rating + ' / 5']);
  return el('article', { className: 'card' }, el('header', {}, el('b', { textContent: t.name }), dot, zh),
    el('dl', {}, ...rows.map(([k, v]) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: v })))),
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
  $('twistout').textContent = named ? `The tea's name looks like it holds ${named}. Add the tea again under another name before you share it.` : found ? `This looks like ${found}. Remove it before you share the card.` : 'What do you do differently? This is optional.';
}
$('twist').oninput = drawShare;
$('pickbrew').onclick = () => { tab('results'); toast(st.brews.length ? 'Press Share next to a brew. Change the tea at the top to see others.' : 'Save a brew first, then share it from here.'); };
$('sharedrop').onclick = () => { sharing = null; drawShare(); $('pickbrew').focus(); };
$('send').onclick = async () => {
  if (C.contact(sharing.twist) || C.contact(sharing.name || '')) { $('twist').focus(); return; }
  const c = C.clean(sharing), t = cardTea(c), live = !!document.querySelector('link[rel=manifest]');
  const text = `${t.name}: ${c.temp}°C, ${E.grams(c.leaf, c.ml)} g in ${c.ml} ml, ${E.WATER[c.water].toLowerCase()}, first steep ${time(c.sec)}. I gave it ${c.rating} out of 5.` + (c.twist ? `\nMy twist: ${c.twist}` : '')
    + (live ? '\nOpen the card: ' + location.origin + location.pathname : '\nPaste this message under Cards in the tea app: ') + C.pack(c);
  const done = say => { sharing = null; drawShare(); $('sendout').textContent = say; };
  if (navigator.share) { try { await navigator.share({ text }); return done('Card shared.'); } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(text); done('Card copied. Paste it into a message.'); }
  catch { $('cardtext').value = text; $('cardtext').hidden = false; done('Copy the text below and paste it into a message.'); $('cardtext').select(); }
};
function openCard(text) {
  opened = C.unpack(text);
  $('cardout').textContent = opened ? '' : text.trim() ? 'There is no complete card in that. Copy the whole message and try again.' : '';
  drawCards(); return !!opened;
}
function tryCard(c) {
  if (end) return toast('Stop the timer first, then try this card.');
  let id = c.tea;
  if (!id) {
    let own = st.custom.find(x => x.name.toLowerCase() === c.name.toLowerCase() && x.type === c.type);
    if (!own) { own = cleanTea({ id: 'my-' + Date.now().toString(36), name: c.name, type: c.type, like: L.likeOf(c.name) }); st.custom.push(own); persist(); drawTeas(); }
    id = own.id;
  }
  if (id !== st.tea) pickTea(id);
  if (drafting()) { tab('brew'); return toast('You have an unsaved rating for this tea. Save it or clear it, then try the card.'); }
  trying = c; cur = { temp: c.temp, leaf: c.leaf, sec: c.sec }; stopTimer(); steep = 0; drawPlan(); tab('brew'); $('why').scrollIntoView({ block: 'center' });
  toast('The card\'s numbers are ready. Rate the brew to compare it with your own.');
}
function drawCards() {
  const keep = c => btn('Keep card', () => {
    if (st.cards.length >= 200) return toast('You have 200 cards. Remove one first.');
    st.cards.unshift(c); persist(); opened = null; $('cardin').value = ''; drawCards(); toast(stored ? 'Card kept on this phone.' : 'This browser would not store the card.');
  });
  $('opened').replaceChildren(...(opened ? [cardView(opened, btn('Brew this', () => tryCard(opened), 'main'), ...(st.cards.some(c => C.same(c, opened)) ? [] : [keep(opened)]))] : []));
  $('sample').hidden = !!(opened || st.cards.length);
  $('kept').replaceChildren(...(st.cards.length ? [el('h2', { textContent: 'Cards you kept' })] : []), ...st.cards.map(c => cardView(c, btn('Brew this', () => tryCard(c), 'main'),
    btn('Remove', () => { const old = st.cards; st.cards = old.filter(x => x !== c); persist(); drawCards(); toast('Card removed.', () => { st.cards = old; persist(); drawCards(); }); }))));
}
$('sample').onclick = () => {
  const t = D.TEAS.find(x => x.id === 'ten-ren-913');
  opened = C.clean({ tea: t.id, temp: t.temp, ml: 150, water: 'soft', leaf: t.leaf, sec: t.first, rating: 0, twist: "An example with the maker's numbers, not a rated brew. Your own card has your rating and your twist here." });
  drawCards(); $('opened').scrollIntoView({ block: 'center' });
};
$('cardin').oninput = () => openCard($('cardin').value);
// A card link opens here. Its text is then taken out of the address, so it is not left in the address bar or shared by accident.
function fromAddress() {
  if (!location.hash.startsWith('#brew=')) return;
  const h = location.hash; history.replaceState(null, '', location.pathname); $('cardin').value = '';
  if (!openCard(h)) $('cardout').textContent = 'This card is damaged or cut short. Ask for it to be sent again.';
  tab('cards'); ($('opened').querySelector('.card') || $('cardout')).scrollIntoView({ block: 'center' });
}
addEventListener('hashchange', fromAddress);

// ---- settings ----
$('mg').oninput = () => {
  const v = $('mg').value, n = +v;
  if (v === '' || !(n >= 0)) { $('mgout').textContent = ''; return; }
  st.water = E.waterBand(n); changed(); $('mgout').textContent = E.WATER[st.water] + '. The Brew page now uses this.';
};
$('newtype').append(...Object.entries(D.TYPES).map(([k, t]) => new Option(t.label, k)));
// What the app filled in by itself, so a new link can replace it without touching anything the person typed.
let auto = { name: '', type: '' };
const stepText = s => [s.temp && s.temp + '°C', s.leaf && s.leaf + ' g per 100 ml', s.first && time(s.first)].filter(Boolean).join(', ');
function readForm() {
  const raw = $('link').value.trim(), r = L.readLink(raw);
  if ($('newname').value === auto.name) $('newname').value = auto.name = r?.name || '';
  if ($('newtype').value === auto.type) $('newtype').value = auto.type = r?.type || '';
  const dup = r && st.custom.find(c => c.url === r.url);
  $('linkout').textContent = !raw ? 'The app reads the name from the link itself. It cannot open the shop\'s page. You can also leave this empty and type a name.'
    : !r ? 'That is not a web link yet. Copy the whole address, starting with https://.'
    : dup ? `You already added this product as ${dup.name}.`
    : r.name ? `Read from the ${r.site} link. Check the name and type below.` : `This ${r.site} link has no product name in it, so type the name below.`;
  return { r, dup };
}
$('link').oninput = readForm;
$('newname').oninput = () => { if ($('newtype').value === auto.type) $('newtype').value = auto.type = L.kindOf($('newname').value); };
$('steps').oninput = () => {
  const v = $('steps').value.trim(), s = stepText(L.readSteps(v));
  $('stepsout').textContent = !v ? '' : s ? 'The app will start with: ' + s + '.' : 'No temperature, dose or time found, so the app will use a general guide.';
};
$('addtea').onclick = () => {
  const say = (t, id) => { $('addout').textContent = t; if (id) $(id).focus(); };
  const { r, dup } = readForm(), name = $('newname').value.trim(), type = $('newtype').value;
  if ($('link').value.trim() && !r) return say('Fix the link, or clear it.', 'link');
  if (dup) { pickTea(dup.id); return say(dup.name + ' is already in your list, and is now selected.'); }
  if (!name) return say('Type a name first.', 'newname');
  if (!type) return say('Choose the type of tea first.', 'newtype');
  if (teas().some(t => t.name.toLowerCase() === name.toLowerCase())) return say('A tea with that name is already in the list. Change the name a little.', 'newname');
  const c = cleanTea({ id: 'my-' + Date.now().toString(36), name, type, url: r?.url, like: L.likeOf(name), ...L.readSteps($('steps').value) });
  st.custom.push(c); persist(); clearForm(); drawTeas(); pickTea(c.id); say(''); tab('brew'); toast(name + ' added and selected.');
};
function clearForm() { for (const i of ['link', 'newname', 'newtype', 'steps']) $(i).value = ''; auto = { name: '', type: '' }; $('stepsout').textContent = ''; readForm(); }
function drawMine() {
  $('mine').replaceChildren(...(st.custom.length ? [el('h2', { textContent: 'Teas you added' })] : []), ...st.custom.map(c => el('div', { className: 'entry' },
    el('div', {}, el('p', {}, el('b', { textContent: c.name })), el('p', { className: 'small' }, D.TYPES[c.type].label, ...(c.url ? [', ', el('a', { href: c.url, textContent: 'product page' })] : []))),
    el('button', { type: 'button', textContent: 'Remove', onclick: () => {
      const old = { tea: st.tea, custom: st.custom, brews: st.brews }, n = st.brews.filter(b => b.tea === c.id).length;
      st.custom = st.custom.filter(x => x !== c); st.brews = st.brews.filter(b => b.tea !== c.id);
      if (st.tea === c.id) { st.tea = 'da-hong-pao'; replan(true); } else replan();
      persist(); drawTeas(); drawRate(); toast(c.name + ' removed' + (n ? `, with ${n} ${n === 1 ? 'brew' : 'brews'}.` : '.'), () => { Object.assign(st, old); persist(); drawTeas(); replan(true); drawRate(); });
    } }))));
}
$('copy').onclick = async () => {
  const text = JSON.stringify(st);
  try { await navigator.clipboard.writeText(text); $('bout').textContent = 'Copied. Paste it into a note or an email to yourself.'; }
  catch { $('backup').value = text; $('backup').select(); $('bout').textContent = 'Copy the selected text from the box above.'; }
};
$('restore').onclick = () => {
  let o = null; try { o = clean(JSON.parse($('backup').value)); } catch { }
  if (!o) { $('bout').textContent = 'That does not look like a copy of your brews.'; return; }
  const have = new Set(st.brews.map(b => b.id)), extra = o.brews.filter(b => !have.has(b.id));
  st.custom.push(...o.custom.filter(c => !st.custom.some(x => x.id === c.id)));
  st.cards.push(...o.cards.filter(c => !st.cards.some(x => C.same(x, c)))); drawCards();
  st.brews = [...st.brews, ...extra].sort((a, b) => a.at - b.at); persist(); drawTeas(); replan(); $('backup').value = '';
  $('bout').textContent = extra.length + (extra.length === 1 ? ' brew' : ' brews') + ' added.';
};

$('wipe').onclick = () => {
  const n = st.brews.length, m = st.custom.length, q = st.cards.length, count = (k, one, many) => k + ' ' + (k === 1 ? one : many);
  $('surewhat').textContent = `This deletes ${count(n, 'brew', 'brews')}, ${count(m, 'tea', 'teas')} you added and ${count(q, 'card', 'cards')}. It cannot be undone, so copy your brews first if you want to keep them.`;
  $('sure').hidden = false; $('wipe').hidden = true; $('wipeout').textContent = ''; $('wipeno').focus();
};
$('wipeno').onclick = () => { $('sure').hidden = true; $('wipe').hidden = false; $('wipe').focus(); };
$('wipeyes').onclick = () => {
  let gone = true; try { localStorage.removeItem(KEY); } catch { gone = false; }
  st = { tea: 'da-hong-pao', ml: 100, water: null, brews: [], custom: [], cards: [], v: 2 };
  sharing = opened = null; $('sendout').textContent = $('cardout').textContent = ''; $('cardtext').hidden = true; drafts.clear(); rating = 0; picked.clear(); refused.clear(); undoFn = null; $('toast').hidden = true;
  for (const i of ['note', 'backup', 'mg', 'twist', 'cardin', 'cardtext']) $(i).value = ''; $('mgout').textContent = $('bout').textContent = '';
  clearForm(); drawTeas(); setup(); replan(true); drawRate(); drawShare(); drawCards(); $('wipeno').onclick();
  $('wipeout').textContent = gone ? 'Everything is deleted.' : 'This browser would not delete it. Clear this site in your browser settings instead.';
};

let undoFn = null, tt = 0;
function toast(text, undo) { undoFn = undo || null; $('toast').firstElementChild.textContent = text; $('undo').hidden = !undo; $('toast').hidden = false; clearTimeout(tt); tt = setTimeout(() => $('toast').hidden = true, undo ? 8000 : 4500); }
$('undo').onclick = () => { undoFn?.(); $('toast').hidden = true; };
function tab(name, focus) {
  for (const s of ['brew', 'results', 'cards', 'more']) $(s).hidden = s !== name;
  for (const b of document.querySelectorAll('nav button')) b.dataset.tab === name ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  scrollTo(0, 0); if (focus) $(focus).scrollIntoView();
}
for (const b of document.querySelectorAll('nav button')) b.onclick = () => tab(b.dataset.tab);
$('addlink').onclick = () => { tab('more', 'addhead'); $('link').focus({ preventScroll: true }); };
$('findwater').onclick = () => tab('more', 'waterhelp');
$('tea').onchange = () => pickTea($('tea').value);
$('ml').oninput = () => { const v = +$('ml').value; if (v >= 30 && v <= 2000) { st.ml = v; changed(); } };
$('ml').onblur = () => { $('ml').value = st.ml; };
$('reset').onclick = () => { trying = null; cur = { temp: plan.temp, leaf: plan.leaf, sec: plan.sec }; stopTimer(); steep = 0; drawPlan(); };

// Keep half-finished input when a new version of the page loads.
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ add: ['link', 'newname', 'newtype', 'steps'].map(i => $(i).value), rating, picked: [...picked], refused: [...refused], note: $('note').value, cur, tea: st.tea }));
function boot(d) {
  drawTeas(); setup(); replan(true); tab('brew');
  if (d && d.tea === st.tea) { rating = d.rating || 0; picked = new Set(d.picked || []); refused = new Set(d.refused || []); $('note').value = d.note || ''; if (d.cur) { cur = d.cur; drawPlan(); } }
  drawRate(); drawCards(); fromAddress();
  if (d?.add?.some(Boolean)) ['link', 'newname', 'newtype', 'steps'].forEach((i, n) => $(i).value = d.add[n]);
}
hot?.ready ? hot.ready(boot) : boot(hot?.data);
if ('serviceWorker' in navigator && document.querySelector('link[rel=manifest]')) navigator.serviceWorker.register('sw.js').catch(() => { });
}
