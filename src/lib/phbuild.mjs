// 物理内容从源文件变成网页用的样子（构建脚本、校验脚本共用）
// 模板里公式中的 \dfrac{F}{S}、\mathrm{s} 不是占位符：花括号里的字母正好和变量同名时，加个空格避开（占位符在公式里一律写 {名字:d}）
const inMath = (s, f) => String(s).replace(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g, f);
export function fixTemplate(t) {
  const names = new Set([...Object.keys(t.vars || {}), ...Object.keys(t.let || {})]);
  const fix = s => (typeof s === 'string' && !s.startsWith('=') ? inMath(s, m => m.replace(/\{([a-zA-Z_]\w*)\}/g, (a, n) => (names.has(n) ? `{ ${n}}` : a))) : s);
  const o = { ...t, stem: fix(t.stem) };
  if (t.explain) o.explain = fix(t.explain);
  if (t.choices) o.choices = t.choices.map(fix);
  return o;
}
// 每道题、每个小问都标上 ph:1（用物理的判分、键盘和显示），去掉只给校验用的字段
const SIG = { 一: 1, 两: 2, 二: 2, 三: 3, 四: 4, 1: 1, 2: 2, 3: 3, 4: 4 };
const sigIn = s => { const m = String(s || '').match(/(?:保留|取|用)\s*\$?([一两二三四1234])\$?\s*位有效数字/); return m ? SIG[m[1]] : 0; };
export function markPh(q, parent = '') {
  const { verify, ...o } = q;
  o.ph = 1;
  // 题干写了“保留两位有效数字”，判分就按那一位四舍五入
  if ((!o.type || o.type === 'fill') && o.answer != null && (o.answerKind || 'number') !== 'expr' && !o.sig && o.tol == null && !o.range) { const s = sigIn(o.stem) || sigIn(parent); if (s) o.sig = s; }
  if (o.parts) o.parts = o.parts.map(p => markPh(p, o.stem));
  return o;
}
