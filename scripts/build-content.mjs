// Bundle content/ into public/content/ for the app: graph.json (index) + u/<unit>.json (full) + r/<unit>.json (resources).
import fs from 'node:fs';
import path from 'node:path';
const root = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const out = path.join(root, 'public/content');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'u'), { recursive: true });
fs.mkdirSync(path.join(out, 'r'), { recursive: true });
const skeleton = JSON.parse(fs.readFileSync(path.join(root, 'content/skeleton.json'), 'utf8'));
const resDir = path.join(root, 'content/resources');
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
  const points = d.points.map(p => ({ id: p.id, title: p.title, prereq: p.prereq || [], nq: p.questions.length, nt: (p.templates || []).length, kw: p.keywords }));
  np += points.length; nq += points.reduce((s, p) => s + p.nq, 0);
  graph.units.push({ ...u, points });
  fs.writeFileSync(path.join(out, 'u', u.id + '.json'), JSON.stringify(d));
  const rf = path.join(resDir, u.id + '.json');
  if (fs.existsSync(rf)) fs.copyFileSync(rf, path.join(out, 'r', u.id + '.json'));
}
fs.writeFileSync(path.join(out, 'graph.json'), JSON.stringify(graph));
console.log(`content: ${graph.units.length} units, ${np} points, ${nq} questions`);
