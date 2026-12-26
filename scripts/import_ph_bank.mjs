// 把核对好的真题批次搬进仓库（在做题库的机器上跑一次，不属于网站构建）：
//   node scripts/import_ph_bank.mjs <批次目录 final> <整卷目录 papers> <图片目录 img>
// 只搬用到的图片到 public/ph-img/
import fs from 'node:fs';
import path from 'node:path';
const root = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const [fin, pap, img] = process.argv.slice(2);
const bank = path.join(root, 'content/ph/bank'), papers = path.join(root, 'content/ph/papers'), out = path.join(root, 'public/ph-img');
for (const d of [bank, papers, out]) { fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true }); }
const used = new Set(), miss = new Set(); let n = 0;
const imgs = s => { for (const m of s.matchAll(/!\[[^\]]*\]\((?:ob\/(\d+)|([\w.-]+\.webp))\)/g)) used.add(m[1] ? `ob${m[1]}.webp` : m[2]); };
for (const [from, to] of [[fin, bank], [pap, papers]]) {
  if (!from || !fs.existsSync(from)) continue;
  for (const f of fs.readdirSync(from).filter(f => f.endsWith('.json')).sort()) {
    const d = JSON.parse(fs.readFileSync(path.join(from, f), 'utf8'));
    if (Array.isArray(d) && !d.length) continue;
    const s = JSON.stringify(d); imgs(s); n += (d.qs || d).length;
    fs.writeFileSync(path.join(to, f), JSON.stringify(d, null, 0) + '\n');
  }
}
let size = 0;
for (const f of used) { const p = path.join(img, f); if (!fs.existsSync(p)) { miss.add(f); continue; } fs.copyFileSync(p, path.join(out, f)); size += fs.statSync(p).size; }
console.log(`ph bank: ${n} 题，图 ${used.size - miss.size} 张 ${(size / 1e6).toFixed(1)} MB${miss.size ? `，缺图 ${[...miss].join(' ')}` : ''}`);
process.exitCode = miss.size ? 1 : 0;
