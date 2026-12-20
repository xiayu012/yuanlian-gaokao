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
// 阅读积累：read/idx.json（篇目信息）+ read/<id>.json；books/idx.json（书和每章信息）+ books/<书>/<章>.json
{
  fs.mkdirSync(path.join(out, 'read'), { recursive: true });
  const T = JSON.parse(fs.readFileSync(path.join(src, 'read.json'), 'utf8'));
  for (const t of T) fs.writeFileSync(path.join(out, 'read', t.id + '.json'), JSON.stringify(t));
  fs.writeFileSync(path.join(out, 'read', 'idx.json'), JSON.stringify(T.map(t => ({ id: t.id, t: t.t, a: t.a, lv: t.lv, g: t.g, n: t.n }))));
  const B = JSON.parse(fs.readFileSync(path.join(src, 'books.json'), 'utf8'));
  for (const b of B) {
    fs.mkdirSync(path.join(out, 'books', b.id), { recursive: true });
    for (const c of b.ch) fs.writeFileSync(path.join(out, 'books', b.id, c.n + '.json'), JSON.stringify(c));
  }
  fs.writeFileSync(path.join(out, 'books', 'idx.json'), JSON.stringify(B.map(b => ({ id: b.id, t: b.t, a: b.a, st: b.st, o: b.o, pd: b.pd, intro: b.intro, ch: b.ch.map(c => ({ n: c.n, t: c.t, len: c.len })) }))));
  console.log(`zh 阅读: ${T.length} 篇, ${B.length} 本书 ${B.reduce((a, b) => a + b.ch.length, 0)} 章`);
}
