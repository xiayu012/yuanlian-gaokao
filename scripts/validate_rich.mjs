// 校验 content/rich/<单元>.json：覆盖每个知识点、讲法和互动图参数合法、新题和模板走原有校验。
// 用法：node scripts/validate_rich.mjs content/rich/g8bu04.json ...
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { EXPLORE_PARAMS } from '../src/lib/explore.mjs';

const root = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const KINDS = ['see', 'example', 'mistake', 'story', 'formal', 'steps'];
const MATCH_KEYS = ['all', 'any', 'none', 'nums', 'max', 'ops', 'maxOps', 'ans', 'min'];
let errs = 0;
const err = m => { errs++; console.log('ERR ' + m); };
const plain = s => String(s || '').replace(/\$[^$]*\$/g, 'xx').replace(/\s/g, '');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rich-'));
const files = process.argv.slice(2);
const tmpFiles = [];
for (const f of files) {
  let d;
  try { d = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { err(`${f}: JSON ${e.message}`); continue; }
  const uid = d.unit || path.basename(f, '.json');
  const uf = path.join(root, 'content/units', uid + '.json');
  if (!fs.existsSync(uf)) { err(`${f}: no unit ${uid}`); continue; }
  const unit = JSON.parse(fs.readFileSync(uf, 'utf8'));
  const grade = +uid.match(/^g(\d+)/)[1];
  const fake = { unit: uid, points: [] };
  for (const p of unit.points) {
    const r = d.points?.[p.id];
    if (!r) { err(`${f}: missing point ${p.id}`); continue; }
    // 讲法
    const ways = r.ways || [];
    if (ways.length < 3) err(`${p.id}: ways ${ways.length} < 3`);
    const kinds = new Set();
    ways.forEach((w, i) => {
      const at = `${p.id}.ways[${i}]`;
      if (!KINDS.includes(w.kind)) err(`${at}: kind ${w.kind}`);
      if (kinds.has(w.kind)) err(`${at}: duplicate kind ${w.kind}`);
      kinds.add(w.kind);
      if (!w.title || !w.body) err(`${at}: title/body`);
      const L = plain(w.body).length;
      if (L < 60 || L > 700) err(`${at}: body length ${L}`);
      if ((String(w.body).match(/\$/g) || []).length % 2) err(`${at}: unbalanced $`);
      if (w.kind === 'see' && !w.explore) err(`${at}: see needs explore`);
      if (w.explore) {
        const k = w.explore.kind;
        if (k === 'svg') { if (!/^<svg[\s\S]*<\/svg>$/.test(String(w.explore.svg || '').trim())) err(`${at}: bad svg`); }
        else if (!EXPLORE_PARAMS[k]) err(`${at}: explore kind ${k}`);
        else for (const key of Object.keys(w.explore)) if (key !== 'kind' && !EXPLORE_PARAMS[k].includes(key)) err(`${at}: explore ${k} param ${key}`);
        if (k === 'graph') {
          const fns = w.explore.fns || [];
          if (!fns.length) err(`${at}: graph needs fns`);
          const params = w.explore.params || {};
          for (const [nm, spec] of Object.entries(params)) if (!Array.isArray(spec) || spec.length !== 4) err(`${at}: graph param ${nm} needs [min,max,step,init]`);
        }
      }
      if (w.check) {
        fake.points.push({ id: `${p.id}_chk${i}`, title: 'chk', prereq: [], keywords: [], lesson: 'x', questions: [{ id: 'c1', difficulty: 1, explain: w.check.explain || 'x', ...w.check }], templates: [] });
      }
    });
    // 新题
    const qs = r.questions || [];
    if (qs.length < 8) err(`${p.id}: questions ${qs.length} < 8`);
    const types = new Set(qs.map(q => q.type));
    if (qs.length && types.size < 3) err(`${p.id}: only ${types.size} question types`);
    const sig = q => String(q.stem || '').replace(/\s/g, '') + '|' + JSON.stringify(q.choices || '');
    const stems = new Set((p.questions || []).map(sig));
    for (const q of qs) {
      if (!/^r\d+$/.test(q.id)) err(`${p.id}.${q.id}: id must be r1..`);
      if (stems.has(sig(q)) && !q.statements && !q.parts) err(`${p.id}.${q.id}: duplicate stem`);
      stems.add(plain(q.stem));
      if (!q.explain) err(`${p.id}.${q.id}: explain missing`);
    }
    // 模板
    const ts = r.templates || [];
    for (const t of ts) if (!/^v\d+$/.test(t.id)) err(`${p.id}.${t.id}: template id must be v1..`);
    if (r.match !== undefined && r.match !== null) {
      if (grade > 9) err(`${p.id}: match only for g1-g9`);
      for (const k of Object.keys(r.match)) if (!MATCH_KEYS.includes(k)) err(`${p.id}: match key ${k}`);
    }
    fake.points.push({ id: p.id, title: p.title, prereq: [], keywords: p.keywords, lesson: p.lesson, questions: qs, templates: ts.filter(t => !t.type || t.type === 'fill') });
    fake.points.push({ id: p.id + '_ct', title: 'ct', prereq: [], keywords: [], lesson: 'x', questions: [], templates: ts.filter(t => t.type === 'choice' || t.type === 'judge') });
  }
  for (const pid of Object.keys(d.points || {})) if (!unit.points.some(p => p.id === pid)) err(`${f}: unknown point ${pid}`);
  const tf = path.join(tmp, uid + '.json');
  fs.writeFileSync(tf, JSON.stringify(fake));
  tmpFiles.push(tf);
}
const run = (cmd, args) => {
  try { const out = execFileSync(cmd, args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); return out; }
  catch (e) { errs++; return (e.stdout || '') + (e.stderr || ''); }
};
if (tmpFiles.length) {
  const show = s => s.split('\n').filter(l => /ERR|error|Error|fail|FAIL/.test(l)).slice(0, 60).join('\n');
  const a = run('python3', ['scripts/validate_rich_q.py', ...tmpFiles]); if (show(a)) console.log(show(a));
  const b = run('node', ['scripts/validate_templates.mjs', ...tmpFiles]); if (show(b)) console.log(show(b));
  const c = run('node', ['scripts/validate_interactive.mjs', ...tmpFiles]); if (show(c)) console.log(show(c));
}
console.log(errs ? `FAILED (${errs})` : `OK ${files.length} file(s)`);
process.exit(errs ? 1 : 0);
