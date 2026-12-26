// 物理答题：数值（带容差、科学记数法）和含物理量字母的式子（m、v₀、θ、μ……）的解析、判分、显示。
// 看到什么就按什么算：紧挨着写的一串（2mk）当成一个整体，优先于除号，和屏幕上画出来的分数线一致。
// 物理量写成 LaTeX 的样子：m、v_{0}、E_{k}、θ、μ。答案、键盘、输入都用同一种写法。
const GREEK = 'αβγδεηθλμνρσφωΔΦΩ';
export const VAR_RE = new RegExp(`[A-Za-z${GREEK}](?:_\\{[^{}]*\\})?'?`);
const GREEK_TEX = { α: '\\alpha', β: '\\beta', γ: '\\gamma', δ: '\\delta', ε: '\\varepsilon', η: '\\eta', θ: '\\theta', λ: '\\lambda', μ: '\\mu', ν: '\\nu', ρ: '\\rho', σ: '\\sigma', φ: '\\varphi', ω: '\\omega', Δ: '\\Delta', Φ: '\\Phi', Ω: '\\Omega' };
const TEX_GREEK = Object.fromEntries([...Object.entries(GREEK_TEX).map(([k, v]) => [v, k]), ['\\epsilon', 'ε'], ['\\phi', 'φ']]);
// 作者写的名字统一成标准写法：v0 / v_0 / v₀ / \theta → v_{0} / θ
export function normVar(v) {
  let s = String(v).trim().replace(/\\[a-zA-Z]+/g, m => TEX_GREEK[m] || m).replace(/\s/g, '');
  s = s.replace(/[₀-₉]+/g, m => '_{' + [...m].map(c => c.charCodeAt(0) - 0x2080).join('') + '}');
  s = s.replace(/_([A-Za-z0-9\u4e00-\u9fff]+)/g, '_{$1}');
  return s.replace(/^([A-Za-zα-ωΔΦΩ])(\d+)$/, '$1_{$2}');
}
const FUNCS = ['sin', 'cos', 'tan', 'ln'];
const ANGLE = /^[αβγθφ]/;

export function normInput(s, vars = []) {
  let t = String(s ?? '').normalize('NFKC').replace(/\\(sin|cos|tan|ln)/g, '$1').replace(/\\[a-zA-Z]+/g, m => TEX_GREEK[m] || (m === '\\pi' ? 'π' : m === '\\sqrt' ? '√' : m === '\\times' || m === '\\cdot' ? '*' : m))
    .replace(/\s+/g, '').replace(/ϕ/g, 'φ').replace(/ϵ/g, 'ε').replace(/µ/g, 'μ').replace(/[×·]/g, '*').replace(/÷/g, '/').replace(/[−–—]/g, '-').replace(/pi/g, 'π').replace(/sqrt/g, '√')
    .replace(/，/g, ',').replace(/（/g, '(').replace(/）/g, ')').replace(/log\(/g, 'ln(').replace(/°|度$/g, '');
  t = t.replace(/_([A-Za-z0-9])(?![^{]*\})/g, '_{$1}');
  // 电脑键盘上打 v0：题里有 v_{0} 而没有单独的 v 时，当成 v_{0}
  for (const v of vars) { const m = v.match(/^([A-Za-zα-ω])_\{(\w+)\}$/); if (m && !vars.includes(m[1])) t = t.replace(new RegExp(m[1] + m[2] + '(?![}\\w])|' + m[1] + m[2] + '(?=[A-Za-z(√])', 'g'), v); }
  return t.replace(new RegExp(`^${VAR_RE.source}=`), ''); // “v=5” → “5”
}
function tokenize(s) {
  const out = []; let i = 0;
  const varRe = new RegExp(VAR_RE.source, 'y');
  while (i < s.length) {
    const f = FUNCS.find(x => s.startsWith(x, i));
    if (f) { out.push({ t: 'f', v: f }); i += f.length; continue; }
    const c = s[i];
    if (/[0-9.]/.test(c)) { const m = s.slice(i).match(/^\d*\.?\d*/)[0]; if (m === '.' || !m) throw new Error('num'); out.push({ t: 'n', v: parseFloat(m), s: m }); i += m.length; continue; }
    if (c === 'π') { out.push({ t: 'n', v: Math.PI, s: 'π' }); i++; continue; }
    if ('+-*/^()√{}'.includes(c)) { out.push({ t: 'o', v: c === '{' ? '(' : c === '}' ? ')' : c }); i++; continue; }
    varRe.lastIndex = i; const m = varRe.exec(s);
    if (m) { out.push({ t: 'v', v: m[0] }); i += m[0].length; continue; }
    throw new Error('bad char ' + c);
  }
  return out;
}
// 语法树：{k:'n'|'v'|'+'|'-'|'*'|'/'|'neg'|'^'|'j'(紧挨着的一串)|'√'|'f'}
export function parse(s, { partial = false } = {}) {
  const T = tokenize(s); let p = 0;
  const peek = v => T[p] && T[p].t === 'o' && T[p].v === v;
  const hole = () => { if (partial) return { k: 'hole' }; throw new Error('incomplete'); };
  function expr() {
    let a;
    if (peek('-')) { p++; a = { k: 'neg', a: term() }; } else { if (peek('+')) p++; a = term(); }
    while (peek('+') || peek('-')) { const o = T[p++].v; a = { k: o, a, b: term() }; }
    return a;
  }
  function term() {
    let a = juxt();
    while (peek('*') || peek('/')) { const o = T[p++].v; let b; if (peek('-')) { p++; b = { k: 'neg', a: juxt() }; } else b = juxt(); a = o === '*' ? { k: '*', a, b } : { k: '/', a, b }; }
    return a;
  }
  const starts = () => T[p] && (T[p].t !== 'o' || T[p].v === '(' || T[p].v === '√');
  function juxt() {
    if (!starts()) return hole();
    const xs = [power()];
    while (starts()) xs.push(power());
    return xs.length === 1 ? xs[0] : { k: 'j', xs };
  }
  function expo() { if (peek('-')) { p++; return { k: 'neg', a: atom() }; } return starts() ? atom() : hole(); }
  function power() { let a = atom(); if (peek('^')) { p++; a = { k: '^', a, b: expo() }; } return a; }
  function atom() {
    const t = T[p];
    if (!t) return hole();
    if (t.t === 'n') { p++; return { k: 'n', v: t.v, s: t.s }; }
    if (t.t === 'v') { p++; return { k: 'v', v: t.v }; }
    if (t.t === 'f') {
      p++; let pw = null;
      if (peek('^')) { p++; pw = expo(); } // sin^2θ
      let a;
      if (peek('(')) a = atom();
      else { // sinθ、sin2θ、sin37：数字后面可以再跟一个字母
        if (!starts()) a = hole();
        else if (T[p].t === 'n' || T[p].v === 'ω') { // sin2θ、sin37°·L、cosωt、sin100πt：角只吃到该停的地方
          const xs = [atom()];
          while (T[p]?.t === 'n' || (T[p]?.t === 'v' && T[p].v === 'ω')) xs.push(atom());
          if (T[p]?.t === 'v' && (ANGLE.test(T[p].v) || (T[p].v === 't' && xs.some(x => x.v === 'ω' || x.s === 'π')))) xs.push(atom());
          a = xs.length > 1 ? { k: 'j', xs } : xs[0];
        } else a = atom();
      }
      return { k: 'f', f: t.v, a, pw };
    }
    if (t.v === '(') { p++; const a = T[p] ? expr() : hole(); if (peek(')')) p++; else if (!partial) throw new Error('paren'); return { k: '()', a }; }
    if (t.v === '√') { p++; return { k: '√', a: starts() ? atom() : hole() }; }
    return hole();
  }
  if (!T.length) throw new Error('empty');
  const r = expr();
  if (p < T.length) throw new Error('trailing');
  return r;
}
const pureNum = n => n.k === 'n' ? n.s !== 'π' : n.k === '()' ? pureNum(n.a) : n.k === 'neg' ? pureNum(n.a) : false;
export function evalNode(n, sc = {}) {
  switch (n.k) {
    case 'n': return n.v;
    case 'v': if (!(n.v in sc)) throw new Error('unknown ' + n.v); return sc[n.v];
    case 'neg': return -evalNode(n.a, sc);
    case '()': return evalNode(n.a, sc);
    case '+': return evalNode(n.a, sc) + evalNode(n.b, sc);
    case '-': return evalNode(n.a, sc) - evalNode(n.b, sc);
    case '*': return evalNode(n.a, sc) * evalNode(n.b, sc);
    case '/': return evalNode(n.a, sc) / evalNode(n.b, sc);
    case 'j': return n.xs.reduce((s, x) => s * evalNode(x, sc), 1);
    case '^': return Math.pow(evalNode(n.a, sc), evalNode(n.b, sc));
    case '√': return Math.sqrt(evalNode(n.a, sc));
    case 'f': {
      let a = evalNode(n.a, sc);
      if (n.f !== 'ln' && pureNum(n.a)) a = a * Math.PI / 180; // sin37 = sin37°
      const v = n.f === 'ln' ? Math.log(a) : Math[n.f](a);
      return n.pw ? Math.pow(v, evalNode(n.pw, sc)) : v;
    }
    default: throw new Error('hole');
  }
}
export function varsOf(n, out = new Set()) { if (n.k === 'v') out.add(n.v); for (const c of [n.a, n.b, n.pw, ...(n.xs || [])]) if (c) varsOf(c, out); return out; }

// ---------- 判分 ----------
const evalNum = s => { const v = evalNode(parse(normInput(s)), {}); if (!isFinite(v)) throw new Error('nan'); return v; };
const lit = s => /^-?\d*\.?\d+$/.test(s) || /^-?\d*\.?\d+\*10\^(\(?-?\d+\)?)$/.test(s);
const sigDigits = s => s.replace(/^-/, '').replace(/\*10.*$/, '').replace('.', '').replace(/^0+/, '').length;
// 允许的误差：题目要求几位有效数字就按那一位四舍五入；答案本身是三位以内的数（1.5、200）要写准；
// 分数、根号、很长的小数（1/3、√2/2）写成两三位小数也算对（1%）
export function numTol(ans, item = {}) {
  const a = evalNum(ans), t = normInput(ans);
  if (item.tol != null) return Math.abs(a) * item.tol;
  if (item.sig) { const e = Math.floor(Math.log10(Math.abs(a) || 1)); return 0.55 * 10 ** (e - item.sig + 1); }
  if (lit(t) && sigDigits(t) <= 3) return Math.abs(a) * 0.002;
  return Math.abs(a) * 0.01;
}
function numOk(ans, input, item) {
  const v = evalNum(input);
  if (item.range) { const e = 1e-9 * Math.max(Math.abs(item.range[0]), Math.abs(item.range[1])); return v >= item.range[0] - e && v <= item.range[1] + e; }
  const a = evalNum(ans);
  return a === 0 ? Math.abs(v) < 1e-9 : Math.abs(v - a) <= numTol(ans, item) + 1e-9 * Math.abs(a);
}
function samples(vars, i) { const sc = {}; vars.forEach((v, j) => { const u = ((i * 0.618034 + j * 0.754878 + 0.37 + i * j * 0.13) % 1); sc[v] = ANGLE.test(v) ? 0.15 + 1.0 * u : 0.6 + 2.1 * u; }); return sc; }
export function sameExpr(a, b, vars) {
  const A = parse(normInput(a, vars)), B = parse(normInput(b, vars));
  const vs = [...new Set([...vars, ...varsOf(B)])];
  for (const v of varsOf(A)) if (!vs.includes(v)) return false;
  let n = 0;
  for (let i = 0; i < 60 && n < 8; i++) {
    const sc = samples(vs, i), y = evalNode(B, sc);
    if (!isFinite(y)) continue;
    const x = evalNode(A, sc); n++;
    if (!isFinite(x) || Math.abs(x - y) > 1e-6 * Math.max(1e-6, Math.abs(y))) return false;
  }
  return n >= 3;
}
const split = s => String(s).replace(/[，、；;]/g, ',').split(',').map(x => x.trim()).filter(Boolean);
export function checkPhys(item, input) {
  try {
    const kind = item.answerKind || 'number', vars = (item.vars || []).map(normVar);
    const one = (a, x) => (kind === 'expr' || (vars.length && varsOf(parse(normInput(a, vars))).size) ? sameExpr(x, a, vars) : numOk(a, x, item));
    if (kind === 'tuple' || kind === 'set') {
      const A = Array.isArray(item.answer) ? item.answer.map(String) : split(item.answer), X = split(input);
      if (A.length !== X.length) return false;
      if (kind === 'tuple') return A.every((a, i) => one(a, X[i]));
      const used = new Set();
      return X.every(x => { const j = A.findIndex((a, i) => !used.has(i) && one(a, x)); if (j < 0) return false; used.add(j); return true; });
    }
    return one(String(item.answer), input);
  } catch { return false; }
}

// ---------- 显示 ----------
const vtex = v => v.replace(/^[^_']/, c => GREEK_TEX[c] ? GREEK_TEX[c] + ' ' : c).replace(/_\{([^}]*)\}/, (_, x) => `_{${/^[\d\w]$/.test(x) ? x : `\\mathrm{${x}}`}}`);
const strip = n => (n.k === '()' ? n.a : n);
export function texNode(n) {
  switch (n.k) {
    case 'hole': return '\\square ';
    case 'n': return n.s === 'π' ? '\\pi ' : n.s;
    case 'v': return vtex(n.v);
    case 'neg': return '-' + texNode(n.a);
    case '()': return `\\left(${texNode(n.a)}\\right)`;
    case '+': case '-': return texNode(n.a) + n.k + texNode(n.b);
    case '*': return texNode(n.a) + '\\times ' + texNode(n.b);
    case '/': { // a×b/c：分数线只管前面紧挨着的一项
      if (n.a.k === '*') return texNode(n.a.a) + '\\times ' + texNode({ k: '/', a: n.a.b, b: n.b });
      return `\\frac{${texNode(strip(n.a))}}{${texNode(strip(n.b))}}`;
    }
    case 'j': return n.xs.map((x, i) => texNode(x) + (x.k === 'f' && n.xs[i + 1] && n.xs[i + 1].k !== 'f' ? '\\,' : '')).join('');
    case '^': return `${n.a.k === '√' || n.a.k === 'f' ? `{${texNode(n.a)}}` : texNode(n.a)}^{${texNode(strip(n.b))}}`;
    case '√': return `\\sqrt{${texNode(strip(n.a))}}`;
    case 'f': return `\\${n.f}${n.pw ? `^{${texNode(strip(n.pw))}}` : ''}${n.a.k === '()' ? texNode(n.a) : ' ' + texNode(n.a)}${n.f !== 'ln' && pureNum(n.a) ? '^{\\circ}' : ''} `;
    default: return '';
  }
}
// 输入到一半也能画出来：没写完的地方是小方块
export function physTex(s) {
  const t = String(s ?? '');
  if (!t) return '';
  if (t.includes(',')) return t.split(',').map(physTex).join(',\\ ');
  try { return texNode(parse(normInput(t).replace(/^$/, t), { partial: true })); }
  catch { return t.replace(/\*/g, '\\times ').replace(/\^$/, '^{\\square}').replace(/[αβγδεηθλμνρσφωΔΦΩ]/g, c => GREEK_TEX[c] + ' ').replace(/[#%&~]/g, ''); }
}
// 式子答案写成课本的样子：m*g*sin(θ) → mg sinθ；改写后意思变了就用原样
export function prettyExpr(x) {
  const y = String(x).replace(/(sin|cos|tan)\(([αβγθφ](?:_\{[^{}]*\})?)\)\^(\d)/g, '$1^$3$2').replace(/(sin|cos|tan)(\^\d)?\(([αβγθφ](?:_\{[^{}]*\})?)\)/g, '$1$2$3')
    .replace(/\*(?=[A-Za-zα-ωΔΦΩ(√])/g, '');
  if (y === String(x)) return y;
  try { const vs = [...varsOf(parse(normInput(x)))]; return vs.length && sameExpr(y, String(x), vs) ? y : String(x); } catch { return String(x); }
}
// 标准答案怎么显示：分数能化成有限小数就写小数
export function physAnswer(item) {
  const f = x => { if (/[A-Za-zα-ωΔΦΩ]/.test(String(x).replace(/pi/g, ''))) return prettyExpr(x); const m = String(x).match(/^(-?\d+)\/(\d+)$/); if (m) { let d = +m[2]; while (d % 2 === 0) d /= 2; while (d % 5 === 0) d /= 5; if (d === 1) return String(+(+m[1] / +m[2]).toPrecision(6)); if (+m[2] > 50) return String(+(+m[1] / +m[2]).toPrecision(3)); } return String(x); };
  return (Array.isArray(item.answer) ? item.answer : split(item.answer)).map(f).join(',');
}

// ---------- 键盘 ----------
// 同一学段键盘固定；答案是式子时，加上题目给出的全部字母（不只是答案用到的）
export function physKeys(item, grade = 10) {
  const vars = [...new Set([item, ...(item.parts || [])].flatMap(q => (q.vars || []).map(normVar)))];
  const hs = grade >= 10;
  const base = hs ? ['-', '.', '/', '√', '^', '(', ')', '+', '×', '×10ⁿ', 'π', 'sin', 'cos', 'tan'] : vars.length ? ['-', '.', '/', '^', '(', ')', '+', '×', '×10ⁿ'] : ['-', '.', '/', '×10ⁿ'];
  return [...base, ...vars];
}
export const PHYS_BACK = /(\*10\^|ln\(|sin|cos|tan|[A-Za-zα-ωΔΦΩ]_\{[^{}]*\}'?|.)$/u;
export const keyHtml = k => String(k).replace(/_\{([^}]*)\}/g, '<sub>$1</sub>');

// 题干看上去长不长（公式按几个字算）：长题不自动弹键盘，免得盖住题
export const longStem = s => String(s || '').replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/\$[^$]*\$/g, 'xxxx').length > 140;

// 按键打进答案里的内容：物理里 sin 后面直接跟角（sinθcosθ），不自动带括号，免得后面的都被括进去
export const physKey = k => String(k).replace(/^(sin|cos|tan)\($/, '$1');
