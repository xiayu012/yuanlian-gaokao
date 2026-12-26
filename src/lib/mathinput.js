// 答题输入：按知识点算出键盘上需要的额外按键、空格数量，以及把输入渲染成好看的数学式。
import katex from 'katex';
import { genFromTemplate } from './templates.mjs';
import { displayAnswer } from './check.mjs';
import { physKeys, physTex, PHYS_BACK } from './phys.mjs';
import { parseSet, setToIneq } from './widgets.mjs';

export const ORDER = ['-', '.', '/', '√', '^', 'π', 'e', 'ln', 'sin', 'cos', 'tan', '+', '×', '(', ')', '[', ']', ',', '∞', '∪', '<', '>', '≤', '≥', '≠', '且', '或'];

// 一个答案字符串里用到的非数字字符（学生要输入它们）
export function answerKeys(ans, out = new Set()) {
  let t = String(ans ?? '').replace(/(?<![a-z])inf(?![a-z])/g, '∞') // 真题区间答案用 inf 写无穷
    .replace(/exp\(/g, 'E^(')
    .replace(/sqrt\(([0-9.]+|[a-z])\)/g, '√$1')
    .replace(/sqrt\(/g, '√(')
    .replace(/pi/g, 'π');
  // 函数名整个作为一个键（ln、sin…），先于去掉乘号处理，免得 a*log(a) 变成 alog( 认不出 log
  t = t.replace(/(?<![a-z])(log|ln|sin|cos|tan|abs)\(/g, (_, f) => { if (f !== 'abs') out.add(f === 'log' ? 'ln' : f); out.add('('); out.add(')'); return '('; });
  // 乘号省不掉的地方要给 × 键：后面跟数字（2×3ⁿ⁻¹），或字母/括号/π 后面跟字母、括号、根号
  if (/\*[0-9.]/.test(t) || /[a-zA-Zπ)]\*[a-zA-Z(√]/.test(t)) out.add('×');
  if (/^[\[(]/.test(t) && t.includes(',')) out.add(','); // 区间 [1,3) 要输逗号
  t = t.replace(/\*/g, '').replace(/E/g, 'e');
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
    for (const c of String(t)) if (/[-./≠=且或]/.test(c)) out.add(c);
    return out;
  }
  return answerKeys(ans, out);
}
export const sortKeys = arr => [...arr].sort((a, b) => {
  const ia = ORDER.indexOf(a), ib = ORDER.indexOf(b);
  return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
});

// 成组的键要么全给要么不给：只给 ] 不给 [ 等于提示了答案，也让学生没法写别的区间
const GROUPS = [['(', ')', '[', ']', ',', '∞'], ['<', '>', '≤', '≥'], ['sin', 'cos', 'tan']];
export function completeGroups(s) {
  const iv = ['[', ']', '∞', '∪'].some(k => s.has(k)) || (s.has('(') && s.has(','));
  if (iv) GROUPS[0].forEach(k => s.add(k));
  for (const g of GROUPS.slice(1)) if (g.some(k => s.has(k))) g.forEach(k => s.add(k));
  if (iv && s.has('∞')) s.add('-');
  // 答案是含字母的式子（如 3x−2）：加减号、括号都给，不让键盘暴露符号，也能写 3(x−1)
  if ([...s].some(k => /^[a-zA-Z]$/.test(k) && k !== 'e')) ['+', '-', '×', '(', ')'].forEach(k => s.add(k));
  if (s.has('(') || s.has(')')) { s.add('('); s.add(')'); }
  return s;
}

// 每个学段一套固定的键：同一学段所有题的键盘长得一样，键盘本身不透露答案里有没有分数、根号、π、负号……
// 学段按人教版课程：小学低年级只用整数；三年级起有小数、分数；六年级下学负数；
// 初一上学乘方和整式；初一下起有实数（根号）、不等式（解集写成 x>2、x<-1 或 x>3）、圆周率；高中再加区间、并集、e、ln。
export const phGrade = pid => { const m = String(pid || '').match(/^ph([89abc])/); return m ? (/\d/.test(m[1]) ? +m[1] : m[1] === 'a' ? 10 : 11) : 0; };
export function baseKeys(pid) {
  const m = String(pid || '').match(/^g(\d+)([ab])?/);
  if (!m) return [];
  const g = +m[1], late = m[2] === 'b';
  if (g <= 2) return [];
  if (g <= 5) return ['.', '/'];
  if (g === 6) return late ? ['-', '.', '/'] : ['.', '/'];
  if (g === 7 && !late) return ['-', '.', '/', '^', '(', ')', '+'];
  if (g <= 9) return ['-', '.', '/', '√', '^', 'π', '(', ')', '+', '<', '>', '≤', '≥', '≠', '且', '或'];
  return ['-', '.', '/', '√', 'π', '^', '(', ')', '+', '×', '[', ']', ',', '∞', '∪', 'e', 'ln'];
}

const keyCache = new Map();
// 键盘 = 学段固定键 + 这个知识点所有填空题（含模板随机生成的样本）用到的其他符号（如题目里的字母）
export function pointKeys(p) {
  if (!p) return [];
  if (keyCache.has(p.id)) return keyCache.get(p.id);
  const s = new Set(baseKeys(p.id));
  const add = q => itemKeys(q, s);
  // 课上“换个讲法”里的小测也用这个键盘
  for (const w of p.ways || []) if (w.check && (!w.check.type || w.check.type === 'fill')) add(w.check);
  for (const q of p.questions || []) {
    if (q.type === 'fill') add(q);
    if (q.type === 'steps') for (const part of q.parts || []) if (!part.type || part.type === 'fill') add(part);
  }
  for (const t of p.templates || []) {
    for (let i = 0; i < 12; i++) { try { const g = genFromTemplate(t); if (g && g.type === 'fill') answerKeys(g.answer, s); } catch { break; } }
  }
  completeGroups(s);
  const arr = sortKeys(s);
  keyCache.set(p.id, arr);
  return arr;
}

// 一道题的键盘：物理题按题目给出的字母，数学题按知识点
export const keysFor = (p, q) => (q?.ph ? physKeys(q, phGrade(p?.id) || 10) : pointKeys(p));

// 几个空：tuple 每个值一个空；set（解集、所有的值）只有题目里本来就画了几个空时才分开，
// 否则只给一个空、用逗号隔开——空格的个数不能先告诉学生有几个解
export function slotCount(item, blanks = null) {
  const k = item.answerKind;
  if (k !== 'tuple' && k !== 'set') return 1;
  const n = Array.isArray(item.answer) ? item.answer.length : Math.max(1, String(item.answer).split(',').filter(x => x !== '').length);
  if (k === 'set' && blanks != null && blanks !== n) return 1;
  return n;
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
export function answerTex(item) { return item?.ph ? physTex(displayAnswer(item)) : toTex(displayAnswer(item)); }
// 学生输入怎么画、退格删多少：物理题的字母带下标（v₀、E_k），×10ⁿ 整个算一格
export function physHtml(v) {
  try { const t = physTex(v); return katex.renderToString(/\\frac/.test(t) ? '\\displaystyle ' + t : t, { throwOnError: false, strict: false, output: 'html' }); }
  catch { return esc(v); }
}
export const itemHtml = (item, v) => (item?.ph ? physHtml(v) : valueHtml(v));
export const itemBack = (item, v) => v.replace(item?.ph ? PHYS_BACK : /(ln\(|sin\(|cos\(|tan\(|.)$/, '');
