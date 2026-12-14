// Bundle content/ into public/content/ for the app: graph.json (index) + u/<unit>.json (full) + r/<unit>.json (resources).
import { mapLayout } from './map-layout.mjs';
import fs from 'node:fs';
import path from 'node:path';
const root = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const out = path.join(root, 'public/content');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'u'), { recursive: true });
fs.mkdirSync(path.join(out, 'r'), { recursive: true });
const skeleton = JSON.parse(fs.readFileSync(path.join(root, 'content/skeleton.json'), 'utf8'));
const resDir = path.join(root, 'content/resources');
const typesDir = path.join(root, 'content/types');
import { typeToPoint } from '../src/lib/types.mjs';
const normTex = s => s.replace(/\\dfrac|\\tfrac/g, '\\frac').replace(/\\left|\\right|\\limits|\s/g, '');
function exampleDup(lesson, q) {
  const i = lesson.search(/\*\*例/); if (i < 0) return false;
  const ex = normTex(lesson.slice(i));
  const segs = [...String(q.stem || '').matchAll(/\$([^$]+)\$/g)].map(m => normTex(m[1])).filter(x => x.length >= 3);
  if (!segs.length || !segs.some(x => x.length >= 5)) return false;
  return segs.every(x => ex.includes(x));
}
const graph = { version: Date.now(), units: [] };
let np = 0, nq = 0;
for (const u of skeleton) {
  const f = path.join(root, 'content/units', u.id + '.json');
  const d = JSON.parse(fs.readFileSync(f, 'utf8'));
  // 题型层：高中单元在知识点之后接上题型课（通法 + 例题 + 变式 + 真题）
  const tf = path.join(typesDir, u.id + '.json');
  if (fs.existsSync(tf)) {
    try {
      const td = JSON.parse(fs.readFileSync(tf, 'utf8'));
      for (const t of td.types || []) d.points.push(typeToPoint(t));
    } catch (e) { console.warn(`skip ${tf}: ${e.message}`); }
  }
  // 初中课本不用区间记号，解集写成 x≥-2、-1<x<2：给这些题标上变量，答题和显示都用不等式
  if (+u.id.match(/^g(\d+)/)[1] <= 9) {
    const mark = (q, stem) => {
      if (q.answerKind !== 'interval') return;
      const m = String(q.stem || stem || '').match(/\$([a-z])\$\s*的取值范围/);
      q.ineqVar = m ? m[1] : 'x';
    };
    for (const p of d.points) {
      for (const q of p.questions) { mark(q); for (const pt of q.parts || []) mark(pt, pt.stem); }
      for (const t of p.templates || []) mark(t);
    }
  }
  // 和课上“例”题完全一样的练习题：刚看过答案，课后练习里先不出，留给以后复习
  for (const p of d.points) {
    if (typeof p.lesson !== 'string') continue;
    for (const q of p.questions) if (exampleDup(p.lesson, q)) q.ex = 1;
  }
  const points = d.points.map(p => {
    const g = { id: p.id, title: p.title, prereq: p.prereq || [], nq: p.questions.length, nt: (p.templates || []).length, kw: p.keywords };
    if (p.kind === 'type') Object.assign(g, { kind: 'type', band: p.band, method: p.method });
    const nsrc = p.questions.filter(q => q.src).length; if (nsrc) g.nsrc = nsrc;
    return g;
  });
  np += points.length; nq += points.reduce((s, p) => s + p.nq, 0);
  // 学生看不到年级：标题里给编者看的“（初中）”“（高中）”去掉
  graph.units.push({ ...u, title: u.title.replace(/[（(](小学|初中|高中)[)）]/g, ''), points });
  fs.writeFileSync(path.join(out, 'u', u.id + '.json'), JSON.stringify(d));
  const rf = path.join(resDir, u.id + '.json');
  if (fs.existsSync(rf)) fs.copyFileSync(rf, path.join(out, 'r', u.id + '.json'));
}
// 计算专项（每天一组短计算）：单独一个文件，不进主线
const calcF = path.join(root, 'content/calc.json');
if (fs.existsSync(calcF)) { try { JSON.parse(fs.readFileSync(calcF, 'utf8')); fs.copyFileSync(calcF, path.join(out, 'u', 'calc.json')); graph.calc = 1; } catch (e) { console.warn(`skip calc.json: ${e.message}`); } }
// 知识图谱的节点位置和连线（地图页只画学生自己走到的那一片）
graph.map = mapLayout(graph.units);
fs.writeFileSync(path.join(out, 'graph.json'), JSON.stringify(graph));
console.log(`content: ${graph.units.length} units, ${np} points, ${nq} questions`);
