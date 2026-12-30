// Starting points for each tea, taken from published brewing guides.
// temp in °C, leaf in grams per 100 ml, first/add in seconds. add is the extra time for each steep, or a list: how far steeps 2, 3, 4... are from the first. steeps null = the source gives no number.
(function (root) {
  const S = {
    hey: ['Hey China brewing guide', 'https://heychina.com.au/b/how-to-make-chinese-tea-brewing-guide'],
    yiqin: ['Yiqin Tea House black tea guide', 'https://yiqinteahouse.com/blogs/news/black-tea-brewing-guide-dianhong-jin-jun-mei-keemun-lapsang-souchong-yinghong-no-9-all-explained'],
    ys: ['Yunnan Sourcing brewing guide', 'https://yunnansourcing.com/pages/brewing-guide-for-green-black-oolong-and-pu-erh-teas'],
  };
  const t = (id, name, zh, type, liquor, temp, leaf, first, add, steeps, rinse, src, note) =>
    ({ id, name, zh, type, liquor, temp, leaf, first, add, steeps, rinse, src, note: note || '' });
  const TEAS = [
    t('longjing', 'Longjing (Dragon Well)', '龙井', 'green', '#d3cf6a', 80, 2, 120, 60, 3, false, ['ESGREEN Longjing guide', 'https://esgreen.com/blogs/info/how-to-brew-long-jing-tea'], 'Brewed in a glass. The guide gives 75 to 80°C.'),
    t('biluochun', 'Bi Luo Chun', '碧螺春', 'green', '#d8d27a', 80, 2, 45, 15, 3, false, S.hey, 'Pour the water first, then drop the leaves on top.'),
    t('huangshan-maofeng', 'Huangshan Mao Feng', '黄山毛峰', 'green', '#d9d67c', 80, 2, 10, 10, 3, false, S.hey, 'Fill a third of the cup, add the leaves, then top it up. The guide gives 80 to 85°C.'),
    t('xinyang-maojian', 'Xinyang Mao Jian', '信阳毛尖', 'green', '#cfcf68', 80, 2, 10, 10, 3, false, S.hey, 'Pour the water first, then drop the leaves on top.'),
    t('taiping-houkui', 'Taiping Houkui', '太平猴魁', 'green', '#d3d47a', 80, 2, 60, 60, 3, false, S.hey, 'Leaves first, then the water. The guide gives 80 to 85°C.'),
    t('jasmine-pearls', 'Jasmine Dragon Pearls', '茉莉龙珠', 'green', '#dcc76a', 95, 5, 40, [-10, -10, 0, 10, 20], null, false, ['Teasenz jasmine pearls page', 'https://teasenz.eu/products/jasmine-dragon-pearls'], 'Hotter than most green tea, because this seller says so. The second and third steeps are shorter than the first.'),
    t('silver-needle', 'Silver Needle', '白毫银针', 'white', '#ead9a0', 90, 4.5, 30, 5, 4, false, S.hey),
    t('bai-mudan', 'White Peony (Bai Mudan)', '白牡丹', 'white', '#e3c883', 90, 4.5, 30, 5, 4, false, S.hey),
    t('shou-mei', 'Shou Mei', '寿眉', 'white', '#d99a45', 95, 3.5, 15, 5, 6, true, ['thetea.app Shou Mei page', 'https://thetea.app/article/shou-mei'], 'The guide gives 90 to 100°C, hotter for aged tea.'),
    t('tieguanyin', 'Tieguanyin', '铁观音', 'oolong', '#d9c653', 100, 4, 40, 15, 5, true, S.hey),
    t('alishan', 'Alishan Oolong', '阿里山乌龙', 'oolong', '#dccb62', 95, 5.6, 65, [-25, -15, -5, 5], 5, false, ['Wang De Chuan Alishan page', 'https://dechuantea.com/en/tea.php?id=17'], 'Based on 5 g in a 90 ml lidded cup. The second steep is shorter than the first.'),
    t('dong-ding', 'Dong Ding Oolong', '冻顶乌龙', 'oolong', '#d09a3a', 95, 3, 40, [0, 0, 5], null, true, ['Sazen Tea Dong Ding page', 'https://www.sazentea.com/en/products/p546-traditional-style-dong-ding-oolong.html']),
    t('oriental-beauty', 'Oriental Beauty', '东方美人', 'oolong', '#cf7f2c', 95, 3, 30, [-15, 5, 10, 20], 5, true, ['Sazen Tea Oriental Beauty page', 'https://sazentea.com/gaming/products/p219-dong-fang-meiren-grand-superior.html'], 'The second steep is half as long as the first. Another seller, Ten Ren, uses cooler water, 85 to 90°C.'),
    t('ten-ren-913', "Ten Ren 913 King's Tea", '天仁茗茶 913茶王', 'oolong', '#d3b04a', 90, 2, 180, 15, null, false, ["Ten Ren guide for its King's 509 ginseng oolong", 'https://tenren.com/kings-509.html'], 'Oolong with American ginseng. Ten Ren gives 85 to 90°C and 3 to 5 minutes for the 509. No guide for loose 913 was found, and the 913 tea bags say boiling water.'),
    t('da-hong-pao', 'Da Hong Pao', '大红袍', 'oolong', '#c4601f', 100, 4, 10, 10, 7, true, S.hey, 'The guide pours the first steep straight out. Start there if yours is strong.'),
    t('sea-dyke-at102', 'Sea Dyke Lao Cong Shui Xian (AT102A)', '海堤 老枞水仙', 'oolong', '#b04a1c', 100, 6.5, 5, 5, null, false, ['King Tea Mall product page', 'https://kingteamall.com/products/2025-sea-dyke-lao-cong-shui-xian-at102a-nong-xiang-old-tree-shuixian-thick-flavor-1st-grade-125g-tin-wuyi-yancha-rock-cliff-oolong-tea'], 'The seller says to flash brew at first. 5 seconds is our reading of that.'),
    t('rou-gui', 'Rou Gui', '肉桂', 'oolong', '#bd5a1f', 95, 7.3, 5, 5, 12, false, ['Yiqin Tea House Rougui page', 'https://yiqinteahouse.com/collections/rougui'], 'Based on 8 g in a 110 ml gaiwan. The seller gives 95 to 100°C and 5 to 10 seconds.'),
    t('ya-shi-xiang', 'Ya Shi Xiang Dan Cong', '鸭屎香单丛', 'oolong', '#d8a03c', 100, 6, 15, [0, 0, 5, 10, 15], null, false, ['Teasenz Ya Shi Xiang page', 'https://teasenz.eu/products/ya-shi-xiang'], 'Also sold as duck shit aroma. Another seller, Sazen Tea, uses less: 3 g per 100 ml at 95°C for 30 seconds.'),
    t('mi-lan', 'Mi Lan Xiang Dan Cong', '蜜兰香单丛', 'oolong', '#d98a2b', 100, 5, 5, 20, null, true, ['Zhen Tea Phoenix oolong guide', 'https://zhentea.ca/how-to-brew-phoenix-oolong-tea/'], 'The guide pours out steeps 1 and 2 as soon as the pot is full.'),
    t('keemun', 'Keemun', '祁门红茶', 'black', '#a8321a', 95, 4.2, 10, 5, 6, false, S.yiqin),
    t('dianhong', 'Dian Hong', '滇红', 'black', '#b8431a', 95, 3.8, 10, 5, 8, false, S.yiqin),
    t('lapsang', 'Lapsang Souchong', '正山小种', 'black', '#a63c18', 95, 4.2, 10, 5, 7, false, S.yiqin),
    t('jin-jun-mei', 'Jin Jun Mei', '金骏眉', 'black', '#cf7a26', 90, 3.8, 10, 5, 6, false, S.yiqin),
    t('ruby-18', 'Sun Moon Lake Ruby 18', '日月潭红玉 台茶18号', 'black', '#a8341c', 85, 5.6, 40, [-10, -10, 0, 10], 5, false, ['Wang De Chuan Ruby 18 page', 'https://www.dechuantea.com/en/tea.php?id=56'], 'Based on 5 g in a 90 ml lidded cup. The second and third steeps are shorter than the first.'),
    t('dayi-7542', 'Dayi 7542 raw pu-erh', '大益 7542 生茶', 'puerh', '#d6972f', 100, 5, 10, 5, null, false, ['Teasenz product page', 'https://teasenz.eu/products/dayi-7542']),
    t('dayi-7572', 'Dayi 7572 ripe pu-erh', '大益 7572 熟茶', 'puerh', '#6b1f12', 100, 5, 10, 5, null, true, ['Siam Teas product page', 'https://www.siam-teas.com/product/dayi-7572-shou-pu-erh-tea-vintage-2012/'], 'The seller gives 95 to 100°C and 10 to 15 seconds.'),
    t('xiaguan-tuo', 'Xiaguan raw tuocha', '下关沱茶', 'puerh', '#cf8a2a', 95, 4.2, 15, 5, null, false, ['Teasenz product page', 'https://teasenz.eu/products/xiaguan-tuocha-120-anniversary']),
    t('liu-bao', 'Liu Bao', '六堡茶', 'dark', '#7a2413', 100, 5, 10, 5, 8, true, ['Oriental Leaf Liu Bao guide', 'https://orientaleaf.com/blogs/tea-101/how-to-brew-liu-bao-tea']),
  ];
  // Used for teas a person adds. Dark tea borrows the pu-erh row.
  const TYPES = {
    green: { label: 'Green', temp: 80, leaf: 2, first: 60, add: 30, liquor: '#d3cf6a', rinse: false, src: S.hey },
    white: { label: 'White', temp: 85, leaf: 5.5, first: 10, add: 5, liquor: '#e3c883' },
    oolong: { label: 'Oolong', temp: 95, leaf: 4.5, first: 10, add: 5, liquor: '#d99a35' },
    black: { label: 'Black (red)', temp: 90, leaf: 5.5, first: 10, add: 5, liquor: '#a8321a' },
    puerh: { label: 'Pu-erh', temp: 100, leaf: 6, first: 20, add: 5, liquor: '#8a3415' },
    dark: { label: 'Other dark tea', temp: 100, leaf: 6, first: 20, add: 5, liquor: '#7a2413' },
  };
  // c = {id, name, type, url?, like?, temp?, leaf?, first?}. Packet numbers win, then a listed tea of the same name, then the type.
  function customTea(c) {
    const listed = TEAS.find(t => t.id === c.like), b = listed || TYPES[c.type], pack = !!(c.temp || c.leaf || c.first), first = c.first || b.first;
    return { id: c.id, name: c.name, zh: listed ? listed.zh : '', type: c.type, liquor: b.liquor, temp: c.temp || b.temp, leaf: c.leaf || b.leaf, first,
      add: c.first >= 60 ? 30 : b.add, steeps: null, rinse: c.first >= 60 ? false : b.rinse ?? true, src: b.src || S.ys, url: c.url || '', pack, custom: true,
      note: listed ? `This is the guide for ${listed.name}, not for this exact product.` : 'A general guide for this type, not for this exact product.' };
  }
  const api = { TEAS, TYPES, customTea };
  if (typeof module !== 'undefined') module.exports = api; else root.TeaData = api;
})(globalThis);
