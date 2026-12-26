// 物理内容打包：content/ph → public/content/ph
//   graph.json（知识点图）、u/<单元>.json（讲解、题、题型课）、zhenti/（方法表、每个方法的题、整卷；格式和数学真题库一样）
import fs from 'node:fs';
import path from 'node:path';
import { mapLayout } from './map-layout.mjs';
import { typeToPoint } from '../src/lib/types.mjs';
import { fixTemplate, markPh } from '../src/lib/phbuild.mjs';
import { parseRules } from '../src/lib/vidpick.mjs';
// 讲解分段：单个换行也算分段；一段超过 130 字就在句号处断开，“结论”单独一段，手机上不挤成一整块
const vis = t => t.replace(/\$[^$]*\$/g, 'xxx').replace(/\*\*/g, '').length;
const even = t => (t.match(/\$/g) || []).length % 2 === 0 && (t.match(/\*\*/g) || []).length % 2 === 0;
function paras(md) {
  if (typeof md !== 'string') return md;
  if (/\$\$/.test(md)) return md;
  return md.replace(/([^\n])\n(?!\n|\d+\. |[-*|] |\||$)/g, '$1\n\n').split(/\n\s*\n/).flatMap(p => {
    if (vis(p) <= 130 || /^(\d+\. |[-*|#] |\||<svg|!\[)/.test(p) || /\n/.test(p)) return [p];
    const out = []; let cur = '';
    for (const x of p.match(/[^。！？]+[。！？]+[”’」）]?|[^。！？]+$/g) || [p]) {
      if (cur && even(cur) && (/^结论/.test(x) || vis(cur) >= 90 || (vis(cur) >= 45 && vis(cur) + vis(x) > 120))) { out.push(cur); cur = ''; }
      cur += x;
    }
    if (cur) { if (out.length && (vis(cur) < 14 || !even(cur))) out[out.length - 1] += cur; else out.push(cur); }
    return out;
  }).join('\n\n');
}
const root = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const src = path.join(root, 'content/ph'), out = path.join(root, 'public/content/ph');
const read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const write = (f, d) => fs.writeFileSync(path.join(out, f), JSON.stringify(d));
fs.rmSync(out, { recursive: true, force: true });
for (const d of ['u', 'zhenti/m', 'zhenti/p']) fs.mkdirSync(path.join(out, d), { recursive: true });

// ---------- 单元 ----------
// 横轴是距离、位置的正弦图：刻度写成普通数，不写成 π 的倍数（trig: false）
const graph = { version: Date.now(), max: 100, units: [] };
let np = 0, nq = 0;
for (const u of read(path.join(src, 'skeleton.json'))) {
  const f = path.join(src, 'units', u.id + '.json');
  if (!fs.existsSync(f)) { console.warn(`ph: 缺单元 ${u.id}`); continue; }
  const d = read(f);
  const points = [];
  for (const p of d.points) {
    points.push({ ...p, questions: p.questions.map(q => markPh(q)), templates: (p.templates || []).map(t => ({ ...markPh(fixTemplate(t)) })), lesson: paras(p.lesson), ways: (p.ways || []).map(w => ({ ...w, body: paras(w.body), ...(w.check ? { check: markPh(w.check) } : {}), ...(w.explore?.kind === 'graph' && w.explore.fns.some(f => /pi\*x\/|sin\(a\*x\+/.test(f.f)) ? { explore: { ...w.explore, trig: false } } : {}) })) });
  }
  for (const t of d.types || []) {
    const p = typeToPoint(t, { svg: true });
    points.push({ ...p, questions: p.questions.map(q => markPh(q)) });
  }
  fs.writeFileSync(path.join(out, 'u', u.id + '.json'), JSON.stringify({ unit: u.id, points }));
  const g = points.map(p => {
    const x = { id: p.id, title: p.title, prereq: p.prereq || [], nq: p.questions.length, nt: (p.templates || []).length, kw: p.keywords };
    if (p.ways?.length) x.nw = p.ways.length;
    if (p.kind === 'type') Object.assign(x, { kind: 'type', band: p.band, method: p.method });
    return x;
  });
  const { types, ...rest } = u;
  graph.units.push({ ...rest, points: g });
  np += g.length; nq += g.reduce((s, p) => s + p.nq, 0);
}
graph.map = mapLayout(graph.units);
write('graph.json', graph);
write('videos.json', parseRules(fs.readFileSync(path.join(src, 'videos.txt'), 'utf8')));

// ---------- 真题库 ----------
const list = d => (fs.existsSync(path.join(src, d)) ? fs.readdirSync(path.join(src, d)).filter(f => f.endsWith('.json')).sort() : []);
const pic = s => (typeof s === 'string' ? s.replace(/!\[[^\]]*\]\((?:ob\/(\d+)|([\w.-]+\.webp))\)/g, (_, a, b) => `![](/gaokao/ph-img/${a ? `ob${a}.webp` : b})`) : s);
const cnPart = i => `**(${i + 1})** `;
function clean(q) {
  const o = markPh(q); delete o.id; delete o.src;
  o.stem = pic(o.stem); o.explain = pic(o.explain);
  if (o.choices) o.choices = o.choices.map(pic);
  if (o.parts) {
    o.parts = o.parts.map(p => ({ ...p, stem: pic(p.stem), ...(p.sol ? { sol: pic(p.sol) } : {}), ...(p.choices ? { choices: p.choices.map(pic) } : {}) }));
    if (!o.explain) { const s = o.parts.map((p, i) => (p.sol ? (o.parts.length > 1 && !/^\s*[（(]\d[）)]/.test(p.sol) ? cnPart(i) : '') + p.sol : '')).filter(Boolean); if (s.length) o.explain = s.join('\n\n'); }
  }
  return o;
}
const papers = [];
for (const f of list('papers')) { const d = read(path.join(src, 'papers', f)); papers.push({ id: d.s, title: d.t, year: d.y, exam: 1, qs: d.qs.map(clean) }); }
// 散题按原编号每 25 道一册（编号固定，以后增删别的题不会串号）
const packs = {};
for (const f of list('bank')) for (const q of read(path.join(src, 'bank', f))) {
  const [k, no] = q.id.split('-'), n = +no + 1, b = String(Math.floor((n - 1) / 25)).padStart(2, '0'), id = `ph-${k}${b}`;
  const P = packs[id] || (packs[id] = { id, title: '高考模考题', year: q.year || null, qs: [] });
  const o = clean(q);
  const label = k === "ob" ? "高考模考题" : String(q.src || '').replace(/^(\d{4})\s*年?\s*(.*)$/, '$1年$2').replace(/(课标)(Ⅰ|Ⅱ|Ⅲ)$/, '$1$2卷');
  o.src = label; o.year = +(label.match(/^\d{4}/) || [])[0] || 0;
  o.pts = o.pts || (o.type === 'steps' ? Math.min(16, Math.max(6, 4 * o.parts.length)) : 6);
  P.qs.push({ q: n, ...o });
}
papers.push(...Object.values(packs).sort((a, b) => a.id.localeCompare(b.id)));
const meths = read(path.join(src, 'methods.json')), refs = Object.fromEntries(meths.map(m => [m.id, []]));
let nReal = 0;
for (const P of papers) {
  P.qs.sort((a, b) => a.q - b.q);
  fs.writeFileSync(path.join(out, 'zhenti/p', P.id + '.json'), JSON.stringify({ id: P.id, title: P.title, year: P.year, qs: P.qs }));
  for (const q of P.qs) { nReal++; (q.m || []).forEach((m, i) => { if (!refs[m]) throw new Error(`${P.id}#${q.q}: 方法 ${m} 不存在`); refs[m].push([P.id, q.q, i ? 0 : 1, q.year || P.year || 0, q.d || 3]); }); }
}
const gk = Object.fromEntries(graph.units.map(u => [u.id, u.gaokao || 0])), cnt = {};
for (const m of meths) cnt[m.u] = (cnt[m.u] || 0) + 1;
const exam = new Set(papers.filter(p => p.exam).map(p => p.id));
const methods = meths.map(m => {
  const r = refs[m.id], n = r.filter(x => !exam.has(x[0])).length;
  fs.writeFileSync(path.join(out, 'zhenti/m', m.id + '.json'), JSON.stringify(r));
  // n：平时能练的题数（整卷留着实战，不算）；n1：其中主方法就是它的；sv：这个方法在卷面上大约值几分
  return { id: m.id, u: m.u, b: m.b, name: m.name, n, n1: r.filter(x => x[2] && !exam.has(x[0])).length, sv: +(2 * (gk[m.u] || 0) / (cnt[m.u] || 1) + Math.min(2, r.filter(x => x[2] && exam.has(x[0])).length / 3)).toFixed(2) };
});
write('zhenti/index.json', { src: { ob: 'OlympiadBench（MIT）', mm: 'GAOKAO-MM、GAOKAO-Bench（Apache-2.0）', hn: 'LightYourJourney/gaokao-physics-latex（CC BY 4.0）' }, methods, papers: papers.map(p => ({ s: p.id, t: p.title, y: p.year || 0, n: p.qs.length, all: p.qs.length, ...(p.exam ? { exam: 1 } : {}) })) });
console.log(`ph: ${graph.units.length} units, ${np} points, ${nq} questions; 真题 ${nReal}（整卷 ${exam.size} 套），有题的方法 ${methods.filter(m => m.n).length}/${methods.length}`);
