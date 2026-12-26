// Template question generator: answers computed by code (mathjs, exact fractions).
import { create, all } from 'mathjs';
const math = create(all, { number: 'Fraction' });
const limited = math.evaluate;

function fmt(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object' && v.isFraction) {
    const sign = v.s < 0 ? '-' : '';
    return Number(v.d) === 1 ? sign + String(v.n) : sign + String(v.n) + '/' + String(v.d);
  }
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  return String(v);
}
export function valueToString(v) {
  if (Array.isArray(v)) return v.map(valueToString).join(',');
  if (v && v.isMatrix) return v.toArray().map(valueToString).join(',');
  return fmt(v);
}
function pick(spec, rnd) {
  if (Array.isArray(spec)) {
    const [lo, hi] = spec; return lo + Math.floor(rnd() * (hi - lo + 1));
  }
  if (spec && Array.isArray(spec.choose)) return spec.choose[Math.floor(rnd() * spec.choose.length)];
  throw new Error('bad var spec ' + JSON.stringify(spec));
}
function display(v) {
  const s = valueToString(v);
  return s;
}
// 公式里的写法：分数写成 \frac{n}{d}，负分数 -\frac{n}{d}
export function texOf(v) {
  if (Array.isArray(v)) return v.map(texOf).join(',');
  if (v && typeof v === 'object' && v.isFraction) {
    const sign = v.s < 0 ? '-' : '';
    return Number(v.d) === 1 ? sign + String(v.n) : `${sign}\\frac{${v.n}}{${v.d}}`;
  }
  return valueToString(v);
}
// 小数写法（物理题用）：3/20 → 0.15，除不尽的留 3 位有效数字
export function decimalOf(v) { const x = Number(v && v.isFraction ? v.valueOf() : v); const s = Number(x.toPrecision(12)); return String(String(s).length > 8 ? Number(x.toPrecision(3)) : s); }
const same = (a, b) => valueToString(a) === valueToString(b);
function shuffle(arr, rnd) { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
// 选项：以 = 开头的是式子（算出值，显示成公式）；其他原样（可含 {变量}）。第一个是正确答案。
function choiceText(c, scope, fill, wrap) {
  if (typeof c === 'string' && c.startsWith('=')) { const v = limited(c.slice(1), scope); return { v, text: wrap ? `$${texOf(v)}$` : valueToString(v) }; }
  const text = fill(String(c));
  return { v: text, text };
}
export function genFromTemplate(t, rnd = Math.random, tries = 400) {
  for (let k = 0; k < tries; k++) {
    const scope = {};
    for (const [name, spec] of Object.entries(t.vars || {})) {
      const v = pick(spec, rnd);
      scope[name] = typeof v === 'number' ? math.fraction(v) : v;
    }
    try {
      for (const [name, expr] of Object.entries(t.let || {})) scope[name] = limited(String(expr), scope);
      if (t.where) { const ok = limited(String(t.where), scope); if (!ok || (ok.valueOf && !ok.valueOf())) continue; }
      // {名字} 原样；{名字:tex} 写成分数线；{名字:abs} 绝对值（自己写正负号时用）
      // {名字:c} 当系数写（1 不写、-1 只写负号）；{名字:+} 当加上的一项写（+3、-3，0 整项不写）；{名字:cn} 写成汉字（1~10）
      const fill = str0 => str0.replace(/\{([a-zA-Z_][a-zA-Z0-9_]*)(?::(tex|abs|c|\+|cn|d))?\}/g, (m, nm, f, off, str) => {
        if (!(nm in scope)) { if (f) throw new Error('unknown placeholder ' + nm); return m; } // LaTeX 里的 {x}、{2} 不是占位符
        let v = scope[nm];
        if (f === 'abs') v = math.abs(v);
        if (f === 'c') { const t0 = texOf(v); return t0 === '1' ? '' : t0 === '-1' ? '-' : t0; }
        if (f === '+') { const t0 = texOf(v); return t0 === '0' ? '' : t0.startsWith('-') ? t0 : '+' + t0; }
        if (f === 'd') return decimalOf(v);
        if (f === 'cn') { const k = Number(valueToString(v)); return '零一二三四五六七八九十'[k] ?? String(k); }
        const s = f === 'tex' ? texOf(v) : display(v);
        if (s.startsWith('-') && /[+\-×÷*·]$/.test(str.slice(0, off).trimEnd())) return `(${s})`;
        return s;
      });
      const stem = fill(t.stem);
      const base = { stem, difficulty: t.difficulty || 1, templateId: t.id };
      if (t.explain) base.explain = fill(t.explain);
      if (t.type === 'choice') {
        const cs = t.choices.map(c => choiceText(c, scope, fill, t.mathChoices !== false));
        if (cs.some((c, i) => cs.some((d, j) => j < i && (same(c.v, d.v) || c.text === d.text)))) continue; // 选项撞车，重抽
        const order = shuffle(cs.map((_, i) => i), rnd);
        return { ...base, type: 'choice', choices: order.map(i => cs[i].text), answer: order.indexOf(0) };
      }
      if (t.type === 'judge') {
        const v = limited(String(t.truth), scope);
        return { ...base, type: 'judge', answer: !!(v && (v.valueOf ? v.valueOf() : v)) };
      }
      const answer = Array.isArray(t.answer) ? t.answer.map(e => limited(String(e), scope)) : limited(String(t.answer), scope);
      return { ...base, type: 'fill', answer: valueToString(answer), answerKind: t.answerKind || 'number' };
    } catch (e) {
      if (k === tries - 1) throw e;
    }
  }
  return null;
}
