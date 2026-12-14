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
const graph = { version: Date.now(), units: [] };
let np = 0, nq = 0;
for (const u of skeleton) {
  const f = path.join(root, 'content/units', u.id + '.json');
  const d = JSON.parse(fs.readFileSync(f, 'utf8'));
  const points = d.points.map(p => ({ id: p.id, title: p.title, prereq: p.prereq || [], nq: p.questions.length, nt: (p.templates || []).length, kw: p.keywords }));
  np += points.length; nq += points.reduce((s, p) => s + p.nq, 0);
  graph.units.push({ ...u, points });
  fs.writeFileSync(path.join(out, 'u', u.id + '.json'), JSON.stringify(d));
  const rf = path.join(resDir, u.id + '.json');
  if (fs.existsSync(rf)) fs.copyFileSync(rf, path.join(out, 'r', u.id + '.json'));
}
fs.writeFileSync(path.join(out, 'graph.json'), JSON.stringify(graph));
console.log(`content: ${graph.units.length} units, ${np} points, ${nq} questions`);
