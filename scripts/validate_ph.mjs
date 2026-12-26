// 校验物理单元文件：结构、互动图参数、每道题用网页同一套判题代码拿标准答案作答必须判对、verify 核对、模板抽样。
// 用法：node scripts/validate_ph.mjs content/ph/units/phab05.json ...
import fs from 'node:fs';
import path from 'node:path';
import { create, all } from 'mathjs';
import katex from 'katex';
import { EXPLORE_PARAMS } from '../src/lib/explore.mjs';
import { PH_EXPLORE_PARAMS } from '../src/lib/phexplore.mjs';
import { checkAnswer } from '../src/lib/check.mjs';
import { validateWidget, isWidgetType } from '../src/lib/widgets.mjs';
import { genFromTemplate } from '../src/lib/templates.mjs';
import { fixTemplate, markPh } from '../src/lib/phbuild.mjs';
import { normVar, varsOf, parse, normInput, numTol, evalNode } from '../src/lib/phys.mjs';
const math = create(all, {});
const root = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const skel = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(root, 'content/ph/skeleton.json'), 'utf8')).map(u => [u.id, u]));
let errs = 0; const err = m => { errs++; console.log('ERR ' + m); }; const warn = m => { if (process.env.WARN !== '0') console.log('WARN ' + m); };
const KINDS = ['see', 'example', 'mistake', 'story', 'formal', 'steps'];
const texOk = (s, at) => {
  const t = String(s ?? '');
  if ((t.replace(/\\\$/g, '').match(/\$/g) || []).length % 2) return err(`${at}: $ 不成对`);
  for (const m of t.matchAll(/\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g)) { try { katex.renderToString(m[1] || m[2], { throwOnError: true, strict: false }); } catch (e) { err(`${at}: TeX ${e.message.slice(0, 90)} :: ${(m[1] || m[2]).slice(0, 60)}`); } }
  if (/[\t\f\v\b\r]/.test(t)) err(`${at}: 有控制字符（JSON 里反斜杠要写两个）`);
};
const plain = s => String(s || '').replace(/\$[^$]*\$/g, 'xx').replace(/\s/g, '');
const blanks = s => (String(s || '').replace(/\$[^$]*\$/g, '').match(/_{2,}/g) || []).length;
let nq = 0, nver = 0, nsvg = 0, longest = 0, nch = 0;
function svgOk(s, at) { if (s == null) return; nsvg++; if (!/^<svg[\s\S]*<\/svg>$/.test(String(s).trim()) || /<script|href=|<image/.test(s)) err(`${at}: svg 不合法`); if (!/viewBox=/.test(s)) err(`${at}: svg 缺 viewBox`); let d = 0; for (const m of s.matchAll(/<(\/?)([a-zA-Z]+)([^>]*?)(\/?)>/g)) { if (m[1]) d--; else if (!m[4]) d++; } if (d) err(`${at}: svg 标签不配对`); }
export function checkQ(q, at, { part = false, stemAll = '' } = {}) {
  nq++;
  { const m = markPh(q, stemAll); q.ph = 1; if (m.sig) q.sig = m.sig; }
  const type = q.type || 'fill';
  if (!q.stem && type !== 'judge') err(`${at}: 缺 stem`);
  texOk(q.stem, at + '.stem'); texOk(q.explain, at + '.explain'); svgOk(q.svg, at);
  (q.choices || []).forEach((c, i) => texOk(c, `${at}.choices[${i}]`));
  if (!part && !q.svg && !/!\[/.test(q.stem) && /如图|图中|图示|所示的?(图|电路)/.test(q.stem)) err(`${at}: 题干说“如图”但没有图`);
  if (/初[一二三]|高[一二三](?![度倍])|年级|中考|高考/.test(plain(q.stem))) err(`${at}: 题干出现年级或考试名`);
  if (type === 'choice') {
    if (!Array.isArray(q.choices) || q.choices.length < 2 || !Number.isInteger(q.answer) || !(q.answer >= 0 && q.answer < q.choices.length)) return err(`${at}: choices/answer`);
    if (new Set(q.choices.map(String)).size !== q.choices.length) err(`${at}: 选项重复`);
    const L = q.choices.map(c => plain(c).length); nch++; if (L[q.answer] === Math.max(...L) && L.filter(x => x === L[q.answer]).length === 1 && Math.max(...L) > 6) longest++;
  } else if (type === 'multi') {
    if (!Array.isArray(q.choices) || q.choices.length < 3 || !Array.isArray(q.answer) || !q.answer.length || q.answer.some(i => !(i >= 0 && i < q.choices.length)) || new Set(q.answer).size !== q.answer.length) return err(`${at}: multi`);
  } else if (type === 'steps') {
    if (!Array.isArray(q.parts) || !q.parts.length) return err(`${at}: parts`);
    if (!part && !q.svg && !/!\[/.test(q.stem) && q.parts.some(p => /如图|图中/.test(p.stem || '') && !p.svg && !/!\[/.test(p.stem))) err(`${at}: 小问说“如图”但没有图`);
    q.parts.forEach((p, i) => { if (p.type === 'self') return; checkQ(p, `${at}.parts[${i}]`, { part: true, stemAll: q.stem }); });
  } else if (isWidgetType(type)) {
    const e = validateWidget(q); e.forEach(x => err(`${at}: ${x}`));
    if (type === 'order' && q.answer.length > 2 && q.answer.every((x, i) => x === i)) { /* 显示时会打乱 */ }
  } else if (type === 'fill') {
    const kind = q.answerKind || 'number';
    if (!['number', 'expr', 'tuple', 'set'].includes(kind)) return err(`${at}: answerKind ${kind}`);
    if (q.answer == null || q.answer === '') return err(`${at}: 缺 answer`);
    const b = blanks(q.stem), A = String(q.answer).split(',');
    if (kind === 'tuple' && b !== A.length) err(`${at}: ____ 有 ${b} 处，答案有 ${A.length} 个`);
    if (kind !== 'tuple' && b !== 1) err(`${at}: ____ 应有 1 处，实际 ${b} 处`);
    if (!checkAnswer(q, String(q.answer))) return err(`${at}: 标准答案自己判不对 ${q.answer}`);
    const vars = (q.vars || []).map(normVar);
    try {
      for (const a of A) for (const v of varsOf(parse(normInput(a, vars)))) if (!vars.includes(v)) err(`${at}: 答案里的 ${v} 不在 vars 里`);
      if (kind === 'expr' && !vars.length) err(`${at}: expr 要写 vars`);
    } catch (e) { err(`${at}: 答案解析 ${e.message}`); }
    if (q.verify != null) {
      nver++;
      try {
        const v = [].concat(math.evaluate(`[${[].concat(q.verify).join(',')}]`).toArray()).map(Number);
        if (v.length !== A.length) err(`${at}: verify 个数`);
        else A.forEach((a, i) => { const x = evalNode(parse(normInput(a)), {}); if (Math.abs(v[i] - x) > numTol(a, q) * 1.02 + 1e-9 * Math.abs(x) && !(q.range && v[i] >= q.range[0] && v[i] <= q.range[1])) err(`${at}: verify=${v[i]} answer=${a}`); });
      } catch (e) { err(`${at}: verify ${e.message}`); }
    } else if (kind === 'number' && !q.range && !/^[01234567]$/.test(String(q.answer))) warn(`${at}: 数值题没有 verify`);
  } else err(`${at}: type ${type}`);
}
function checkExplore(e, at) {
  if (!e?.kind) return err(`${at}: explore`);
  if (e.kind === 'svg') return svgOk(e.svg, at);
  const P = PH_EXPLORE_PARAMS[e.kind] || (e.kind === 'graph' ? EXPLORE_PARAMS.graph : null);
  if (!P) return err(`${at}: explore kind ${e.kind}`);
  for (const k of Object.keys(e)) if (k !== 'kind' && !P.includes(k)) err(`${at}: explore ${e.kind} 没有参数 ${k}`);
  if (e.kind === 'graph') { if (!e.fns?.length) err(`${at}: graph 要 fns`); for (const [n, s] of Object.entries(e.params || {})) if (!Array.isArray(s) || s.length !== 4) err(`${at}: graph 参数 ${n} 要 [min,max,step,init]`); }
}
function checkT(t0, at) {
  const t = fixTemplate(t0);
  for (const s of [t.stem, t.explain, ...(t.choices || [])]) for (const m of String(s || '').replace(/\$[^$]*\$/g, '').matchAll(/\{([a-zA-Z_]\w*)(:\w+)?\}/g)) if (!(m[1] in { ...(t.vars || {}), ...(t.let || {}) })) err(`${at}: 占位符 ${m[0]} 没有这个变量`);
  let ok = 0, fail = '';
  for (let i = 0; i < 200; i++) { try { const g = genFromTemplate(t); if (g) { ok++; if (i < 12) { const q = { ...g, ph: 1, sig: t.sig, tol: t.tol }; texOk(g.stem, at); texOk(g.explain, at + '.explain'); if (/\{[a-zA-Z_]\w*(:\w+)?\}/.test(g.stem.replace(/\$[^$]*\$/g, ''))) err(`${at}: 占位符没替换 ${g.stem.slice(0, 60)}`); if (g.type === 'fill') { if (!checkAnswer(q, String(g.answer))) err(`${at}: 判不对 ${g.answer}`); const x = Number(evalNode(parse(normInput(String(g.answer).split(',')[0])), {})); if (!isFinite(x)) err(`${at}: 答案不是数`); if (blanks(g.stem) !== String(g.answer).split(',').length) err(`${at}: 空的个数不对`); } } } } catch (e) { fail = e.message; } }
  if (ok < 100) err(`${at}: 200 次只生成 ${ok} 次 ${fail}`);
}
if (process.argv[1] === new URL(import.meta.url).pathname) {
  for (const f of process.argv.slice(2)) {
    let d; try { d = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { err(`${f}: JSON ${e.message}`); continue; }
    const u = skel[d.unit]; if (!u) { err(`${f}: unit ${d.unit}`); continue; }
    if (JSON.stringify((d.points || []).map(p => p.id)) !== JSON.stringify(u.points.map(p => p.id))) err(`${f}: points id 和骨架不一致`);
    if (JSON.stringify((d.types || []).map(p => p.id)) !== JSON.stringify(u.types.map(p => p.id))) err(`${f}: types id 和骨架不一致`);
    (d.points || []).forEach((p, pi) => {
      if (p.title !== u.points[pi]?.title) err(`${p.id}: title 应为 ${u.points[pi]?.title}`);
      if (!p.keywords?.length) err(`${p.id}: keywords`);
      for (const q of p.prereq || []) if (!u.points.slice(0, pi).some(x => x.id === q)) err(`${p.id}: prereq ${q}`);
      const L = plain(p.lesson).length; if (L < 120 || L > 900) err(`${p.id}: lesson 长度 ${L}`); texOk(p.lesson, p.id + '.lesson');
      if (!/\*\*例/.test(p.lesson)) err(`${p.id}: lesson 缺 **例**`);
      const W = p.ways || []; if (W.length !== 3) err(`${p.id}: ways 要 3 种`);
      if (new Set(W.map(w => w.kind)).size !== W.length) err(`${p.id}: ways 的 kind 重复`);
      if (!W.some(w => w.kind === 'see')) err(`${p.id}: 缺 see`);
      W.forEach((w, i) => { const at = `${p.id}.ways[${i}]`; if (w.id !== `w${i + 1}`) err(`${at}: id`); if (!KINDS.includes(w.kind)) err(`${at}: kind`); if (!w.title || plain(w.body).length < 60 || plain(w.body).length > 750) err(`${at}: title/body 长度 ${plain(w.body).length}`); texOk(w.body, at); if (w.kind === 'see' && !w.explore) err(`${at}: see 要 explore`); if (w.explore) checkExplore(w.explore, at); if (w.check) checkQ({ ...w.check }, at + '.check'); else if (['see', 'mistake'].includes(w.kind)) err(`${at}: 要 check`); });
      const Q = p.questions || []; if (Q.length < 10) err(`${p.id}: 题目 ${Q.length} < 10`);
      if (new Set(Q.map(q => q.id)).size !== Q.length) err(`${p.id}: 题目 id 重复`);
      if (new Set(Q.map(q => q.type)).size < 4) err(`${p.id}: 题型少于 4 种`);
      if (new Set(Q.map(q => plain(q.stem) + String(q.stem))).size !== Q.length) err(`${p.id}: 题干重复`);
      const D = [0, 0, 0, 0]; Q.forEach(q => D[q.difficulty]++); if (D[1] < 2 || D[2] < 3 || D[3] < 2) err(`${p.id}: 难度分布 ${D.slice(1)}`);
      Q.forEach(q => { if (!q.explain) err(`${p.id}.${q.id}: explain`); checkQ({ ...q }, `${p.id}.${q.id}`); });
      const T = p.templates || []; if (!T.length) err(`${p.id}: templates`); T.forEach(t => checkT(t, `${p.id}.${t.id}`));
    });
    (d.types || []).forEach((t, ti) => {
      const s = u.types[ti]; if (!s) return; const at = t.id;
      if (t.title !== s.title || t.band !== s.band) err(`${at}: title/band 和骨架不一致`);
      if (!t.prereq?.length) err(`${at}: prereq`); for (const q of t.prereq || []) if (!(u.points.some(x => x.id === q) || u.types.slice(0, ti).some(x => x.id === q))) err(`${at}: prereq ${q}`);
      if (!t.method?.name || !(t.method.steps?.length >= 3)) err(`${at}: method`); (t.method?.steps || []).forEach(x => texOk(x, at + '.method')); texOk(t.norm, at + '.norm');
      if (t.examples?.length !== 2 || !t.examples[1].last) err(`${at}: examples`); (t.examples || []).forEach((e, i) => { texOk(e.stem, `${at}.ex${i}`); e.steps.forEach(x => texOk(x, `${at}.ex${i}`)); svgOk(e.svg, `${at}.ex${i}`); if (/如图/.test(e.stem) && !e.svg) err(`${at}.ex${i}: 如图没有图`); }); if (t.examples?.[1]?.last) checkQ({ ...t.examples[1].last }, at + '.last');
      const Q = t.questions || []; if (Q.length < 6) err(`${at}: 题目 ${Q.length} < 6`); if (Q.filter(q => q.type === 'steps').length < 2) err(`${at}: steps 大题少于 2 道`);
      for (const k of ['基础', '中档', '压轴']) if (!Q.some(q => q.tier === k)) err(`${at}: 缺 ${k}`);
      Q.forEach(q => { if (!q.explain) err(`${at}.${q.id}: explain`); checkQ({ ...q }, `${at}.${q.id}`); });
    });
  }
  if (nch > 20 && longest / nch > 0.4) err(`正确项是最长选项的占 ${longest}/${nch}，要降到四成以下`);
  console.log(`${errs ? 'FAILED ' + errs : 'OK'} questions=${nq} verified=${nver} svg=${nsvg} longest=${longest}/${nch}`);
  process.exit(errs ? 1 : 0);
}
