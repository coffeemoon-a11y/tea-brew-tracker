// Makes zh.js and the two Chinese privacy pages. Run `npm run zh` after changing tools/zh-source.js or tools/privacy-zh.html.
const fs = require('node:fs'), path = require('node:path'), OpenCC = require('opencc-js'), root = path.join(__dirname, '..');
const src = require('./zh-source.js'), { TEAS } = require('../teas.js');
const WORDS = [['添加到主屏幕', '加入主畫面'], ['再高冲', '再高沖'], ['即冲即出', '即沖即出'], ['链接', '連結'], ['保存', '儲存'], ['信息', '訊息'], ['数据', '資料'], ['撤销', '復原'], ['主屏幕', '主畫面'], ['添加', '加入'], ['菜单', '選單'], ['账号', '帳號'], ['列表', '清單'], ['打开', '開啟'], ['发送', '傳送'], ['联系方式', '聯絡方式'], ['联系账号', '聯絡帳號'], ['网络地址', '網絡位址'], ['邮政编码', '郵遞區號'], ['“', '「'], ['”', '」']];
const to = OpenCC.Converter({ from: 'cn', to: 'hk' }), hant = s => to(WORDS.sort((a, b) => b[0].length - a[0].length).reduce((x, [a, b]) => x.replaceAll(a, b), s)).replace(/裏/g, '裡').replace(/説/g, '說').replace(/温/g, '溫').replace(/峯/g, '峰');
const hans = { ...src, ...Object.fromEntries(TEAS.map(t => [t.name, t.zh])) };
const known = new Set([...['engine.js', 'link.js'].map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('')].filter(c => /\p{Script=Han}/u.test(c)));
const simple = { 鐘: '钟' }; for (const conv of [to, OpenCC.Converter({ from: 'cn', to: 'tw' })]) for (const c of known) { const t = conv(c); if (t !== c && [...t].length === 1 && !known.has(t)) simple[t] = c; }
const out = { hans, hant: Object.fromEntries(Object.entries(hans).map(([k, v]) => [k, hant(v)])), simple };
fs.writeFileSync(path.join(root, 'zh.js'), `// Made by tools/make-zh.js from tools/zh-source.js. Do not edit by hand.\n(function (root) {\nconst Z = ${JSON.stringify(out, null, 1)};\nif (typeof module !== 'undefined') module.exports = Z; else root.TeaZh = Z;\n})(globalThis);\n`);
const page = fs.readFileSync(path.join(__dirname, 'privacy-zh.html'), 'utf8');
fs.writeFileSync(path.join(root, 'privacy-zh-hans.html'), page); fs.writeFileSync(path.join(root, 'privacy-zh-hant.html'), hant(page).replace('lang="zh-Hans"', 'lang="zh-Hant"'));
