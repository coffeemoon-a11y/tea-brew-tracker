const test = require('node:test'), assert = require('node:assert'), L = require('../link.js'), D = require('../teas.js');
const read = t => { const r = L.readLink(t); return r && [r.url, r.name, r.type]; };
test('an Amazon search result: name and type found, tracking removed', () => {
  assert.deepEqual(read('https://www.amazon.co.uk/Taiwan-Master-Oolong-Loose-Vintage/dp/B08V58D849/ref=sr_1_5_sspa?crid=3MRZ&dib=eyJ2&keywords=oolong%2Btea&sr=8-5-spons&th=1'),
    ['https://www.amazon.co.uk/dp/B08V58D849', 'Taiwan Master Oolong Loose Vintage', 'oolong']);
});
test('links from other shops', () => {
  assert.deepEqual(read('https://teasenz.eu/products/dayi-7542?variant=1&utm_source=x'), ['https://teasenz.eu/products/dayi-7542', 'Dayi 7542', '']);
  assert.deepEqual(read('https://yunnansourcing.com/collections/oolong-teas/products/2024-ripe-pu-erh-tea-cake'), ['https://yunnansourcing.com/collections/oolong-teas/products/2024-ripe-pu-erh-tea-cake', '2024 Ripe Pu Erh Tea Cake', 'puerh']);
  assert.deepEqual(read('https://www.ebay.co.uk/itm/1234567890?hash=abc'), ['https://www.ebay.co.uk/itm/1234567890', '', '']);
  assert.deepEqual(read('https://item.taobao.com/item.htm?spm=a1z&id=5551'), ['https://item.taobao.com/item.htm?id=5551', '', '']);
  assert.equal(read('https://x.com/products/%E5%A4%A7%E7%BA%A2%E8%A2%8D')[1], '大红袍');
  assert.equal(read('www.example.co.uk/shop/white-peony-tea/')[2], 'white');
});
test('text shared from a shop app: the name beside the link wins', () => {
  const r = L.readLink('3:15PM Taiwan Tea Master Oolong Loose Leaf Tea https://amzn.eu/d/abc123');
  assert.deepEqual([r.name, r.type, r.url], ['3:15PM Taiwan Tea Master Oolong Loose Leaf Tea', 'oolong', 'https://amzn.eu/d/abc123']);
});
test('a short link has no name, so none is made up', () => assert.deepEqual(read('https://amzn.eu/d/abc123'), ['https://amzn.eu/d/abc123', '', '']));
test('things that are not web links are refused', () => {
  for (const t of ['', 'oolong', 'javascript:alert(1)', 'ftp://a.b/c', 'https://user:pw@a.com/x', 'http://localhost/x', null]) assert.equal(L.readLink(t), null, String(t));
});
test('listed teas are recognised, and every one exists', () => {
  assert.equal(L.likeOf('Organic Dragon Well 50g'), 'longjing'); assert.equal(L.likeOf('Tie Guan Yin'), 'tieguanyin'); assert.equal(L.likeOf('Taiwan Master Oolong'), '');
  for (const n of ['long jing', 'bi luo chun', 'silver needle', 'white peony', 'shou mei', 'tieguanyin', 'da hong pao', 'mi lan', 'keemun', 'dian hong', 'lapsang', 'jin jun mei', 'liu bao', 'huangshan mao feng', 'xinyang maojian', 'taiping houkui', 'jasmine dragon pearls', 'ali shan', 'dong ding', 'oriental beauty', 'ten ren 913', 'rou gui', 'ya shi xiang', 'ruby 18']) assert.ok(D.TEAS.some(t => t.id === L.likeOf(n)), n);
});
test('packet instructions', () => {
  const cases = [['3g per 200ml, 95°C, 2-3 minutes', { temp: 95, leaf: 1.5, first: 120 }], ['Use 5 g of tea with 100 ml water at 100°C. Steep 10 seconds.', { temp: 100, leaf: 5, first: 10 }],
    ['Net weight 120g. Brew at 90 - 95 °C for 3 min', { temp: 95, first: 180 }], ['195°F, 30 secs', { temp: 90, first: 30 }], ['200ml of water, 3 grams of leaf', { leaf: 1.5 }],
    ['5克 100毫升 95度 10秒', { temp: 95, leaf: 5, first: 10 }], ['2 g per 0.25 litre, boiling water', { temp: 100, leaf: .8 }], ['Use one teaspoon per cup', {}], ['Do not use boiling water', {}], ['Best before 2027, 120g', {}], ['', {}]];
  for (const [t, want] of cases) assert.deepEqual(L.readSteps(t), want, t);
});
test('an added tea uses the packet, then the listed tea, then its type', () => {
  const t = D.customTea({ id: 'my-1', name: 'x', type: 'oolong', like: 'da-hong-pao', temp: 95 });
  assert.deepEqual([t.temp, t.leaf, t.pack], [95, 4, true]);
  assert.equal(D.customTea({ id: 'my-1', name: 'x', type: 'oolong' }).leaf, 4.5);
});

test('Taiwanese and scented teas are recognised, and near names are not mixed up', () => {
  assert.equal(L.likeOf('天仁茗茶 913茶王'), 'ten-ren-913'); assert.equal(L.kindOf('天仁茗茶 913茶王'), 'oolong'); assert.equal(L.likeOf('Ten Ren 919 Kings Tea'), '');
  assert.equal(L.kindOf('Jasmine Oolong'), 'oolong'); assert.equal(L.kindOf('Jasmine Silver Needle'), 'white'); assert.equal(L.kindOf('Red Jade Ruby 18'), 'black'); assert.equal(L.likeOf('Ruby Red Keemun'), 'keemun');
});
