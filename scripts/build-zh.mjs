// 语文内容打包：content/zh → public/content/zh
// poems.json 篇目原文（默写）；words.json 文言实词虚词；real/idx.json 真题索引 + real/<id>.json 单组真题
import fs from 'node:fs';
import path from 'node:path';
const root = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const src = path.join(root, 'content/zh');
const out = path.join(root, 'public/content/zh');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'real'), { recursive: true });
for (const f of ['poems.json', 'words.json']) fs.copyFileSync(path.join(src, f), path.join(out, f));
const R = JSON.parse(fs.readFileSync(path.join(src, 'real.json'), 'utf8'));
const idx = R.map(r => ({ id: r.id, k: r.k, y: r.y, p: r.p, n: r.qs.length }));
for (const r of R) fs.writeFileSync(path.join(out, 'real', r.id + '.json'), JSON.stringify(r));
fs.writeFileSync(path.join(out, 'real', 'idx.json'), JSON.stringify(idx));
const P = JSON.parse(fs.readFileSync(path.join(src, 'poems.json'), 'utf8'));
console.log(`zh: ${P.length} 篇, ${R.length} 组真题 ${R.reduce((a, r) => a + r.qs.length, 0)} 小题`);
