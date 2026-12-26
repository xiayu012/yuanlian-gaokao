// 物理配图上下留白太多时裁紧 viewBox（只动上下，不动左右和图的内容）。
// 用法：node scripts/crop_svg_ph.mjs content/ph/units/*.json content/ph/bank/*.json   （可重复跑，裁过的不会再变）
import fs from 'fs';
import sharp from 'sharp';

const PAD = 8, MIN = 14; // 留边；空白超过 MIN 才裁
const svgs = (o, out = new Set()) => {
  if (typeof o === 'string') { for (const m of o.matchAll(/<svg[\s\S]*?<\/svg>/g)) out.add(m[0]); }
  else if (o && typeof o === 'object') for (const v of Object.values(o)) svgs(v, out);
  return out;
};
async function crop(s) {
  const m = s.match(/viewBox="\s*(-?[\d.]+)[ ,]+(-?[\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)\s*"/);
  if (!m) return null;
  const [x, y, w, h] = m.slice(1).map(Number);
  const src = s.replace(/^<svg/, `<svg width="${w * 2}" height="${h * 2}"`).replace(/^(<svg(?![^>]*xmlns=))/, '$1 xmlns="http://www.w3.org/2000/svg"').replace(/currentColor/g, '#000');
  const { data, info } = await sharp(Buffer.from(src)).flatten({ background: '#fff' }).greyscale().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, row = r => { for (let c = 0; c < W; c++) if (data[(r * W + c) * info.channels] < 235) return true; return false; };
  let a = 0, b = H - 1; while (a < H && !row(a)) a++; while (b > a && !row(b)) b--;
  if (a >= b) return null;
  let top = y + a / H * h, bot = y + (b + 1) / H * h;
  if (!/transform/.test(s)) for (const t of s.matchAll(/<text[^>]*\sy="(-?[\d.]+)"/g)) { top = Math.min(top, +t[1] - 13); bot = Math.max(bot, +t[1] + 4); } // 本机缺字体时字画不出来，用坐标兜底
  const t2 = top - y > MIN ? Math.floor(top - PAD) : y, b2 = y + h - bot > MIN ? Math.ceil(bot + PAD) : y + h;
  if (t2 === y && b2 === y + h) return null;
  return s.replace(m[0], `viewBox="${x} ${t2} ${w} ${+(b2 - t2).toFixed(2)}"`);
}
let n = 0;
for (const f of process.argv.slice(2)) {
  let raw = fs.readFileSync(f, 'utf8'), k = 0;
  for (const s of svgs(JSON.parse(raw))) {
    let c; try { c = await crop(s); } catch (e) { console.log('读不了', f, e.message.slice(0, 80)); continue; }
    if (!c) continue;
    const a = JSON.stringify(s).slice(1, -1), b = JSON.stringify(c).slice(1, -1);
    if (!raw.includes(a)) { console.log('原文找不到', f, a.slice(0, 80)); continue; }
    raw = raw.split(a).join(b); k++;
  }
  if (k) { JSON.parse(raw); fs.writeFileSync(f, raw); n += k; }
}
console.log('裁了', n, '张');
