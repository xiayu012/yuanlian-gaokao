// 判题：学生输入和标准答案按数值/代数等价比对（3/6 = 1/2 = 0.5，2√2 = √8，x+1 = 1+x）。
import { create, all } from 'mathjs';
const math = create(all, {});

export function normalize(s) {
  let t = String(s ?? '').trim()
    .replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
    .replace(/[，、；;]/g, ',').replace(/（/g, '(').replace(/）/g, ')')
    .replace(/[×·]/g, '*').replace(/÷/g, '/').replace(/[−–—]/g, '-').replace(/＋/g, '+').replace(/／/g, '/')
    .replace(/π/g, 'pi').replace(/²/g, '^2').replace(/³/g, '^3').replace(/\s+/g, '')
    .replace(/^[a-zA-Z]\s*=/, ''); // "x=5" → "5"
  t = t.replace(/√\(/g, 'sqrt(').replace(/√([0-9.]+|[a-z])/g, 'sqrt($1)');
  t = t.replace(/(\d)(pi|sqrt|[a-z(])/g, '$1*$2').replace(/\)(\d|[a-z(])/g, ')*$1');
  return t;
}
function num(s) {
  const v = math.evaluate(normalize(s));
  if (typeof v === 'number') return v;
  if (v && typeof v.valueOf() === 'number') return v.valueOf();
  if (v && v.re !== undefined && Math.abs(v.im) < 1e-12) return v.re;
  throw new Error('not a number');
}
const close = (a, b) => Math.abs(a - b) <= 1e-7 * Math.max(1, Math.abs(b));
function parts(s) { return normalize(s).split(',').filter(x => x !== ''); }

export function checkAnswer(item, input) {
  try {
    if (item.type === 'choice') return Number(input) === item.answer;
    const kind = item.answerKind || 'number';
    if (kind === 'number') return close(num(input), num(item.answer));
    if (kind === 'tuple' || kind === 'set') {
      const a = parts(input).map(num), b = parts(item.answer).map(num);
      if (a.length !== b.length) return false;
      if (kind === 'tuple') return a.every((v, i) => close(v, b[i]));
      const used = new Set();
      return a.every(v => { const j = b.findIndex((w, k) => !used.has(k) && close(v, w)); if (j < 0) return false; used.add(j); return true; });
    }
    if (kind === 'expr') {
      const ea = math.compile(normalize(input)), eb = math.compile(normalize(item.answer));
      const vars = ['x', 'y', 'z', 'a', 'b', 'n', 't', 'm', 'k'];
      for (let i = 0; i < 6; i++) {
        const scope = {}; vars.forEach((v, j) => scope[v] = 0.37 + i * 0.71 + j * 0.13);
        const va = ea.evaluate(scope), vb = eb.evaluate(scope);
        if (!close(Number(va), Number(vb))) return false;
      }
      return true;
    }
  } catch { return false; }
  return false;
}

// 显示标准答案：题干带小数时，把 123/10 这类显示成 12.3
export function displayAnswer(item) {
  if (item.type === 'choice') return String.fromCharCode(65 + item.answer);
  const s = String(item.answer);
  if (/\d\.\d/.test(item.stem || '')) {
    return s.split(',').map(x => {
      const m = x.match(/^(-?\d+)\/(\d+)$/);
      if (!m) return x;
      let d = +m[2]; while (d % 2 === 0) d /= 2; while (d % 5 === 0) d /= 5;
      return d === 1 ? String(+(+m[1] / +m[2]).toFixed(10)) : x;
    }).join(',');
  }
  return s.replace(/sqrt\(([^)]+)\)/g, '√$1').replace(/\*/g, '');
}
