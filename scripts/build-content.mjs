// Bundle content/ into public/content/ for the app: graph.json (index) + u/<unit>.json (full) + r/<unit>.json (resources).
import { parseRules } from '../src/lib/vidpick.mjs';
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
const richDir = path.join(root, 'content/rich');
const realDir = path.join(root, 'content/real');
// 学生看不到年级：出处里的“四年级”“初二”“小学生”之类去掉
const noGrade = s => String(s || '').replace(/[一二三四五六七八九]年级|初[一二三](?![次步])|高[一二三](?![次步分倍])|小学生?|初中生?|高中生?/g, '').replace(/\s{2,}/g, ' ').trim();
const texQuotes = s => String(s || '').replace(/``/g, '“').replace(/''/g, '”');
import { typeToPoint } from '../src/lib/types.mjs';
const normTex = s => s.replace(/\\dfrac|\\tfrac/g, '\\frac').replace(/\\left|\\right|\\limits|\s/g, '');
function exampleDup(lesson, q, ways = []) {
  const i = lesson.search(/\*\*例/);
  const ex = normTex((i < 0 ? '' : lesson.slice(i)) + ' ' + ways.map(w => [w.body, w.text, w.check?.stem].filter(Boolean).join(' ')).join(' '));
  if (!ex.trim()) return false;
  const segs = [...String(q.stem || '').matchAll(/\$([^$]+)\$/g)].map(m => normTex(m[1]).replace(/=+$/, '')).filter(x => x.length >= 3);
  if (!segs.length || !segs.some(x => x.length >= 5)) return false;
  return segs.every(x => ex.includes(x));
}
const graph = { version: Date.now(), units: [] };
let np = 0, nq = 0;
const bank = {}; // 病因单引用的题：<知识点>/<题号>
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
  // 丰富内容：多种讲法（含互动图）、新题、变式模板；真题库练习题和竞赛挑战题
  const rf0 = path.join(richDir, u.id + '.json');
  const rich = fs.existsSync(rf0) ? JSON.parse(fs.readFileSync(rf0, 'utf8')).points || {} : {};
  const qf0 = path.join(realDir, u.id + '.json');
  const real = fs.existsSync(qf0) ? JSON.parse(fs.readFileSync(qf0, 'utf8')) : {};
  for (const p of d.points) {
    const r = rich[p.id];
    if (r) {
      if (r.ways?.length) p.ways = r.ways;
      const have = new Set(p.questions.map(q => q.id));
      for (const q of r.questions || []) if (!have.has(q.id)) { const { verify, ...rest } = q; p.questions.push(rest); }
      const th = new Set((p.templates || []).map(t => t.id));
      for (const t of r.templates || []) if (!th.has(t.id)) (p.templates = p.templates || []).push(t);
    }
    for (const q of real.points?.[p.id] || []) { const { ref, ...rest } = q; p.questions.push({ ...rest, id: 'a' + rest.id.replace(/^a/, ''), bank: 1 }); }
    for (const q of real.challenge?.[p.id] || []) {
      p.questions.push({ ...q, id: 'c' + q.id.replace(/^\D+/, ''), stem: texQuotes(q.stem), explain: texQuotes(q.explain), choices: (q.choices || []).map(texQuotes), src: noGrade(q.src) || '竞赛题', challenge: 1, difficulty: 3 });
    }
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
    for (const q of p.questions) if (exampleDup(p.lesson || '', q, p.ways || [])) q.ex = 1;
  }
  for (const p of d.points) for (const q of p.questions) bank[`${p.id}/${q.id}`] = q;
  const points = d.points.map(p => {
    const g = { id: p.id, title: p.title, prereq: p.prereq || [], nq: p.questions.length, nt: (p.templates || []).length, kw: p.keywords };
    if (p.ways?.length) g.nw = p.ways.length;
    if (p.kind === 'type') Object.assign(g, { kind: 'type', band: p.band, method: p.method });
    const nsrc = p.questions.filter(q => q.src && !q.bank && !q.challenge).length; if (nsrc) g.nsrc = nsrc;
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
// 高考真题库：content/zhenti（由真题拆解脚本生成）原样拷到 public/content/zhenti
const ztDir = path.join(root, 'content/zhenti');
if (fs.existsSync(path.join(ztDir, 'index.json'))) { fs.cpSync(ztDir, path.join(out, 'zhenti'), { recursive: true }); graph.real = 1; }
// 病因单：把“站里现成的题”换成题目本身，编者核对用的 verify 不带出去；真题表上标出哪些方法有病因单
const wkDir = path.join(root, 'content/weak');
if (graph.real && fs.existsSync(wkDir)) {
  fs.mkdirSync(path.join(out, 'weak'), { recursive: true });
  const mids = []; let miss = 0;
  for (const f of fs.readdirSync(wkDir).filter(f => f.endsWith('.json'))) {
    const T = JSON.parse(fs.readFileSync(path.join(wkDir, f), 'utf8'));
    for (const n of T.nodes) {
      n.q = n.q.map(q => {
        if (!q.ref) { const { verify, ...rest } = q; return { ...rest, type: 'fill' }; }
        const s = bank[q.ref]; if (!s || (s.type && s.type !== 'fill')) { miss++; return null; }
        const o = { type: 'fill' }; for (const k of ['stem', 'answer', 'answerKind', 'explain', 'svg', 'ineqVar', 'accept', 'acceptCount', 'answerExample']) if (s[k] != null) o[k] = s[k];
        return o;
      }).filter(Boolean);
    }
    T.nodes = T.nodes.filter(n => n.q.length);
    fs.writeFileSync(path.join(out, 'weak', f), JSON.stringify(T)); mids.push(T.mid);
    const mf = path.join(out, 'zhenti/m', T.mid + '.json'), refs = JSON.parse(fs.readFileSync(mf, 'utf8'));
    for (const r of refs) if (T.need?.[`${r[0]}#${r[1]}`]) r[5] = 1;
    fs.writeFileSync(mf, JSON.stringify(refs));
  }
  const idxF = path.join(out, 'zhenti/index.json'), idx = JSON.parse(fs.readFileSync(idxF, 'utf8'));
  idx.weak = mids; fs.writeFileSync(idxF, JSON.stringify(idx));
  console.log(`weak: ${mids.length} methods${miss ? `, ${miss} refs missing` : ''}`);
}
const calcF = path.join(root, 'content/calc.json');
if (fs.existsSync(calcF)) { try { JSON.parse(fs.readFileSync(calcF, 'utf8')); fs.copyFileSync(calcF, path.join(out, 'u', 'calc.json')); graph.calc = 1; } catch (e) { console.warn(`skip calc.json: ${e.message}`); } }
// 知识图谱的节点位置和连线（地图页只画学生自己走到的那一片）
graph.map = mapLayout(graph.units);
fs.writeFileSync(path.join(out, 'graph.json'), JSON.stringify(graph));
// 收视频用的挑选规则（每个知识点标题里要有什么、不能有什么）
fs.writeFileSync(path.join(out, 'videos.json'), JSON.stringify(parseRules(fs.readFileSync(path.join(root, 'content/videos.txt'), 'utf8'))));
console.log(`content: ${graph.units.length} units, ${np} points, ${nq} questions`);
