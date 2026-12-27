// 判题：学生输入和标准答案按数值/代数等价比对（3/6 = 1/2 = 0.5，2√2 = √8，x+1 = 1+x）。
import { create, all } from 'mathjs';
const math = create(all, {});
import { checkPhys, physAnswer } from './phys.mjs';
import { parseSet, setsEqual, looksLikeIneq, ineqSetEqual, setToIneq } from './widgets.mjs';

export function normalize(s) {
  // 先把上标换掉，再做全角转半角（中文输入法会打出 －４、（ ）、＋ 这类全角符号）
  let t = String(s ?? '').replace(/²/g, '^2').replace(/³/g, '^3').normalize('NFKC').trim()
    .replace(/^约/, '').replace(/(°|度|[\u4e00-\u9fff]+)$/, '') // 去掉末尾单位：-4千米、65°
    .replace(/[，、；;]/g, ',').replace(/（/g, '(').replace(/）/g, ')')
    .replace(/[×·]/g, '*').replace(/÷/g, '/').replace(/[−–—]/g, '-').replace(/＋/g, '+').replace(/／/g, '/')
    .replace(/π/g, 'pi').replace(/²/g, '^2').replace(/³/g, '^3').replace(/\s+/g, '')
    .replace(/^[a-zA-Z]\s*=/, '') // "x=5" → "5"
    .replace(/ln(\d+(?:\.\d+)?|[a-z])(?![a-z(])/g, 'ln($1)') // ln2、lnx → ln(2)、ln(x)
    .replace(/ln\(/g, 'log('); // ln 就是 mathjs 的 log
  t = t.replace(/√\(/g, 'sqrt(').replace(/√([0-9.]+|[a-z])/g, 'sqrt($1)');
  t = t.replace(/(\d)(pi|sqrt|[a-z(])/g, '$1*$2').replace(/\)(\d|[a-z(])/g, ')*$1');
  // π 后面直接跟字母、数字、根号或括号也是乘法：4π√3、10πt、π(r+1)
  t = t.replace(/pi(?=[a-z0-9(])/g, 'pi*');
  // 单个字母后面跟括号或 e^ 是乘法：n(n-1)、x(x+1)、xe^x（sin(、log( 这类函数名是多个字母，不受影响）
  t = t.replace(/(^|[^a-z])([a-z])(?=\()/g, '$1$2*').replace(/(^|[^a-z])([a-df-z])e(?=\^)/g, '$1$2*e')
    .replace(/(^|[^a-z])([a-z])(?=(log|sin|cos|tan|sqrt|pi)\b|(log|sin|cos|tan|sqrt)\()/g, '$1$2*');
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
    if (item.type === 'multi') {
      const a = [...(input || [])].map(Number).sort((x, y) => x - y), b = [...(item.answer || [])].map(Number).sort((x, y) => x - y);
      return a.length === b.length && a.every((v, i) => v === b[i]);
    }
    if (item.ph) return checkPhys(item, input); // 物理题：带容差的数、含物理量字母的式子
    const kind = item.answerKind || 'number';
    // 答案不唯一：用条件代入检验（accept 是 mathjs 布尔式，变量 v；多空时 v1、v2…）
    if (item.accept) {
      const vals = kind === 'number' ? [num(input)] : parts(input).map(num);
      const scope = { v: vals[0] }; vals.forEach((x, i) => (scope['v' + (i + 1)] = x));
      if (item.acceptCount && vals.length !== item.acceptCount) return false;
      return !!math.evaluate(item.accept, scope);
    }
    // 区间 / 解集：[1,3)、(-∞,2]∪(3,+∞)、{1,2}
    if (kind === 'interval') {
      const A = parseSet(String(item.answer));
      if (looksLikeIneq(input)) return ineqSetEqual(input, A); // x≥-2、-1<x<3 这类写法
      return setsEqual(parseSet(String(input).normalize('NFKC').replace(/\s+/g, '')), A);
    }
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
      const vars = [...'xyzabntmkcdfghjlopqrsuvwABCDFGHJKLMNOPQRSTUVWXYZ'];
      const real = v => typeof v === 'number' && isFinite(v);
      let bad = false;
      for (let i = 0; i < 6; i++) {
        const scope = {}; vars.forEach((v, j) => scope[v] = 0.37 + i * 0.71 + j * 0.13);
        const va = ea.evaluate(scope), vb = eb.evaluate(scope);
        if (!real(vb)) { bad = true; break; } // 如 (-1/2)^(n-1) 在非整数处不是实数
        if (!close(Number(va), Number(vb))) return false;
      }
      if (!bad) return true;
      // 改用正整数代入（数列通项）
      bad = false;
      for (let i = 1; i <= 6; i++) {
        const scope = {}; vars.forEach((v, j) => scope[v] = i + (v === 'n' ? 0 : j + 1));
        const va = ea.evaluate(scope), vb = eb.evaluate(scope);
        if (!real(vb)) { bad = true; break; }
        if (!close(Number(va), Number(vb))) return false;
      }
      if (!bad) return true;
      // 式子只在一段范围里有意义（如 √(4-d²)）：在几段小范围里取点，只比有意义的点
      let good = 0;
      for (let i = 0; i < 60; i++) {
        const top = [1, 2, 0.4][i % 3], scope = {}; vars.forEach((v, j) => scope[v] = top * ((0.137 + i * 0.6180339 + j * 0.7548777) % 1));
        const va = ea.evaluate(scope), vb = eb.evaluate(scope);
        if (!real(vb)) continue;
        if (!real(va) || !close(va, vb)) return false;
        good++;
      }
      return good >= 4;
    }
  } catch { return false; }
  return false;
}

// 显示标准答案：题干带小数时，把 123/10 这类显示成 12.3
export function displayAnswer(item) {
  if (item.type === 'choice') return String.fromCharCode(65 + item.answer);
  if (item.type === 'multi') return [...(item.answer || [])].sort((x, y) => x - y).map(i => String.fromCharCode(65 + i)).join('');
  if (item.ph) return physAnswer(item);
  if (item.accept && item.answerExample) return String(item.answerExample);
  if (item.answerKind === 'interval' && item.ineqVar) return setToIneq(parseSet(String(item.answer)), item.ineqVar);
  if (item.answerKind === 'interval') return String(item.answer).replace(/inf/g, '∞');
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
