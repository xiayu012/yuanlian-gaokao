// 全量题目体检：node scripts/audit_items.mjs [--json out.json]
// 对网站会出的每一道题（知识点题库、变式模板生成的题、计算练习、高考真题库）逐题检查：
// 1. 用题目自带的键盘能不能把标准答案敲出来，敲出来以后判题器判不判对（学生会做却被判错，是最伤人的 bug）
// 2. 明显错的答案（0、1、2、-1、999）会不会被判对
// 3. 选择题答案下标、选项重复；多选答案
// 4. 题干、选项、解析里的公式 KaTeX 能不能渲染；有没有 undefined / NaN 之类的残留
// 5. 解析是否缺失
// 6. 模板生成的题：生成失败率、答案不是有限数
import fs from 'node:fs';
import path from 'node:path';
import katex from 'katex';
import { checkAnswer, displayAnswer } from '../src/lib/check.mjs';
import { pointKeys, itemKeys, sortKeys, completeGroups, baseKeys, slotCount } from '../src/lib/mathinput.js';
import { genFromTemplate } from '../src/lib/templates.mjs';
import { checkWidget, solutionValue, validateWidget, isWidgetType, parseSet, setToIneq, checkPart } from '../src/lib/widgets.mjs';

const root = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const pub = path.join(root, 'public/content');
const graph = JSON.parse(fs.readFileSync(path.join(pub, 'graph.json'), 'utf8'));
const issues = [];
const stat = { items: 0, fill: 0, typed: 0, gen: 0, genFail: 0, tex: 0 };
const add = (kind, where, msg, extra = {}) => issues.push({ kind, where, msg, ...extra });

// ---------- 公式 ----------
const texCache = new Map();
function texErr(tex) {
  if (texCache.has(tex)) return texCache.get(tex);
  let e = null;
  try { katex.renderToString(tex, { throwOnError: true, strict: 'ignore' }); } catch (x) { e = String(x.message || x).slice(0, 120); }
  texCache.set(tex, e); return e;
}
function checkText(s, where, field) {
  if (s == null) return;
  const t = String(s);
  stat.tex++;
  const segs = [];
  t.replace(/\$\$([\s\S]+?)\$\$/g, (_, m) => { segs.push(m); return ''; }).replace(/\$([^$\n]+?)\$/g, (_, m) => { segs.push(m); return ''; });
  for (const m of segs) { const e = texErr(m); if (e) add('tex', where, `${field}: ${e}`, { tex: m.slice(0, 120) }); }
  const plain = t.replace(/\$\$[\s\S]+?\$\$/g, '').replace(/\$[^$\n]+?\$/g, '');
  if (/(\$)/.test(plain)) add('tex', where, `${field}: 落单的 $`);
  if (/\b(undefined|NaN|null|\[object)\b/.test(plain) || /(undefined|NaN|Infinity)/.test(segs.join(' '))) add('junk', where, `${field}: 含 undefined/NaN`, { text: t.slice(0, 120) });
  if (/\\(frac|sqrt|times|cdot|le|ge|pi|alpha|theta)\b/.test(plain)) add('tex', where, `${field}: 公式没包在 $ 里`, { text: plain.slice(0, 120) });
}

import { splitTop, tokensOK, typedCandidates } from './typecheck.mjs';
// 一道填空（或填空小问）：返回 null 表示没问题
function auditFill(item, keys, slots, judge, where) {
  stat.fill++;
  const cands = typedCandidates(item);
  let firstMiss = null, typedButWrong = null;
  for (const c of cands) {
    // 多空：每空单独敲；一个空装多个值：要用逗号
    const strs = slots > 1 ? c : [c.join(',')];
    const ks = slots === 1 && c.length > 1 && !keys.includes(',') ? [...keys, ','] : keys;
    const miss = strs.flatMap(s => tokensOK(s.replace(/×/g, '*'), ks));
    if (miss.length) { firstMiss = firstMiss || { miss: [...new Set(miss)], typed: strs.join(' | ') }; continue; }
    const input = strs.map(s => s.replace(/×/g, '*')).join(',');
    if (judge(input)) { stat.typed++; return; }
    typedButWrong = typedButWrong || input;
  }
  if (typedButWrong) add('reject', where, `敲出标准答案 ${typedButWrong} 被判错`, { answer: item.answer, kind: item.answerKind, keys: keys.join(' ') });
  else add('nokey', where, `键盘敲不出答案：缺 ${firstMiss.miss.join(' ')}`, { answer: item.answer, typed: firstMiss.typed, keys: keys.join(' ') });
}
function auditLoose(item, judge, where) {
  // 明显错的答案不能判对（accept 写宽了、答案写错成恒成立的式子等）
  const ak = item.answerKind || 'number';
  if (ak === 'interval') return;
  let truth = null;
  try { truth = new Set(['0', '1', '2', '-1', '999'].filter(v => checkAnswer({ ...item, accept: undefined, answerKind: ak === 'expr' ? 'expr' : 'number' }, v))); } catch {}
  for (const v of ['0', '1', '2', '-1', '999']) {
    if (truth?.has(v)) continue;
    const inp = (ak === 'tuple' || ak === 'set') ? splitTop(String(Array.isArray(item.answer) ? item.answer.join(',') : item.answer)).map(() => v).join(',') : v;
    let ok = false; try { ok = judge(inp); } catch {}
    if (ok && !item.accept && String(item.answer).replace(/\.$/, '') !== inp) { add('loose', where, `错答 ${inp} 被判对`, { answer: item.answer, accept: item.accept }); return; }
  }
}

function auditQuestion(q, where, keys, { real = false } = {}) {
  stat.items++;
  checkText(q.stem, where, 'stem');
  (q.choices || []).forEach((c, i) => checkText(c, where, `choice${i}`));
  checkText(q.explain, where, 'explain');
  const t = q.type || 'fill';
  if (!String(q.explain || '').trim() && t !== 'steps') add('noexp', where, '没有解析');
  if (t === 'choice') {
    if (!Array.isArray(q.choices) || q.choices.length < 2) add('choice', where, '选项不足');
    else {
      if (!(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.choices.length)) add('choice', where, `答案下标 ${q.answer} 不在选项里`);
      const norm = q.choices.map(c => String(c).replace(/\s+/g, ''));
      if (new Set(norm).size !== norm.length) add('choice', where, '有重复选项', { choices: q.choices });
      // 解析里写“故选 X”，和答案不一致
      const m = String(q.explain || '').match(/(?:故|所以|因此|应)选\s*[：:]?\s*([A-H])\b/g);
      if (m) { const last = m[m.length - 1].slice(-1); const want = String.fromCharCode(65 + q.answer); if (last !== want) add('expmis', where, `解析说选 ${last}，答案是 ${want}`); }
    }
    return;
  }
  if (t === 'multi') {
    if (!Array.isArray(q.answer) || !q.answer.length || q.answer.some(i => !(i >= 0 && i < (q.choices || []).length))) add('choice', where, `多选答案不对：${JSON.stringify(q.answer)}`);
    const m = String(q.explain || '').match(/(?:故|所以|因此)选\s*[：:]?\s*([A-H]{1,6})\b/g);
    if (m && Array.isArray(q.answer)) { const last = m[m.length - 1].replace(/.*选\s*[：:]?\s*/, ''); const want = displayAnswer(q); if (last !== want) add('expmis', where, `解析说选 ${last}，答案是 ${want}`); }
    return;
  }
  if (t === 'steps') {
    const set = new Set(keys || []);
    for (const p of q.parts || []) if (!p.type || p.type === 'fill') itemKeys(p, set);
    const pk = sortKeys(completeGroups(set));
    (q.parts || []).forEach((p, i) => {
      const w = `${where}#${i + 1}`;
      checkText(p.stem, w, 'part.stem'); checkText(p.sol, w, 'part.sol');
      (p.choices || []).forEach((c, j) => checkText(c, w, `part.choice${j}`));
      const pt = p.type || 'fill';
      if (pt === 'fill') {
        const multi = p.answerKind === 'tuple' || p.answerKind === 'set';
        const ks = multi && !pk.includes(',') ? [...pk, ','] : pk;
        auditFill(p, ks, 1, v => checkPart(p, v), w);
        auditLoose(p, v => checkPart(p, v), w);
      } else if (pt === 'choice') {
        if (!(Number.isInteger(p.answer) && p.answer >= 0 && p.answer < (p.choices || []).length)) add('choice', w, '小问选择答案下标不对');
      } else if (isWidgetType(pt)) {
        const e = validateWidget(p); if (e.length) add('widget', w, e.join('；'));
        else if (!checkWidget(p, solutionValue(p))) add('widget', w, '控件标准答案自检判错');
      }
    });
    return;
  }
  if (isWidgetType(t)) {
    const e = validateWidget(q); if (e.length) add('widget', where, e.join('；'));
    else if (!checkWidget(q, solutionValue(q))) add('widget', where, '控件标准答案自检判错');
    return;
  }
  // fill
  if (q.answer == null || String(q.answer).trim() === '') { add('fill', where, '没有答案'); return; }
  const blanks = countBlanks(q.stem);
  const n = slotCount(q, blanks);
  const ks = q.answerKind === 'set' && n === 1 && !keys.includes(',') ? [...keys, ','] : keys;
  auditFill(q, ks, n, v => checkAnswer(q, v), where);
  auditLoose(q, v => checkAnswer(q, v), where);
}
const HINT = /[（(][^（）()]*(逗号|隔开)[^（）()]*[）)]/g;
const MATH_SPLIT = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/;
function countBlanks(stem) { let b = 0; String(stem || '').replace(HINT, '').split(MATH_SPLIT).forEach((s, i) => { if (i % 2 === 0) b += (s.match(/_{2,}/g) || []).length; }); return b; }

// ---------- 1. 知识点题库 + 模板 ----------
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (const u of graph.units) {
  if (u.id === 'calc') continue;
  const ud = JSON.parse(fs.readFileSync(path.join(pub, 'u', u.id + '.json'), 'utf8'));
  for (const p of ud.points) {
    const keys = pointKeys(p);
    checkText(p.lesson, p.id, 'lesson');
    for (const w of p.ways || []) { checkText(w.body, p.id, 'way'); checkText(w.text, p.id, 'way'); if (w.check) auditQuestion({ ...w.check, explain: w.check.explain || 'x' }, `${p.id}:way-${w.kind || ''}`, keys); }
    for (const q of p.questions) auditQuestion(q, `${p.id}:${q.id}`, keys);
    for (const t of p.templates || []) {
      for (let i = 0; i < 25; i++) {
        stat.gen++;
        let g = null;
        try { g = genFromTemplate(t, rnd); } catch (e) { g = null; }
        if (!g) { stat.genFail++; if (i === 0) add('gen', `${p.id}:${t.id}`, '模板生成失败'); break; }
        auditQuestion({ ...g, type: g.type || 'fill', explain: g.explain || 'x' }, `${p.id}:${t.id}~${i}`, keys);
      }
    }
  }
}
// ---------- 2. 计算练习（u/calc.json，和知识点一样按点出键盘）----------
const calcF = path.join(pub, 'u', 'calc.json');
if (fs.existsSync(calcF)) {
  const calc = JSON.parse(fs.readFileSync(calcF, 'utf8'));
  for (const p of calc.points || []) {
    const keys = pointKeys(p);
    for (const q of p.questions || []) auditQuestion(q, `calc:${p.id}:${q.id}`, keys);
    for (const t of p.templates || []) for (let i = 0; i < 25; i++) {
      stat.gen++; let g = null; try { g = genFromTemplate(t, rnd); } catch {}
      if (!g) { stat.genFail++; if (i === 0) add('gen', `calc:${p.id}:${t.id}`, '模板生成失败'); break; }
      auditQuestion({ ...g, type: g.type || 'fill', explain: g.explain || 'x' }, `calc:${p.id}:${t.id}~${i}`, keys);
    }
  }
}
// ---------- 3. 高考真题库 ----------
const zp = path.join(pub, 'zhenti/p');
let selfShort = 0;
if (fs.existsSync(zp)) {
  for (const f of fs.readdirSync(zp)) {
    const P = JSON.parse(fs.readFileSync(path.join(zp, f), 'utf8'));
    for (const q of P.qs) {
      const keys = sortKeys(completeGroups(q.type === 'fill' ? itemKeys(q, new Set(baseKeys('g12a'))) : new Set(baseKeys('g12a'))));
      auditQuestion(q, `zt:${P.id}:${q.q}`, keys, { real: true });
      if (q.type === 'steps' && (q.parts || []).length === 1 && q.parts[0].type === 'self' && /填空/.test(q.sec || '')) selfShort++;
    }
  }
}

// ---------- 汇总 ----------
const byKind = {};
for (const i of issues) (byKind[i.kind] = byKind[i.kind] || []).push(i);
console.log(`题目 ${stat.items}（其中模板生成 ${stat.gen - stat.genFail}），填空空 ${stat.fill}，能敲对 ${stat.typed}，文本 ${stat.tex}；真题填空靠自评 ${selfShort}`);
for (const [k, list] of Object.entries(byKind).sort()) {
  // 模板同一个 id 只数一次
  const uniq = new Map(); for (const i of list) { const key = i.where.replace(/~\d+$/, ''); if (!uniq.has(key)) uniq.set(key, i); }
  console.log(`${k}: ${uniq.size}`);
  for (const i of [...uniq.values()].slice(0, Number(process.env.SHOW || 6))) console.log('   ', i.where, '|', i.msg, i.answer !== undefined ? `| 答案 ${JSON.stringify(i.answer)}` : '', i.keys ? `| 键 ${i.keys}` : '', i.tex ? `| ${i.tex}` : '', i.text ? `| ${i.text}` : '');
}
const outI = process.argv.indexOf('--json');
if (outI > 0) fs.writeFileSync(process.argv[outI + 1], JSON.stringify(issues, null, 1));
if (issues.length) process.exitCode = 1;
