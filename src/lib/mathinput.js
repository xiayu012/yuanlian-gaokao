// 答题输入：按知识点算出键盘上需要的额外按键、空格数量，以及把输入渲染成好看的数学式。
import katex from 'katex';
import { genFromTemplate } from './templates.mjs';
import { displayAnswer } from './check.mjs';

const ORDER = ['-', '.', '/', '√', 'π', 'e', 'ln', 'sin', 'cos', 'tan', '^', '(', ')', '[', ']', ',', '∞', '∪', '+', '×'];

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

const keyCache = new Map();
// 同一个知识点所有填空题（含模板随机生成的样本）答案用到的字符的并集——不会泄露某一道题的答案
export function pointKeys(p) {
  if (!p) return [];
  if (keyCache.has(p.id)) return keyCache.get(p.id);
  const s = new Set();
  for (const q of p.questions || []) if (q.type === 'fill') answerKeys(Array.isArray(q.answer) ? q.answer.join(',') : q.answer, s);
  for (const t of p.templates || []) {
    for (let i = 0; i < 12; i++) { try { const g = genFromTemplate(t); if (g) answerKeys(g.answer, s); } catch { break; } }
  }
  const arr = [...s].sort((a, b) => {
    const ia = ORDER.indexOf(a), ib = ORDER.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
  });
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
  s = s.replace(/π/g, '\\pi ').replace(/\*/g, '\\cdot ').replace(/,/g, ',\\ ').replace(/(?<![a-z\\])(ln|sin|cos|tan)\(/g, '\\$1(');
  return s;
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function valueHtml(v) {
  try { return katex.renderToString(toTex(v), { throwOnError: false, strict: false, output: 'html' }); }
  catch { return esc(v); }
}
// 标准答案（显示用）
export function answerTex(item) { return toTex(displayAnswer(item)); }
