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
      const answer = Array.isArray(t.answer) ? t.answer.map(e => limited(String(e), scope)) : limited(String(t.answer), scope);
      const stem = t.stem.replace(/\{([a-zA-Z_][a-zA-Z0-9_]*)\}/g, (m, nm, off, str) => {
        if (!(nm in scope)) throw new Error('unknown placeholder ' + nm);
        const s = display(scope[nm]);
        if (s.startsWith('-') && /[+\-×÷*·]$/.test(str.slice(0, off).trimEnd())) return `(${s})`;
        return s;
      });
      return { stem, answer: valueToString(answer), answerKind: t.answerKind || 'number', difficulty: t.difficulty || 1, templateId: t.id };
    } catch (e) {
      if (k === tries - 1) throw e;
    }
  }
  return null;
}
