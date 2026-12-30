// Turns a pasted product link into a tea to add. It reads only the pasted text: shops do not let a web page open their pages.
(function (root) {
  // First match wins. The order matters: "white tea" must not be read out of a pu-erh name, and so on.
  const KINDS = [
    ['puerh', /pu[\s-]?'?erh?\b|\bpuer\b|\bsheng\b|\bshou (cha|puer)|\btuo ?cha\b|普洱|沱茶|生茶|熟茶/i],
    ['dark', /\bliu ?bao\b|\bhei ?cha\b|\bfu (brick|zhuan)\b|\bdark tea\b|六堡|黑茶|茯砖/i],
    ['oolong', /\boolong\b|\bwu ?long\b|tie ?gu?an ?yin|\bda ?hong ?pao\b|\bdan ?cong\b|\bshui ?xian\b|\brou ?gui\b|\bali ?shan\b|\bdong ?ding\b|\btung ting\b|\bmilk oolong\b|乌龙|烏龍|铁观音|大红袍|单丛|水仙|肉桂|岩茶|\boriental beauty\b|东方美人|鸭屎香|\bya ?shi xiang\b|\bduck shit\b|冻顶|茶王/i],
    ['white', /\bwhite (tea|peony)\b|\bsilver needle|\bbai ?(mu ?dan|hao)\b|\bshou ?mei\b|白茶|白毫银针|白牡丹|寿眉/i],
    ['green', /\bgreen\b|\blong ?jing\b|\bdragon ?well\b|\bbi ?luo ?chun\b|\bmao ?feng\b|\bgunpowder\b|\bmao ?jian\b|绿茶|綠茶|龙井|碧螺春|毛峰|毛尖|\bhou ?kui\b|猴魁|\bjasmine\b|茉莉/i],
    ['black', /\bblack tea\b|\bred tea\b|\bkeemun\b|\bqimen\b|\bdian ?hong\b|\blapsang\b|\bjin ?jun ?mei\b|\bhong ?cha\b|红茶|紅茶|祁门|滇红|正山小种|金骏眉|\bruby (#|no\.? ?)?18\b|\bred jade\b|红玉/i],
  ];
  // A product that names a tea in the list starts from that tea's guide instead of the general one for its type.
  const LIKE = [
    ['huangshan-maofeng', /\bhuang ?shan ?mao ?feng\b|黄山毛峰/i], ['xinyang-maojian', /\bxin ?yang ?mao ?jian\b|信阳毛尖/i], ['taiping-houkui', /\btai ?ping ?hou ?kui\b|猴魁/i], ['jasmine-pearls', /\bjasmine (dragon |phoenix )*pearls?\b|茉莉龙珠/i],
    ['alishan', /\bali ?shan\b|阿里山/i], ['dong-ding', /\bdong ?ding\b|\btung ting\b|冻顶/i], ['oriental-beauty', /\boriental beauty\b|\bdong ?fang ?mei ?ren\b|东方美人/i], ['ten-ren-913', /(ten ?ren|天仁|king'?s).*\b913|\b913\b.*(king'?s|茶王)|913茶王/i],
    ['rou-gui', /\brou ?gui\b|肉桂/i], ['ya-shi-xiang', /\bya ?shi( ?xiang)?\b|\bduck shit\b|鸭屎香/i], ['ruby-18', /\bruby (#|no\.? ?)?18\b|\bred jade\b|红玉|台茶18/i],
    ['longjing', /\blong ?jing\b|\bdragon ?well\b|龙井/i], ['biluochun', /\bbi ?luo ?chun\b|碧螺春/i], ['silver-needle', /\bsilver needle|白毫银针/i],
    ['bai-mudan', /\bwhite peony\b|\bbai ?mu ?dan\b|白牡丹/i], ['shou-mei', /\bshou ?mei\b|寿眉/i], ['tieguanyin', /tie ?gu?an ?yin|铁观音/i],
    ['da-hong-pao', /\bda ?hong ?pao\b|大红袍/i], ['mi-lan', /\bmi ?lan( ?xiang)?\b|蜜兰香/i], ['keemun', /\bkeemun\b|\bqimen\b|祁门/i],
    ['dianhong', /\bdian ?hong\b|滇红/i], ['lapsang', /\blapsang\b|正山小种/i], ['jin-jun-mei', /\bjin ?jun ?mei\b|金骏眉/i], ['liu-bao', /\bliu ?bao\b|六堡/i],
  ];
  const kindOf = name => KINDS.find(([, re]) => re.test(name))?.[0] || '';
  const likeOf = name => LIKE.find(([, re]) => re.test(name))?.[0] || '';
  const GENERIC = /^(dp|gp|d|p|product|products|collections?|shop|store|item|items|itm|listing|en|en-[a-z]{2}|uk|tea|teas|all|index|catalog|aw|ref=.*|b0[a-z0-9]{8})$/i;
  // Only these can be needed to reach the product. Everything else is search or advert tracking.
  const KEEP = ['id', 'itemid', 'item_id', 'product_id', 'sku'];

  function cleanUrl(u) {
    const asin = /(^|\.)amazon\./.test(u.hostname) && u.pathname.match(/\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})(?=\/|$)/i);
    if (asin) return `https://${u.hostname}/dp/${asin[1].toUpperCase()}`;
    const q = [...u.searchParams].filter(([k]) => KEEP.includes(k.toLowerCase())).map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&');
    return `https://${u.host}${u.pathname.replace(/\/ref=.*$/, '').replace(/\/$/, '')}${q ? '?' + q : ''}`;
  }
  function nameFrom(u) {
    let parts = u.pathname.split('/').map(p => { try { return decodeURIComponent(p); } catch { return p; } });
    parts = parts.map(p => p.replace(/\.(html?|php|aspx?)$/i, '')).filter(p => /[a-z]{3}|[\u4e00-\u9fff]/i.test(p) && !GENERIC.test(p));
    // The product is usually the last part, but the longest when a code follows it.
    const words = p => p.split(/[-_+\s]+/).filter(Boolean), best = parts.sort((a, b) => words(b).length - words(a).length)[0];
    if (!best || (words(best).length < 2 && !/[\u4e00-\u9fff]/.test(best) && !kindOf(best))) return '';
    return tidy(words(best).filter((w, i, all) => !(i === all.length - 1 && /^\d{5,}$/.test(w))).map(w => /^[a-z]/.test(w) ? w[0].toUpperCase() + w.slice(1) : w).join(' '));
  }
  const tidy = s => { s = s.replace(/\s+/g, ' ').replace(/^[\s\-–|:,]+|[\s\-–|:,]+$/g, ''); return s.length <= 60 ? s : s.slice(0, 60).replace(/\s+\S*$/, ''); };

  // Accepts a bare link, or the "name + link" text that shop apps share.
  function readLink(text) {
    text = String(text || '').trim().slice(0, 5000);
    const found = text.match(/https?:\/\/[^\s<>"'）】]+/i) || text.match(/^(www\.)?[\w-]+(\.[\w-]+)+\/\S*$/);
    if (!found) return null;
    let u; try { u = new URL(/^https?:/i.test(found[0]) ? found[0] : 'https://' + found[0]); } catch { return null; }
    if (!u.hostname.includes('.') || u.username) return null;
    const beside = tidy(text.replace(found[0], ' ').replace(/^(check out|look at|i found) (this|the)?\s*/i, ''));
    const name = beside.length > 3 ? beside : nameFrom(u);
    return { url: cleanUrl(u), site: u.hostname.replace(/^(www|m|smile)\./, ''), name, type: kindOf(name), like: likeOf(name) };
  }

  // Reads "3 g per 200 ml, 95°C, 2 to 3 minutes". Leaves out whatever it cannot find; never guesses.
  function readSteps(text) {
    const s = String(text || '').slice(0, 3000).replace(/[–—~～至]|\bto\b/g, '-').replace(/(\d),(\d{3})\b/g, '$1$2'), out = {};
    const N = '(\\d+(?:\\.\\d+)?)(?:\\s*(?:°|º|℃|degrees)?\\s*[cCfF]?\\s*-\\s*(\\d+(?:\\.\\d+)?))?\\s*';
    const mid = m => m[2] ? (+m[1] + +m[2]) / 2 : +m[1];
    let m = s.match(new RegExp(N + '(?:°|º|degrees)?\\s*(?:C\\b|℃|celsius|度)', 'i')), t = m && mid(m);
    if (!m) { m = s.match(new RegExp(N + '(?:°|º|degrees)?\\s*(?:F\\b|℉|fahrenheit)', 'i')); t = m && (mid(m) - 32) / 1.8; }
    if (!m && /\bboiling water\b|\bfreshly boiled\b|沸水|开水/i.test(s) && !/\b(not|below|off|never)\b[^.]{0,15}boil/i.test(s)) t = 100;
    if (t >= 50 && t <= 100) out.temp = Math.round(t / 5) * 5;
    // A weight only counts beside a volume, so the size of the packet is not taken for the dose.
    const G = N + '(?:g|grams?|克)(?![a-z])', V = N + '(ml|millilit(?:re|er)s?|cl|l|lit(?:re|er)s?|毫升|升)(?![a-z])';
    const vol = (a, b, unit) => (b ? (+a + +b) / 2 : +a) * (/^(l|lit|升)/i.test(unit) ? 1000 : /^cl/i.test(unit) ? 10 : 1);
    let g, ml;
    if ((m = s.match(new RegExp(G + '[^.。\\n\\d]{0,40}?' + V, 'i')))) { g = mid(m); ml = vol(m[3], m[4], m[5]); }
    else if ((m = s.match(new RegExp(V + '[^.。\\n\\d]{0,30}?' + G, 'i')))) { ml = vol(m[1], m[2], m[3]); g = m[5] ? (+m[4] + +m[5]) / 2 : +m[4]; }
    const leaf = Math.round(g / ml * 1000) / 10;
    if (leaf >= .1 && leaf <= 20 && ml >= 30) out.leaf = leaf;
    if ((m = s.match(new RegExp(N + '(min(?:ute)?s?|分钟?|s|secs?|seconds?|秒)(?![a-z])', 'i')))) {
      const sec = Math.round(+m[1] * (/^(m|分)/i.test(m[3]) ? 60 : 1)); // the short end of a range: easier to steep longer than to undo it
      if (sec >= 1 && sec <= 1800) out.first = sec;
    }
    return out;
  }
  const api = { readLink, readSteps, kindOf, likeOf };
  if (typeof module !== 'undefined') module.exports = api; else root.TeaLink = api;
})(globalThis);
