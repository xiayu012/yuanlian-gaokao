// 答题输入：按知识点算出键盘上需要的额外按键、空格数量，以及把输入渲染成好看的数学式。
import katex from 'katex';
import { genFromTemplate } from './templates.mjs';
import { displayAnswer } from './check.mjs';
import { parseSet, setToIneq } from './widgets.mjs';

export const ORDER = ['-', '<', '>', '≤', '≥', '≠', '且', '或', '.', '/', '√', 'π', 'e', 'ln', 'sin', 'cos', 'tan', '^', '(', ')', '[', ']', ',', '∞', '∪', '+', '×'];

// 一个答案字符串里用到的非数字字符（学生要输入它们）
export function answerKeys(ans, out = new Set()) {
  let t = String(ans ?? '')
    .replace(/sqrt\(([0-9.]+|[a-z])\)/g, '√$1')
    .replace(/sqrt\(/g, '√(')
    .replace(/pi/g, 'π');
  if (/[a-zA-Zπ)]\*[a-zA-Z(√]/.test(t)) out.add('×');
  if (/^[\[(]/.test(t) && t.includes(',')) out.add(','); // 区间 [1,3) 要输逗号
  t = t.replace(/\*/g, '');
  // 函数名整个作为一个键（ln、sin…），自然常数 E 用 e 键
  t = t.replace(/(?<![a-z])(log|ln|sin|cos|tan)\(/g, (_, f) => { out.add(f === 'log' ? 'ln' : f); out.add(')'); return ''; }).replace(/E/g, 'e');
  for (const c of t) if (!/[0-9,\s]/.test(c)) out.add(c);
  return out;
}

// 一道题（或一个小问）需要的键：初中解集题按不等式写法给 x < > ≤ ≥ 等键
export function itemKeys(q, out = new Set()) {
  const ans = Array.isArray(q.answer) ? q.answer.join(',') : q.answer;
  if (q.answerKind === 'interval' && q.ineqVar) {
    let t = ans;
    try { t = setToIneq(parseSet(String(ans)), q.ineqVar); } catch {}
    out.add(q.ineqVar); ['<', '>', '≤', '≥'].forEach(k => out.add(k));
    for (const c of String(t)) if (/[-./≠且或]/.test(c)) out.add(c);
    return out;
  }
  return answerKeys(ans, out);
}
export const sortKeys = arr => [...arr].sort((a, b) => {
  const ia = ORDER.indexOf(a), ib = ORDER.indexOf(b);
  return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
});

// 成组的键要么全给要么不给：只给 ] 不给 [ 等于提示了答案，也让学生没法写别的区间
const GROUPS = [['(', ')', '[', ']', ',', '∞'], ['<', '>', '≤', '≥']];
export function completeGroups(s) {
  const iv = ['[', ']', '∞', '∪'].some(k => s.has(k)) || (s.has('(') && s.has(','));
  if (iv) GROUPS[0].forEach(k => s.add(k));
  if (GROUPS[1].some(k => s.has(k))) GROUPS[1].forEach(k => s.add(k));
  if (iv && s.has('∞')) s.add('-');
  // 答案是含字母的式子（如 3x−2）：加减号、括号都给，不让键盘暴露符号，也能写 3(x−1)
  if ([...s].some(k => /^[a-zA-Z]$/.test(k) && k !== 'e')) ['+', '-', '(', ')'].forEach(k => s.add(k));
  if (s.has('(') || s.has(')')) { s.add('('); s.add(')'); }
  return s;
}

const keyCache = new Map();
// 同一个知识点所有填空题（含模板随机生成的样本）答案用到的字符的并集——不会泄露某一道题的答案
export function pointKeys(p) {
  if (!p) return [];
  if (keyCache.has(p.id)) return keyCache.get(p.id);
  const s = new Set();
  const add = q => itemKeys(q, s);
  for (const q of p.questions || []) {
    if (q.type === 'fill') add(q);
    if (q.type === 'steps') for (const part of q.parts || []) if (!part.type || part.type === 'fill') add(part);
  }
  // 学过负数（初一起）后负号键一直在，不让键盘暴露答案的正负
  if (+((p.id || '').match(/^g(\d+)/) || [])[1] >= 7) s.add('-');
  for (const t of p.templates || []) {
    for (let i = 0; i < 12; i++) { try { const g = genFromTemplate(t); if (g) answerKeys(g.answer, s); } catch { break; } }
  }
  completeGroups(s);
  const arr = sortKeys(s);
  keyCache.set(p.id, arr);
  return arr;
}

// 几个空：tuple/set 每个值一个空，学生不用输入逗号
export function slotCount(item) {
  const k = item.answerKind;
  if (k !== 'tuple' && k !== 'set') return 1;
  if (Array.isArray(item.answer)) return item.answer.length;
  return Math.max(1, String(item.answer).split(',').filter(x => x !== '').length);
}

// 输入串 → LaTeX（分数竖排、根号、乘方）
const ATOM = String.raw`(?:\([^()]*\)|(?:[0-9.a-zA-Zπ]|\\sqrt\{[^{}]*\}|\^\{[^{}]*\})+)`;
const FRAC = new RegExp(`(${ATOM})\\/(${ATOM})?`, 'g');
const unparen = s => (/^\([^()]*\)$/.test(s) ? s.slice(1, -1) : s);
export function toTex(v) {
  let s = String(v ?? '').replace(/pi/g, 'π').replace(/sqrt\(/g, '√(').replace(/[{}\\]/g, '');
  s = s.replace(/(?<![a-z])log\(/g, 'ln(');
  for (let i = 0; i < 4; i++) s = s.replace(/√\(([^()]*)\)/g, '\\sqrt{$1}');
  s = s.replace(/√([0-9.]+|[a-zA-Zπ])/g, '\\sqrt{$1}');
  s = s.replace(/√\(([^()]*)$/, '\\sqrt{$1\\,}').replace(/√$/, '\\sqrt{\\square}').replace(/√/g, '\\sqrt{}');
  s = s.replace(/\^(\([^()]*\)|-?[0-9.]+|[a-zA-Zπ])/g, (_, a) => `^{${unparen(a)}}`).replace(/\^$/, '^{\\square}');
  s = s.replace(FRAC, (_, a, b) => `\\frac{${unparen(a)}}{${b ? unparen(b) : '\\square'}}`);
  s = s.replace(/([\u4e00-\u9fff]+)/g, '\\text{ $1 }');
  s = s.replace(/π/g, '\\pi ').replace(/\*/g, '\\cdot ').replace(/,/g, ',\\ ').replace(/(?<![a-z\\])(ln|sin|cos|tan)\(/g, '\\$1(');
  return s;
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function valueHtml(v) {
  try { const t = toTex(v); return katex.renderToString(/\\frac/.test(t) ? '\\displaystyle ' + t : t, { throwOnError: false, strict: false, output: 'html' }); }
  catch { return esc(v); }
}
// 标准答案（显示用）
export function answerTex(item) { return toTex(displayAnswer(item)); }
