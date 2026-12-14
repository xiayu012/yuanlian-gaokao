// 校验题型文件：结构 + 用 SymPy（validate_content.py）和网页判题代码（validate_interactive.mjs）核对每道题。
// 用法：node scripts/validate_types.mjs content/types/<单元>.json ...
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { typeToPoint } from '../src/lib/types.mjs';
const root = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const skeleton = JSON.parse(fs.readFileSync(path.join(root, 'content/skeleton.json'), 'utf8'));
let errs = 0;
const err = m => { errs++; console.log('ERR', m); };
for (const f of process.argv.slice(2)) {
  let d;
  try { d = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { err(`${f}: bad json ${e.message}`); continue; }
  const uid = d.unit;
  if (!skeleton.some(u => u.id === uid)) { err(`${f}: unknown unit ${uid}`); continue; }
  const unit = JSON.parse(fs.readFileSync(path.join(root, 'content/units', uid + '.json'), 'utf8'));
  const pointIds = unit.points.map(p => p.id);
  const types = d.types || [];
  types.forEach((t, i) => {
    const w = `${f}:${t.id}`;
    if (t.id !== `${uid}t${String(i + 1).padStart(2, '0')}`) err(`${w}: id should be ${uid}t${String(i + 1).padStart(2, '0')}`);
    for (const k of ['title', 'method', 'examples', 'questions', 'keywords']) if (!t[k]) err(`${w}: missing ${k}`);
    if (![1, 2, 3].includes(t.band)) err(`${w}: band must be 1/2/3`);
    if (!t.prereq?.length) err(`${w}: prereq empty`);
    for (const p of t.prereq || []) if (!pointIds.includes(p) && !types.slice(0, i).some(x => x.id === p)) err(`${w}: prereq ${p} unknown`);
    if (!t.method?.name || !(t.method?.steps?.length >= 3)) err(`${w}: method needs name + >=3 steps`);
    if ((t.examples || []).length !== 2) err(`${w}: need exactly 2 examples`);
    else if (!t.examples[1].last) err(`${w}: example 2 needs last`);
    const qs = t.questions || [];
    if (qs.length < 6) err(`${w}: only ${qs.length} questions`);
    for (const tier of ['基础', '中档', '压轴']) if (!qs.some(q => q.tier === tier)) err(`${w}: no ${tier} question`);
    for (const q of qs) if (!['基础', '中档', '压轴'].includes(q.tier)) err(`${w}:${q.id}: bad tier ${q.tier}`);
    if (qs.filter(q => q.type === 'steps').length < 2) err(`${w}: need >=2 steps questions`);
    for (const q of qs) if (!q.explain) err(`${w}:${q.id}: missing explain`);
    if (new Set(qs.map(q => q.id)).size !== qs.length) err(`${w}: duplicate question ids`);
  });
  // 转成知识点格式，交给原有的两套核对
  const pts = types.map((t, i) => ({ ...typeToPoint(t), id: `${uid}p${String(i + 1).padStart(2, '0')}`, prereq: [] }));
  if (!pts.length) { err(`${f}: no types`); continue; }
  const chunks = [];
  for (let i = 0; i < pts.length; i += 8) chunks.push(pts.slice(i, i + 8).map((p, j) => ({ ...p, id: `${uid}p${String(j + 1).padStart(2, '0')}` })));
  chunks.forEach((c, k) => {
    const tmp = path.join(os.tmpdir(), `vt_${uid}_${k}.json`);
    fs.writeFileSync(tmp, JSON.stringify({ unit: uid, points: c }));
    for (const [cmd, args] of [['python3', [path.join(root, 'scripts/validate_content.py'), tmp]], ['node', [path.join(root, 'scripts/validate_interactive.mjs'), tmp]]]) {
      try { const o = execFileSync(cmd, args, { encoding: 'utf8' }); if (process.env.SHOW) process.stdout.write(o); }
      catch (e) {
        const lines = String(e.stdout || '').split('\n').filter(l => l.startsWith('ERR'));
        // 把临时编号换回题型编号
        for (const l of lines) err(l.replace(/^ERR /, '').replace(tmp, f).replace(new RegExp(`${uid}p(\\d\\d)`, 'g'), (_, n) => `${uid}t${String(k * 8 + +n).padStart(2, '0')}`));
        if (!lines.length) err(`${f}: ${cmd} failed ${e.message}`);
      }
    }
  });
  console.log(`${f}: ${types.length} types, ${types.reduce((s, t) => s + (t.questions?.length || 0), 0)} questions, ${types.reduce((s, t) => s + (t.questions || []).filter(q => q.src).length, 0)} with src`);
}
console.log(`errors=${errs}`);
process.exit(errs ? 1 : 0);
