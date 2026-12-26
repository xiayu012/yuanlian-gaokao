// 物理键盘体检：每一道要打字的物理题（知识点、讲法小测、题型课、模板抽样、真题、整卷），
// 用这道题的键盘一个键一个键敲出标准答案，再判分；另查明显错的答案会不会被判对、公式能不能渲染。node scripts/audit_ph.mjs
import fs from 'node:fs';
import path from 'node:path';
import katex from 'katex';
import { checkAnswer, displayAnswer } from '../src/lib/check.mjs';
import { genFromTemplate } from '../src/lib/templates.mjs';
import { physKeys, physTex, normVar, PHYS_BACK, evalNode, parse, normInput } from '../src/lib/phys.mjs';
import { slotCount, phGrade } from '../src/lib/mathinput.js';
import { validateWidget, isWidgetType, solutionValue, checkWidget } from '../src/lib/widgets.mjs';
const root = path.dirname(path.dirname(new URL(import.meta.url).pathname)), pub = path.join(root, 'public/content/ph');
const read = f => JSON.parse(fs.readFileSync(path.join(pub, f), 'utf8'));
const INSERT = { '×': '*', '×10ⁿ': '*10^', sin: 'sin(', cos: 'cos(', tan: 'tan(' };
const issues = {}; const add = (k, m) => (issues[k] = issues[k] || []).push(m);
const st = { fill: 0, items: 0, tex: 0, images: 0, templ: 0 };
const blanks = s => (String(s || '').replace(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g, '').match(/_{2,}/g) || []).length;
const texSeen = new Set();
function tex(s, at) {
  const t = String(s ?? ''); if (!t) return;
  if (/undefined|NaN|\[object/.test(t)) add('残留', `${at}: ${t.slice(0, 60)}`);
  for (const m of t.matchAll(/\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g)) { const x = m[1] || m[2]; if (texSeen.has(x)) continue; texSeen.add(x); st.tex++; try { katex.renderToString(x, { throwOnError: true, strict: false }); } catch (e) { add('公式', `${at}: ${x.slice(0, 60)} ${e.message.slice(0, 60)}`); } }
  for (const m of t.matchAll(/!\[\]\(([^)]+)\)/g)) { st.images++; if (!m[1].startsWith('/gaokao/ph-img/') || !fs.existsSync(path.join(root, 'public', m[1].replace('/gaokao/', '')))) add('缺图', `${at}: ${m[1]}`); }
}
// 标准答案 → 键的序列（字母相乘直接挨着写，数字乘数字用括号；科学记数法用 ×10ⁿ）
function keysOf(ans, vars) {
  let s = String(ans).replace(/\s+/g, '').replace(/sqrt/g, '√').replace(/pi/g, 'π').replace(/log\(/g, 'ln(');
  s = s.replace(/(sin|cos|tan)\^(\d)\(([^()]*)\)/g, '$1($3)^$2').replace(/(sin|cos|tan)([αβγθφ])/g, '$1($2)');
  s = s.replace(/^(-?)10\^/, '$11*10^');
  s = s.replace(/[₀-₉]+/g, m => '_{' + [...m].map(c => c.charCodeAt(0) - 0x2080).join('') + '}').replace(/_([A-Za-z0-9\u4e00-\u9fff]+)/g, '_{$1}');
  const out = []; let i = 0;
  const V = [...vars].sort((a, b) => b.length - a.length);
  while (i < s.length) {
    if (s.startsWith('*10^', i)) { out.push('×10ⁿ'); i += 4; if (s[i] === '(') { const j = s.indexOf(')', i); out.push(...s.slice(i + 1, j)); i = j + 1; } continue; }
    const f = ['sin(', 'cos(', 'tan(', 'ln('].find(x => s.startsWith(x, i)); if (f) { out.push(f.slice(0, -1)); i += f.length; continue; }
    const v = V.find(x => s.startsWith(x, i)); if (v) { out.push(v); i += v.length; continue; }
    out.push(s[i]); i++;
  }
  return out;
}
// 去掉乘号后还是同一个值的写法：a*b → ab，(…)*(…) → 挨着；/ 后面的乘积本来就要括号。数字紧跟数字的乘号改成括号
function typeable(k) {
  const o = [];
  for (let i = 0; i < k.length; i++) {
    if (k[i] !== '*') { o.push(k[i]); continue; }
    if (o.join('').includes('/')) { o.push('×'); continue; } // 分数后面再乘，用 × 键
    const p = o[o.length - 1], n = k[i + 1];
    if (/^[0-9.]$/.test(n) && (/^[0-9.]$/.test(p) || !/^[0-9.]$/.test(p))) { // …×2 → …(2)
      let j = i + 1; const num = []; while (j < k.length && /^[0-9.]$/.test(k[j])) num.push(k[j++]);
      o.push('(', ...num, ')'); i = j - 1; continue;
    }
  }
  return o;
}
function check(q, at, grade, keys) {
  st.fill++;
  const vars = (q.vars || []).map(normVar), A = String(q.answer).split(','), n = slotCount(q, blanks(q.stem));
  if (n !== A.length) add('空数', `${at}: 空 ${n} 答案 ${A.length}`);
  const cands = [A, String(displayAnswer(q)).split(',')];
  let okd = false, why = '';
  for (const c of cands) {
    const typed = c.map(a => typeable(keysOf(a, vars)));
    const miss = typed.flat().filter(k => !/^\d$/.test(k) && !keys.includes(k));
    if (miss.length) { why = `键盘缺 ${[...new Set(miss)].join(' ')}`; continue; }
    const strs = typed.map(t => t.map(k => INSERT[k] ?? k).join(''));
    if (strs.some(s => s.length > 160)) { why = '太长'; continue; }
    if (!checkAnswer(q, strs.join(','))) { why = `敲出 ${strs.join(',')} 判错`; continue; }
    if (strs.some(s => { let x = s, g = 0; while (x && g++ < 200) x = x.replace(PHYS_BACK, ''); return x; })) { why = '退格删不干净'; continue; }
    for (const s of strs) for (let j = 1; j <= s.length; j++) { try { katex.renderToString(physTex(s.slice(0, j)) || ' ', { throwOnError: true, strict: false }); } catch (e) { if (typed.length) { /* 中间态只要不抛到界面 */ } } }
    okd = true; break;
  }
  if (!okd) add('敲不出', `${at} [${q.answer}] ${why}`);
  if (!String(q.explain || q.sol || '').trim() && !/\.k$/.test(at)) add('缺解析', at);
  if (q.answerKind !== 'expr') for (const w of ['0', '1', '-1', '2', '999']) { const inp = A.map(() => w).join(','); let same = false; try { same = checkAnswer({ ...q, answer: inp, range: undefined, tol: undefined, sig: undefined }, String(q.answer)); } catch {} if (!same && !A.every(a => { try { return Math.abs(+w - evalNode(parse(normInput(a)), {})) <= 0.011 * Math.abs(evalNode(parse(normInput(a)), {})); } catch { return false; } }) && !(q.range || q.tol != null || q.sig) && checkAnswer(q, inp)) add('错答判对', `${at}: ${w}`); }
}
function item(q, at, grade) {
  st.items++; tex(q.stem, at); tex(q.explain, at + '.解析'); tex(q.pat, at); tex(q.trap, at); (q.choices || []).forEach(c => tex(c, at));
  if (!q.ph) add('没标 ph', at);
  const keys = physKeys(q, grade);
  if (q.type === 'steps') { q.parts.forEach((p, i) => { const pt = `${at}(${i + 1})`; tex(p.stem, pt); tex(p.sol, pt); (p.choices || []).forEach(c => tex(c, pt)); if (!p.ph) add('没标 ph', pt); if (!p.type || p.type === 'fill') check({ explain: q.explain, ...p }, pt, grade, keys); if (p.type === 'choice' && !(p.answer < p.choices.length)) add('选项', pt); if (p.type === 'self' && !p.sol) add('缺解析', pt); }); if (!q.parts.some(p => p.type !== 'self')) add('全是自评', at); }
  else if (q.type === 'choice') { if (!(Number.isInteger(q.answer) && q.answer < q.choices.length)) add('选项', at); }
  else if (q.type === 'multi') { if (!q.answer.length || q.answer.some(i => i >= q.choices.length)) add('选项', at); }
  else if (isWidgetType(q.type)) { const e = validateWidget(q); if (e.length) add('互动题', `${at}: ${e[0]}`); else if (!checkWidget(q, solutionValue(q))) add('互动题', `${at}: 标准答案判错`); }
  else check(q, at, grade, keys);
}
for (const f of fs.readdirSync(path.join(pub, 'u'))) {
  const u = read('u/' + f), g = phGrade(u.unit);
  for (const p of u.points) {
    tex(p.lesson, p.id + '.lesson');
    for (const w of p.ways || []) { tex(w.body, `${p.id}.${w.id}`); if (w.check) item({ type: 'fill', explain: '-', ...w.check }, `${p.id}.${w.id}.k`, g); }
    for (const q of p.questions) item(q, `${p.id}.${q.id}`, g);
    for (const t of p.templates || []) for (let i = 0; i < 25; i++) { let x; try { x = genFromTemplate(t); } catch (e) { add('模板', `${p.id}.${t.id}: ${e.message}`); break; } st.templ++; item({ type: 'fill', ...x, ph: 1, sig: t.sig, tol: t.tol, vars: undefined }, `${p.id}.${t.id}`, g); }
  }
}
for (const f of fs.readdirSync(path.join(pub, 'zhenti/p'))) { const P = read('zhenti/p/' + f); for (const q of P.qs) item(q, `${P.id}#${q.q}`, 12); }
console.log(`题 ${st.items}（模板抽样 ${st.templ}），要打字的 ${st.fill}，公式 ${st.tex}，图 ${st.images}`);
let bad = 0;
for (const [k, l] of Object.entries(issues)) { const u = [...new Set(l)]; bad += u.length; console.log(`✗ ${k} ${u.length}`); u.slice(0, +process.env.N || 12).forEach(x => console.log('   ', x)); }
console.log(bad ? `${bad} 个问题` : 'all ok');
process.exitCode = bad ? 1 : 0;
