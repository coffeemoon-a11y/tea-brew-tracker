// Brew cards: one way of making one tea, packed into a link. The part after # in a web address stays in the browser,
// so opening a card does not tell the website what is in it. Everything read from a card is checked, because anyone can write one.
(function (root) {
  const D = typeof module !== 'undefined' ? require('./teas.js') : root.TeaData, W = ['soft', 'medium', 'hard'], TWIST = 200;
  const num = (v, lo, hi) => typeof v === 'number' && v >= lo && v <= hi;
  // Hidden and direction-changing characters can disguise text, so they are dropped.
  const plain = (s, n) => typeof s === 'string' ? Array.from(s.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, ' ').replace(/\s+/g, ' ').trim()).slice(0, n).join('') : '';
  // A rating of 0 means not rated.
  // A card is {tea} for a listed tea or {name, type} for one somebody added, plus temp, ml, water, leaf, sec, rating and twist.
  function clean(c) {
    if (!c || typeof c !== 'object') return null;
    const listed = D.TEAS.find(t => t.id === c.tea), name = plain(c.name, 60);
    if (!listed && !(name && Object.hasOwn(D.TYPES, c.type))) return null;
    if (!num(c.temp, 50, 100) || !num(c.ml, 30, 2000) || !W.includes(c.water) || !num(c.leaf, .1, 20) || !num(c.sec, 1, 1800) || !(num(c.rating, 0, 5) && Number.isInteger(c.rating))) return null;
    return { ...(listed ? { tea: listed.id } : { name, type: c.type }), temp: Math.round(c.temp), ml: Math.round(c.ml), water: c.water, leaf: +c.leaf.toFixed(2), sec: Math.round(c.sec), rating: c.rating, twist: plain(c.twist, TWIST) };
  }
  function pack(card) {
    const c = clean(card); if (!c) return '';
    const bytes = new TextEncoder().encode(JSON.stringify([1, c.tea || [c.name, c.type], c.temp, c.ml, W.indexOf(c.water), c.leaf, c.sec, c.rating, c.twist]));
    return '#brew=' + btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  // Finds a card in a link, or in a whole message with a link in it.
  function unpack(text) {
    const m = /#brew=([\w-]{20,2400})/.exec(String(text)); if (!m) return null;
    try {
      const a = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), x => x.charCodeAt(0))));
      if (!Array.isArray(a) || a[0] !== 1) return null;
      const [, tea, temp, ml, w, leaf, sec, rating, twist] = a;
      return clean({ ...(Array.isArray(tea) ? { name: tea[0], type: tea[1] } : { tea }), temp, ml, water: W[w], leaf, sec, rating, twist });
    } catch { return null; }
  }
  // Contact details that somebody may not have meant to give to everyone who gets the card.
  const contact = s => /\S@\S+\.\S/.test(s) ? 'an email address' : /https?:|www\.|\b[\w-]+\.(com|net|org|co|cn|hk|uk|me|io)\b/i.test(s) ? 'a web address' : /(?:\d[\s().-]?){8,}/.test(s) ? 'a phone number' : /\b[A-Z]{1,2}\d[A-Z\d]?\s+\d[A-Z]{2}\b/i.test(s) || /\b[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2}\b/.test(s) ? 'a postcode' : /(^|\s)@\w{2,}|(微信|wechat|whatsapp|telegram)\s*(号|id)?\s*[:：]/i.test(s) ? 'a contact name' : '';
  const same = (a, b) => pack(a) === pack(b);
  const api = { clean, pack, unpack, contact, same, TWIST };
  if (typeof module !== 'undefined') module.exports = api; else root.TeaCard = api;
})(globalThis);
