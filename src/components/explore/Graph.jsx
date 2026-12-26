'use client';
// 函数图象（kind: graph）
// 参数：fns [{f, color, n}]（mathjs 式子，可用参数名；n 是图线的名字，给了就不显示式子），params {名: [最小, 最大, 步长, 初值]}，
// x [-6,6]，y [-6,6]，show：roots vertex intercepts tangent points asymptote，grid (true)
// 物理图用：xl / yl 坐标轴名称（“时间 / s”），pl {参数名: 滑块上写的名字}
// 学生可以：拖滑块改参数；点图或拖下方小圆点，看某个 x 对应的 y；show 含 tangent 且有参数 t 时，拖切点。
import { useCallback, useId, useMemo, useRef, useState } from 'react';
import { parse } from 'mathjs';
import { Frame, Svg, Readout, Note, Slider, Handle, useDrag, K, num, clamp, fmt } from './common';

// 内容作者按“0 蓝、1 橙、2 绿、3 灰（参照）”写说明，这里按这个顺序取色
const COLORS = [K.blue, K.warm, K.acc, K.mute, '#8e44ad', K.ink];
const W = 360;
const N = 480; // 采样段数
const isF = Number.isFinite;

function niceStep(span, target) {
  const raw = Math.abs(span) / target;
  if (!(raw > 0) || !isF(raw)) return 1;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
}
function decimalsOf(step) {
  if (!(step > 0) || !isF(step)) return 2;
  for (let d = 0; d < 6; d++) if (Math.abs(Math.round(step * 10 ** d) - step * 10 ** d) < 1e-9) return d;
  return 6;
}
const snapTo = (v, st) => (st > 0 ? Math.round(v / st) * st : v);
// 显示数：接近 2 位小数就原样，否则加 ≈
const fx = v => (Math.abs(v - Math.round(v * 100) / 100) > 1e-7 ? '≈' : '') + fmt(Math.abs(v) < 1e-9 ? 0 : v);

function toReal(v) {
  if (typeof v === 'number') return isF(v) ? v : NaN;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v && typeof v === 'object' && typeof v.re === 'number' && typeof v.im === 'number')
    return isF(v.re) && Math.abs(v.im) <= 1e-10 * Math.max(1, Math.abs(v.re)) ? v.re : NaN;
  return NaN;
}

function compileFn(src) {
  try {
    const node = parse(src);
    const code = node.compile();
    const syms = new Set();
    node.traverse((n, path, parent) => { if (n.isSymbolNode && !(parent && parent.isFunctionNode && path === 'fn')) syms.add(n.name); });
    return { ok: true, code, syms: [...syms] };
  } catch { return { ok: false, syms: [] }; }
}
function isBuiltinNumber(name) {
  try { return typeof parse(name).compile().evaluate({}) === 'number'; } catch { return false; }
}

// “时间 / s” → 名称和单位；U/I 这种不带空格的斜杠不拆
function axisName(s) { const k = String(s || '').lastIndexOf(' / '); return k > 0 ? { t: s, n: s.slice(0, k), u: (/^10[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]/.test(s.slice(k + 3)) ? '×' : ' ') + s.slice(k + 3).replace(/^\((.*)\)$/, '$1') } : { t: s || '', n: s || '', u: '' }; }

function normFns(raw) {
  const arr = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const out = [];
  arr.forEach(it => {
    let f = typeof it === 'string' || typeof it === 'number' ? String(it) : it && (typeof it.f === 'string' || typeof it.f === 'number') ? String(it.f) : '';
    f = f.trim();
    if (!f || out.length >= 6) return;
    let c = it && typeof it === 'object' ? num(it.color, NaN) : NaN;
    if (!isF(c)) c = out.length;
    c = ((Math.round(c) % COLORS.length) + COLORS.length) % COLORS.length;
    out.push({ src: f, ci: c, name: it && typeof it.n === 'string' ? it.n : '' });
  });
  return out;
}

function normParam(name, v) {
  let lo = NaN, hi = NaN, st = NaN, v0 = NaN;
  if (Array.isArray(v)) { lo = num(v[0], NaN); hi = num(v[1], NaN); st = num(v[2], NaN); v0 = num(v[3], NaN); }
  else if (v !== null && typeof v !== 'object') v0 = num(v, NaN);
  if (isF(lo) && isF(hi) && lo > hi) [lo, hi] = [hi, lo];
  if (!isF(v0)) v0 = isF(lo) && isF(hi) ? (lo <= 0 && hi >= 0 ? (lo < 1 && hi >= 1 ? 1 : 0) : lo) : isF(lo) ? lo : isF(hi) ? hi : 1;
  const sp = Math.max(5, Math.abs(v0));
  if (!isF(lo)) lo = Math.min(v0, isF(hi) ? hi - sp : v0 - sp);
  if (!isF(hi)) hi = Math.max(v0, lo + sp);
  if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
  if (!(st > 0) || !isF(st) || (hi - lo) / st > 4000) st = niceStep(hi - lo, 20);
  return { name, lo, hi, st, v0: clamp(v0, lo, hi), dec: decimalsOf(st) };
}

function axisRange(r, d) {
  if (!Array.isArray(r)) return d;
  let a = num(r[0], NaN), b = num(r[1], NaN);
  if (!isF(a) || !isF(b)) return d;
  if (a > b) [a, b] = [b, a];
  if (b - a < 1e-9) return [a - 1, b + 1];
  return [a, b];
}

// 表达式写得好看一点：2*x → 2x，x^2 → x²，pi → π，sqrt → √，abs(…) → |…|
function pretty(src) {
  let s = src.replace(/\s+/g, '');
  s = s.replace(/abs\(([^()]*)\)/g, '|$1|');
  s = s.replace(/\bsqrt\(/g, '√(').replace(/\bpi\b/g, 'π');
  s = s.replace(/(\d)\*(?=[A-Za-zπ√(|])/g, '$1');
  s = s.replace(/\)\*\(/g, ')(');
  for (let k = 0; k < 3; k++) s = s.replace(/(^|[^A-Za-z])([A-Za-z])\*(?=π|[A-Za-z](?![A-Za-z(]))/g, '$1$2');
  s = s.replace(/(^|[^A-Za-z])([A-Za-z])\*\(/g, '$1$2(');
  s = s.replace(/\*/g, '·');
  s = s.replace(/\^2(?![\d.])/g, '²').replace(/\^3(?![\d.])/g, '³');
  s = s.replace(/-/g, '−').replace(/([^(,])([+−])/g, '$1 $2 ').replace(/,/g, ', ');
  return s;
}

const PI_DEN = 2;
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
function fmtPi(v) { // v 是 π 的简单倍数时写成 π 的形式，否则返回 null
  for (const den of [1, 2, 3, 4, 6]) {
    const m = (v * den) / Math.PI, r = Math.round(m);
    if (Math.abs(m - r) < 1e-7) {
      if (r === 0) return '0';
      const g = gcd(Math.abs(r), den), n = r / g, d = den / g;
      return (n < 0 ? '−' : '') + (Math.abs(n) === 1 ? '' : Math.abs(n)) + 'π' + (d === 1 ? '' : '/' + d);
    }
  }
  return null;
}
function piLabel(m) { return fmtPi((m * Math.PI) / PI_DEN) || '0'; }
// “名 = 值”，不是整齐的数时写成“名 ≈ 值”
const eqs = (name, v, f = fx) => { const t = f(v); return t[0] === '≈' ? `${name} ≈ ${t.slice(1)}` : `${name} = ${t}`; };

// ---------- 数值分析 ----------
function edge(f, a, b, leftFinite) { // a<b，一边有定义一边没有：二分找边界
  let lo = a, hi = b;
  for (let k = 0; k < 52; k++) {
    const m = (lo + hi) / 2;
    if (isF(f(m)) === leftFinite) lo = m; else hi = m;
  }
  const x = leftFinite ? lo : hi;
  return { x, y: f(x) };
}
function findJump(f, xa, ya, xb, yb, span, HUGE) {
  let lo = xa, hi = xb, flo = ya, fhi = yb;
  for (let k = 0; k < 60; k++) {
    const m = (lo + hi) / 2, fm = f(m);
    if (!isF(fm)) {
      const L = edge(f, lo, m, true), R = edge(f, m, hi, false);
      if (!isF(L.y) || !isF(R.y)) return { x: m, xl: lo, yl: flo, xr: hi, yr: fhi, asym: true };
      return { x: m, xl: L.x, yl: L.y, xr: R.x, yr: R.y, asym: Math.abs(L.y) > HUGE || Math.abs(R.y) > HUGE };
    }
    if (Math.abs(fm - flo) >= Math.abs(fhi - fm)) { hi = m; fhi = fm; } else { lo = m; flo = fm; }
    if (hi - lo < 1e-13 * (1 + Math.abs(lo))) break;
  }
  if (Math.abs(fhi - flo) < 1e-3 * span) return null; // 只是陡，不是断开
  return { x: (lo + hi) / 2, xl: lo, yl: flo, xr: hi, yr: fhi, asym: Math.max(Math.abs(flo), Math.abs(fhi)) > HUGE };
}
function golden(g, a, b) { // g 在 [a,b] 上的最小点
  const r = (Math.sqrt(5) - 1) / 2;
  let c = b - r * (b - a), d = a + r * (b - a), gc = g(c), gd = g(d);
  for (let k = 0; k < 70; k++) {
    if (!(gc > gd)) { b = d; d = c; gd = gc; c = b - r * (b - a); gc = g(c); }
    else { a = c; c = d; gc = gd; d = a + r * (b - a); gd = g(d); }
  }
  return (a + b) / 2;
}
function dedupe(list, tol) {
  const s = [...list].sort((a, b) => a - b), out = [];
  for (const v of s) if (!out.length || Math.abs(v - out[out.length - 1]) > tol) out.push(v);
  return out;
}

function analyze(f, x0, x1, y0, y1, want) {
  const span = y1 - y0;
  const HUGE = 1e4 * (span + Math.abs(y0) + Math.abs(y1));
  const xs = new Array(N + 1), ys = new Array(N + 1), conn = new Array(N + 1).fill(false);
  for (let i = 0; i <= N; i++) { xs[i] = x0 + ((x1 - x0) * i) / N; ys[i] = f(xs[i]); }
  const segs = []; let cur = null; const vas = [];
  // 定义域的边界处函数值是否趋于无穷（如 log x 在 0 处）；s=1 表示有定义的一侧在右边
  const blowsUp = (f, b, s) => {
    if (Math.abs(b.y) > HUGE) return true;
    const w = x1 - x0, ya = f(b.x + s * 1e-4 * w), yb = f(b.x + s * 1e-9 * w);
    return isF(ya) && isF(yb) && Math.sign(ya) === Math.sign(yb) && Math.abs(yb) - Math.abs(ya) > 0.3 * span;
  };
  const push = (x, y) => { if (!isF(y)) return; if (!cur) { cur = []; segs.push(cur); } cur.push([x, y]); };
  const end = () => { cur = null; };
  for (let i = 0; i <= N; i++) {
    const y = ys[i];
    if (i === 0) { push(xs[0], y); continue; }
    const ya = ys[i - 1];
    if (isF(ya) && isF(y)) {
      const offSame = (ya > y1 && y > y1) || (ya < y0 && y < y0); // 两点都在图外同一侧：连起来也看不见
      if (Math.abs(y - ya) > 0.04 * span && !(offSame && !want.asym)) {
        const br = findJump(f, xs[i - 1], ya, xs[i], y, span, HUGE);
        if (br) { push(br.xl, br.yl); end(); if (br.asym) vas.push(br.x); push(br.xr, br.yr); push(xs[i], y); continue; }
      }
      conn[i] = true; push(xs[i], y);
    } else if (isF(ya)) {
      const b = edge(f, xs[i - 1], xs[i], true); push(b.x, b.y); if (blowsUp(f, b, -1)) vas.push(b.x); end();
    } else if (isF(y)) {
      const b = edge(f, xs[i - 1], xs[i], false); push(b.x, b.y); if (blowsUp(f, b, 1)) vas.push(b.x); push(xs[i], y);
    }
  }
  const finite = ys.filter(isF);
  const flatZero = finite.length > 0 && finite.every(v => Math.abs(v) < 1e-12 * Math.max(1, span));
  const tolX = (x1 - x0) * 1e-4;

  let roots = [];
  if (want.roots && !flatZero) {
    const r = [];
    const bis = (a, b) => { let fa = f(a); for (let k = 0; k < 60; k++) { const m = (a + b) / 2, fm = f(m); if (fm === 0) return m; if ((fm < 0) === (fa < 0)) { a = m; fa = fm; } else b = m; } return (a + b) / 2; };
    for (let i = 0; i <= N; i++) if (ys[i] === 0 && ys[i - 1] !== 0 && ys[i + 1] !== 0) r.push(xs[i]); // 整段都是 0 的不算
    for (let i = 1; i <= N; i++) if (conn[i] && ys[i - 1] * ys[i] < 0) r.push(bis(xs[i - 1], xs[i]));
    for (let i = 1; i < N; i++) {
      if (!conn[i] || !conn[i + 1]) continue;
      const a = Math.abs(ys[i - 1]), b = Math.abs(ys[i]), c = Math.abs(ys[i + 1]);
      if (b <= a && b <= c && b < 0.03 * span && ys[i] !== 0 && Math.sign(ys[i - 1]) === Math.sign(ys[i + 1])) {
        const xm = golden(x => { const v = f(x); return isF(v) ? Math.abs(v) : Infinity; }, xs[i - 1], xs[i + 1]);
        if (Math.abs(f(xm)) < 1e-6 * span) r.push(xm);
      }
    }
    for (const sg of segs) {
      if (sg.length < 3) continue;
      const n = sg.length;
      if (Math.abs(sg[0][1]) < 1e-5 * span && Math.abs(sg[1][1]) > 1e-5 * span) r.push(sg[0][0]);
      if (Math.abs(sg[n - 1][1]) < 1e-5 * span && Math.abs(sg[n - 2][1]) > 1e-5 * span) r.push(sg[n - 1][0]);
    }
    roots = dedupe(r, tolX).filter(v => v >= x0 - tolX && v <= x1 + tolX).slice(0, 12);
  }

  let ext = [];
  if (want.vertex) {
    // 找“先降后升 / 先升后降”的地方；中间很平的一小段（如 x⁶ 在 0 附近）也算，长平台（如 |x−1|+|x+2|）不算
    const eps = 1e-9 * span;
    let lastDir = 0, lastIdx = 0;
    for (let i = 1; i <= N; i++) {
      if (!conn[i]) { lastDir = 0; continue; }
      const d = ys[i] - ys[i - 1];
      if (Math.abs(d) <= eps) continue;
      const dir = d > 0 ? 1 : -1;
      if (lastDir && dir !== lastDir && xs[i] - xs[lastIdx - 1] <= 0.06 * (x1 - x0)) {
        const isMax = lastDir > 0, a = xs[lastIdx - 1], b = xs[i];
        const xm = golden(x => { const v = f(x); return isF(v) ? (isMax ? -v : v) : Infinity; }, a, b);
        const ym = f(xm);
        if (isF(ym)) ext.push({ x: xm, y: ym, max: isMax });
      }
      lastDir = dir; lastIdx = i;
    }
    ext = ext.filter(e => e.y >= y0 - 1e-9 && e.y <= y1 + 1e-9).slice(0, 10);
  }

  let lines = [];
  if (want.asym) {
    const big = Math.max(1, Math.abs(x0), Math.abs(x1));
    for (const s of [1, -1]) {
      const A = s * (1e6 * big + 0.37), B = s * (1e7 * big + 0.61), C = s * (1e8 * big + 0.29), D = s * (3.3e7 * big + 0.53);
      const fa = f(A), fb = f(B), fc = f(C), fd = f(D);
      if (!isF(fa) || !isF(fb) || !isF(fc) || !isF(fd)) continue;
      let m = (fb - fa) / (B - A);
      let b = fb - m * B;
      if (Math.abs(fc - (m * C + b)) > 1e-4 * span + 1e-9 * Math.abs(fc)) continue;
      if (Math.abs(fd - (m * D + b)) > 1e-4 * span + 1e-9 * Math.abs(fd)) continue;
      if (Math.abs(m) * (x1 - x0) < 1e-6 * span) { m = 0; b = fb; }
      const nb = Math.round(b * 100) / 100, nm = Math.round(m * 100) / 100;
      if (Math.abs(b - nb) < 1e-4 * Math.max(1, span / 10)) b = nb;
      if (Math.abs(m - nm) < 1e-6) m = nm;
      // 函数本身就是这条直线：不算渐近线
      let dev = 0;
      for (let i = 0; i <= N; i += 4) if (isF(ys[i])) dev = Math.max(dev, Math.abs(ys[i] - (m * xs[i] + b)));
      if (dev < 1e-4 * span) continue;
      if (Math.abs(m) < 1e-12 && Math.abs(b) < 1e-9 * span) b = 0;
      lines.push({ m, b });
    }
  }
  return { segs, roots, ext, vas: want.asym ? dedupe(vas, (x1 - x0) * 1e-3).filter(v => v > x0 && v < x1) : [], lines };
}

function lineName(m, b) {
  if (m === 0) return eqs('y', b);
  const mm = Math.abs(m - 1) < 1e-9 ? '' : Math.abs(m + 1) < 1e-9 ? '−' : fx(m);
  const bb = Math.abs(b) < 1e-9 ? '' : (b > 0 ? ' + ' : ' − ') + fx(Math.abs(b));
  return 'y = ' + mm + 'x' + bb;
}

export default function Graph({ p }) {
  p = p && typeof p === 'object' ? p : {};
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const svgRef = useRef(null);

  // ----- 静态部分：式子、参数、坐标范围 -----
  const cfg = useMemo(() => {
    let fns = normFns(p.fns);
    const noFns = !fns.length;
    if (noFns) fns = [{ src: 'k*x+b', ci: 0 }];
    fns = fns.map(fn => ({ ...fn, ...compileFn(fn.src) }));
    fns.forEach(fn => { fn.usesX = fn.syms.includes('x'); fn.label = pretty(fn.src); });
    let rawParams = p.params && typeof p.params === 'object' && !Array.isArray(p.params) ? p.params : {};
    if (noFns && !Object.keys(rawParams).length) rawParams = { k: [-3, 3, 0.5, 1], b: [-4, 4, 1, 0] };
    const params = [];
    for (const [name, v] of Object.entries(rawParams)) {
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) || name === 'x' || params.length >= 6) continue;
      params.push(normParam(name, v));
    }
    const known = new Set(params.map(q => q.name));
    for (const fn of fns) for (const s of fn.syms) {
      if (s === 'x' || known.has(s) || isBuiltinNumber(s) || params.length >= 6) continue;
      known.add(s); params.push(normParam(s, [-5, 5, 0.5, 1]));
    }
    const [x0, x1] = axisRange(p.x, [-6, 6]);
    const [y0, y1] = axisRange(p.y, [-6, 6]);
    const show = (Array.isArray(p.show) ? p.show : typeof p.show === 'string' ? [p.show] : []).map(String);
    const has = k => show.includes(k);
    const grid = !(p.grid === false || p.grid === 'false' || p.grid === 0);
    const points = has('points');
    const trig = p.trig !== false && fns.some(fn => /\b(sin|cos|tan)\(([^()]|\([^()]*\))*x/.test(fn.src)) && x1 - x0 >= 2 && x1 - x0 <= 40;

    // 刻度
    let xt = [], xlab = [];
    if (trig) {
      const st = (x1 - x0) / (Math.PI / PI_DEN) <= 10 ? 1 : (x1 - x0) / Math.PI <= 10 ? 2 : 4;
      for (let m = Math.ceil(x0 / (Math.PI / PI_DEN) / st) * st; m * Math.PI / PI_DEN <= x1 + 1e-9; m += st) { xt.push(m * Math.PI / PI_DEN); xlab.push(piLabel(m)); }
    } else {
      const st = niceStep(x1 - x0, 7), d = decimalsOf(st);
      for (let v = Math.ceil(x0 / st - 1e-9) * st; v <= x1 + st * 1e-6; v += st) { const r = +v.toFixed(d); xt.push(r); xlab.push(fmt(r, d)); }
    }
    const yst = niceStep(y1 - y0, 7), yd = decimalsOf(yst);
    const yt = [], ylab = [];
    for (let v = Math.ceil(y0 / yst - 1e-9) * yst; v <= y1 + yst * 1e-6; v += yst) { const r = +v.toFixed(yd); yt.push(r); ylab.push(fmt(r, yd)); }
    const maxLen = Math.max(1, ...ylab.map(s => s.length));
    const named = !!(p.xl || p.yl), padL = Math.round(10 + 6.4 * maxLen), padR = 14, padT = named ? 28 : 14, padB = named ? 40 : 24;
    const pw = W - padL - padR;
    const ratio = (y1 - y0) / (x1 - x0);
    const ph = ratio >= 0.45 && ratio <= 1.5 ? clamp(pw * ratio, 200, 300) : 270;
    const H = Math.round(ph + padT + padB);
    const sx = pw / (x1 - x0), sy = ph / (y1 - y0);
    const P = { X: x => padL + (x - x0) * sx, Y: y => padT + (y1 - y) * sy, ix: px => x0 + (px - padL) / sx, iy: py => y1 - (py - padT) / sy };
    const res = points ? 1 : niceStep(x1 - x0, 120);
    return { named, ax: axisName(p.xl), ay: axisName(p.yl), fns, params, x0, x1, y0, y1, has, grid, points, trig, xt, xlab, yt, ylab, padL, padR, padT, padB, H, P, res };
  }, [p]);

  const { named, ax, ay, fns, params, x0, x1, y0, y1, has, grid, points, xt, xlab, yt, ylab, padL, padR, padT, padB, H, P, res } = cfg;

  const [vals, setVals] = useState(() => Object.fromEntries(params.map(q => [q.name, q.v0])));
  const v = useMemo(() => Object.fromEntries(params.map(q => [q.name, isF(vals[q.name]) ? vals[q.name] : q.v0])), [vals, params]);

  const pickT0 = () => {
    if (points) { const a = x0 >= 0 ? Math.max(1, Math.ceil(x0)) : Math.ceil(x0); return clamp(a <= 1 && x1 >= 1 ? 1 : a, x0, x1); }
    const inside = x => x > x0 + 0.12 * (x1 - x0) && x < x1 - 0.12 * (x1 - x0);
    const st = niceStep(x1 - x0, 10);
    const cands = [1, 2, -1, 3, snapTo((x0 + x1) / 2, st), snapTo(x0 + 0.3 * (x1 - x0), st), snapTo(x0 + 0.7 * (x1 - x0), st)].filter(inside);
    const scope = new Map(params.map(q => [q.name, q.v0]));
    const good = x => fns.every(fn => { if (!fn.ok || !fn.usesX) return true; scope.set('x', x); try { return isF(toReal(fn.code.evaluate(scope))); } catch { return false; } });
    return cands.find(good) ?? cands[0] ?? snapTo((x0 + x1) / 2, st);
  };
  const [tx, setTx] = useState(pickT0);

  // 每个式子的求值函数（随参数变）
  const evals = useMemo(() => fns.map(fn => {
    if (!fn.ok) return () => NaN;
    const scope = new Map(Object.entries(v));
    return x => { scope.set('x', x); try { return toReal(fn.code.evaluate(scope)); } catch { return NaN; } };
  }), [fns, v]);

  const tParam = has('tangent') ? params.find(q => q.name === 't') : null;
  const want = { roots: has('roots') || has('intercepts'), vertex: has('vertex'), asym: has('asymptote') };

  const an = useMemo(() => fns.map((fn, i) => {
    if (!fn.ok) return null;
    if (!fn.usesX) { const c = evals[i](0); return { c }; }
    if (points) return null;
    return analyze(evals[i], x0, x1, y0, y1, want);
  }), [fns, evals, points, x0, x1, y0, y1, want.roots, want.vertex, want.asym]);

  // ----- 拖动 -----
  const ctx = useRef(null);
  ctx.current = { P, x0, x1, res, points, tParam };
  const onMove = useCallback((id, pt) => {
    const c = ctx.current; if (!c) return;
    const x = clamp(c.P.ix(pt.x), c.x0, c.x1);
    if (id === 'tr') {
      let s = c.points ? Math.round(x) : snapTo(x, c.res);
      if (c.points && (s < c.x0 || s > c.x1)) s = clamp(s, Math.ceil(c.x0), Math.floor(c.x1));
      setTx(s);
    } else if (id === 't' && c.tParam) {
      const q = c.tParam;
      const s = clamp(+(q.lo + snapTo(x - q.lo, q.st)).toFixed(q.dec + 2), q.lo, q.hi);
      setVals(o => ({ ...o, t: s }));
    }
  }, []);
  const drag = useDrag(svgRef, onMove);

  // ----- 画图 -----
  const L = padL, R = W - padR, T = padT, B = H - padB;
  const cy = y => clamp(P.Y(y), -2 * H, 3 * H);
  const inY = y => y >= y0 - 1e-9 && y <= y1 + 1e-9;
  const inX = x => x >= x0 - 1e-9 && x <= x1 + 1e-9;
  const xAxisY = y0 <= 0 && y1 >= 0 ? P.Y(0) : null;
  const yAxisX = x0 <= 0 && x1 >= 0 ? P.X(0) : null;
  const originBoth = xAxisY != null && yAxisX != null;
  const clipId = 'gc' + uid;

  const pathOf = seg => 'M' + seg.map(([x, y]) => P.X(x).toFixed(1) + ' ' + cy(y).toFixed(1)).join('L');

  // 整数点（数列）
  const intXs = [];
  if (points) {
    const a = x0 >= 0 ? Math.max(1, Math.ceil(x0)) : Math.ceil(x0), b = Math.floor(x1);
    const cnt = b - a + 1, st = cnt > 60 ? Math.ceil(cnt / 60) : 1;
    for (let k = a; k <= b; k += st) intXs.push(k);
  }

  // 切线
  const tfi = fns.findIndex(fn => fn.ok && fn.usesX);
  let tan = null;
  if (has('tangent') && tfi >= 0) {
    const t = tParam ? v.t : tx;
    const f = evals[tfi], ft = f(t), h = 1e-5 * Math.max(1, x1 - x0);
    const fp = f(t + h), fm = f(t - h);
    let k = isF(fp) && isF(fm) ? (fp - fm) / (2 * h) : isF(fp) ? (fp - ft) / h : isF(fm) ? (ft - fm) / h : NaN;
    // 左右导数差太多（尖点）就不画
    if (isF(fp) && isF(fm) && isF(ft)) { const kl = (ft - fm) / h, kr = (fp - ft) / h; if (Math.abs(kl - kr) > 1e-3 * (1 + Math.abs(k))) k = NaN; }
    tan = { t, ft, k: isF(ft) ? k : NaN, ci: fns[tfi].ci };
  }

  // 关键点和读数
  const items = []; // {label, parts:[{ci, text}]}
  const keyDots = [], vLabels = [], asymV = [], asymL = [];
  const multi = fns.filter(fn => fn.ok && fn.usesX).length > 1;
  const fxx = cfg.trig ? (v => fmtPi(v) ?? fx(v)) : fx; // 三角函数图象：横坐标尽量写成 π 的倍数
  if (!points) {
    if (has('roots') || has('intercepts')) {
      const parts = [];
      fns.forEach((fn, i) => {
        const a = an[i]; if (!a || !a.roots) return;
        a.roots.forEach(x => keyDots.push({ x, y: 0, c: K.bad }));
        const rs = a.roots.length > 6 ? a.roots.slice(0, 5) : a.roots, more = a.roots.length > 6 ? '…' : '';
        const list = (has('roots') ? rs.map(fxx).join('、') : rs.map(x => `(${fxx(x)}, 0)`).join('、')) + more;
        parts.push({ ci: fn.ci, text: list || '无' });
      });
      if (parts.length) {
        if (multi) items.push({ label: has('roots') ? '零点：' : '与 x 轴交于 ', parts });
        else if (parts[0].text === '无') items.push({ label: has('roots') ? '没有零点' : '与 x 轴没有交点', parts: [] });
        else items.push({ label: has('roots') ? '零点：' : '与 x 轴交于 ', parts });
      }
    }
    if (has('intercepts')) {
      const parts = [];
      if (x0 <= 0 && x1 >= 0) fns.forEach((fn, i) => {
        if (!fn.ok || !fn.usesX) return;
        const y = evals[i](0);
        if (isF(y)) { if (inY(y)) keyDots.push({ x: 0, y, c: K.bad }); parts.push({ ci: fn.ci, text: `(0, ${fx(y)})` }); }
        else parts.push({ ci: fn.ci, text: '无' });
      });
      if (parts.length) items.push(!multi && parts[0].text === '无' ? { label: '与 y 轴没有交点', parts: [] } : { label: '与 y 轴交于 ', parts });
    }
    if (has('vertex')) {
      const parts = [];
      fns.forEach((fn, i) => {
        const a = an[i]; if (!a || !a.ext) return;
        a.ext.forEach((e, j) => { keyDots.push({ x: e.x, y: e.y, c: COLORS[fn.ci], hollow: true }); if (vLabels.length < 4) vLabels.push({ ...e, ci: fn.ci }); });
        if (!a.ext.length) return;
        parts.push({ ci: fn.ci, text: named ? `${fxx(a.ext[0].x).replace('≈', '约 ')}${ax.u}` : a.ext.length === 1 ? `(${fxx(a.ext[0].x)}, ${fx(a.ext[0].y)})` : a.ext.slice(0, 3).map(e => (e.max ? '高' : '低') + `(${fxx(e.x)}, ${fx(e.y)})`).join(' ') + (a.ext.length > 3 ? ' …' : '') });
      });
      const many = fns.some((fn, i) => an[i]?.ext?.length > 1);
      items.push(parts.length ? { label: named ? `最高点的${ax.n} ` : many ? '最高/最低点 ' : '顶点 ', parts } : { label: '看不到顶点', parts: [] });
    }
    if (has('asymptote')) {
      const names = [];
      fns.forEach((fn, i) => {
        const a = an[i]; if (!a || !a.vas) return;
        a.vas.forEach(x => { if (!asymV.some(o => Math.abs(o - x) < (x1 - x0) * 1e-3)) { asymV.push(x); names.push(eqs('x', x, fxx)); } });
        a.lines.forEach(l => { if (!asymL.some(o => Math.abs(o.m - l.m) < 1e-6 && Math.abs(o.b - l.b) < 1e-6 * (y1 - y0))) { asymL.push(l); names.push(lineName(l.m, l.b)); } });
      });
      items.push({ label: names.length ? '渐近线 ' + names.join('，') : '没有渐近线', parts: [] });
    }
  }
  if (tan) {
    items.push({ label: isF(tan.k) ? `x = ${fx(tan.t)} 处切线斜率 ${fx(tan.k)}` : `x = ${fx(tan.t)} 处没有切线`, parts: [] });
  }

  // 追踪线
  const trX = tx;
  const trVals = fns.map((fn, i) => (fn.ok ? evals[i](trX) : NaN));
  const showTracer = !(tan && tParam);
  const nx = v => fx(v).replace('≈', '约 ');
  const nm = t => String(t).replace(/（[^）]*）/g, ''); // 读数里不带括号说明
  const trText = named ? (
    <>
      {nm(ax.n)} {nx(trX)}{ax.u}：{fns.map((fn, i) => (
        <span key={i} style={{ color: COLORS[fn.ci] }}>{i > 0 ? '，' : ''}{fns.length > 1 ? `${nm(fn.name)} ` : `${nm(ay.n)} `}{isF(trVals[i]) ? nx(trVals[i]) + ay.u : '无'}</span>
      )).slice(0, 4)}
    </>
  ) : (
    <>
      x = {fx(trX)}：{fns.map((fn, i) => (
        <span key={i} style={{ color: COLORS[fn.ci] }}>{i > 0 ? '，' : ''}y = {isF(trVals[i]) ? fx(trVals[i]) : '无'}</span>
      )).slice(0, 4)}
    </>
  );

  const readMain = items.length ? (
    items.map((it, k) => (
      <span key={k}>
        {k > 0 ? '；' : ''}{it.label}
        {it.parts.map((pt, j) => <span key={j} style={{ color: multi ? COLORS[pt.ci] : undefined }}>{j > 0 ? '，' : ''}{pt.text}</span>)}
      </span>
    ))
  ) : showTracer ? trText : null;

  const axisLabelY = named ? B + 16 : xAxisY != null && xAxisY + 16 <= H - 4 ? xAxisY + 16 : B + 16;
  const yLabX = yAxisX != null && yAxisX - 5 >= L - 2 ? yAxisX - 5 : L - 5;
  const handleY = xAxisY != null ? xAxisY : B;

  return (
    <Frame>
      <Svg w={W} h={H} svgRef={svgRef}>
        <defs><clipPath id={clipId}><rect x={L} y={T} width={R - L} height={B - T} /></clipPath></defs>
        <rect x={L} y={T} width={R - L} height={B - T} fill="#fff" style={{ touchAction: 'none', cursor: 'crosshair' }} onPointerDown={showTracer ? drag('tr') : undefined} />
        <g pointerEvents="none">
          {/* 网格与坐标轴 */}
          {grid && xt.map((x, i) => <line key={'gx' + i} x1={P.X(x)} x2={P.X(x)} y1={T} y2={B} stroke={K.grid} />)}
          {grid && yt.map((y, i) => <line key={'gy' + i} y1={P.Y(y)} y2={P.Y(y)} x1={L} x2={R} stroke={K.grid} />)}
          {xAxisY != null ? <line x1={L} x2={R + 6} y1={xAxisY} y2={xAxisY} stroke={K.mute} strokeWidth="1.5" /> : <line x1={L} x2={R} y1={B} y2={B} stroke={K.line} strokeWidth="1.5" />}
          {yAxisX != null ? <line y1={T - 6} y2={B} x1={yAxisX} x2={yAxisX} stroke={K.mute} strokeWidth="1.5" /> : <line y1={T} y2={B} x1={L} x2={L} stroke={K.line} strokeWidth="1.5" />}
          {xAxisY != null && <path d={`M${R + 6} ${xAxisY}l-7 -4v8z`} fill={K.mute} />}
          {yAxisX != null && <path d={`M${yAxisX} ${T - 6}l-4 7h8z`} fill={K.mute} />}
          {named && <text x={W - 2} y={H - 4} fontSize="13" fill={K.ink} textAnchor="end">{ax.t}</text>}
          {named && <text x={yAxisX != null && yAxisX > L + 40 ? yAxisX : 2} y={13} fontSize="13" fill={K.ink} textAnchor={yAxisX != null && yAxisX > L + 40 ? 'middle' : 'start'}>{ay.t}</text>}
          {!named && xAxisY != null && <text x={R + 4} y={xAxisY - 7} fontSize="13" fill={K.mute} fontStyle="italic" textAnchor="end">x</text>}
          {!named && yAxisX != null && <text x={yAxisX + 7} y={T + 4} fontSize="13" fill={K.mute} fontStyle="italic">y</text>}
          {!grid && xAxisY != null && xt.map((x, i) => <line key={'tx' + i} x1={P.X(x)} x2={P.X(x)} y1={xAxisY - 3} y2={xAxisY + 3} stroke={K.mute} />)}
          {!grid && yAxisX != null && yt.map((y, i) => <line key={'ty' + i} y1={P.Y(y)} y2={P.Y(y)} x1={yAxisX - 3} x2={yAxisX + 3} stroke={K.mute} />)}
          {xt.map((x, i) => (originBoth && Math.abs(x) < 1e-12 && Math.abs(axisLabelY - xAxisY) < 20 ? null : <text key={'lx' + i} x={P.X(x)} y={axisLabelY} fontSize="11" fill={K.mute} textAnchor="middle" stroke="#fff" strokeWidth="3" paintOrder="stroke">{xlab[i]}</text>))}
          {yt.map((y, i) => (originBoth && Math.abs(y) < 1e-12 ? null : <text key={'ly' + i} x={yLabX} y={P.Y(y) + 4} fontSize="11" fill={K.mute} textAnchor="end" stroke="#fff" strokeWidth="3" paintOrder="stroke">{ylab[i]}</text>))}
          {originBoth && <text x={yAxisX - 5} y={xAxisY + 14} fontSize="11" fill={K.mute} textAnchor="end">O</text>}

          <g clipPath={`url(#${clipId})`}>
            {/* 渐近线 */}
            {asymV.map((x, i) => <line key={'av' + i} x1={P.X(x)} x2={P.X(x)} y1={T} y2={B} stroke={K.ink} strokeWidth="1.3" strokeDasharray="5 5" opacity="0.6" />)}
            {asymL.map((l, i) => <line key={'al' + i} x1={L} x2={R} y1={cy(l.m * x0 + l.b)} y2={cy(l.m * x1 + l.b)} stroke={K.ink} strokeWidth="1.3" strokeDasharray="5 5" opacity="0.6" />)}
            {/* 曲线 */}
            {fns.map((fn, i) => {
              const a = an[i], col = COLORS[fn.ci], sw = fn.ci === 3 ? 2 : 2.6;
              if (!fn.ok) return null;
              if (a && 'c' in a) return isF(a.c) ? <line key={i} x1={L} x2={R} y1={cy(a.c)} y2={cy(a.c)} stroke={col} strokeWidth={sw} strokeDasharray="8 6" /> : null;
              if (points) return (
                <g key={i}>{intXs.map(k => { const y = evals[i](k); return isF(y) && inY(y) ? <circle key={k} cx={P.X(k)} cy={P.Y(y)} r={4.5} fill={col} /> : null; })}</g>
              );
              if (!a) return null;
              return <path key={i} d={a.segs.filter(s => s.length > 1).map(pathOf).join('')} fill="none" stroke={col} strokeWidth={sw} strokeLinejoin="round" strokeLinecap="round" />;
            })}
            {/* 切线 */}
            {tan && isF(tan.k) && <line x1={L} x2={R} y1={cy(tan.ft + tan.k * (x0 - tan.t))} y2={cy(tan.ft + tan.k * (x1 - tan.t))} stroke={K.ink} strokeWidth="1.8" />}
            {/* 追踪线 */}
            {showTracer && <line x1={P.X(trX)} x2={P.X(trX)} y1={T} y2={B} stroke={K.mute} strokeWidth="1" strokeDasharray="3 4" />}
          </g>
          {asymV.map((x, i) => <text key={'avt' + i} x={P.X(x) + 4} y={T + 12 + 14 * i} fontSize="12" fill={K.ink} stroke="#fff" strokeWidth="3" paintOrder="stroke">{eqs('x', x, fxx)}</text>)}
          {asymL.map((l, i) => {
            const yy = clamp(cy(l.m * x1 + l.b) - 6, T + 12, B - 4);
            return <text key={'alt' + i} x={R - 2} y={yy} fontSize="12" fill={K.ink} textAnchor="end" stroke="#fff" strokeWidth="3" paintOrder="stroke">{lineName(l.m, l.b)}</text>;
          })}
          {/* 关键点 */}
          {keyDots.filter(d => inX(d.x) && inY(d.y)).map((d, i) => (
            d.hollow ? <circle key={'kd' + i} cx={P.X(d.x)} cy={P.Y(d.y)} r={5} fill="#fff" stroke={d.c} strokeWidth="2.5" />
              : <circle key={'kd' + i} cx={P.X(d.x)} cy={P.Y(d.y)} r={5.5} fill={d.c} stroke="#fff" strokeWidth="1.5" />
          ))}
          {vLabels.filter(e => inX(e.x) && inY(e.y)).map((e, i) => {
            const px = clamp(P.X(e.x), L + 30, R - 30), py = P.Y(e.y) + (e.max ? -11 : 19);
            return <text key={'vl' + i} x={px} y={clamp(py, T + 10, B - 3)} fontSize="12" fill={COLORS[e.ci]} textAnchor="middle" stroke="#fff" strokeWidth="3" paintOrder="stroke" fontWeight="600">{named ? `${fxx(e.x)}${ax.u}` : `(${fxx(e.x)}, ${fx(e.y)})`}</text>;
          })}
          {/* 追踪点 */}
          {showTracer && fns.map((fn, i) => (isF(trVals[i]) && inY(trVals[i]) ? <circle key={'tp' + i} cx={P.X(trX)} cy={P.Y(trVals[i])} r={4.5} fill="#fff" stroke={COLORS[fn.ci]} strokeWidth="2.2" /> : null))}
        </g>
        {tan && isF(tan.ft) && inY(tan.ft) && (tParam
          ? <Handle x={P.X(tan.t)} y={P.Y(tan.ft)} color={K.ink} r={6} onPointerDown={drag('t')} />
          : <circle cx={P.X(tan.t)} cy={P.Y(tan.ft)} r={5} fill={K.ink} pointerEvents="none" />)}
        {showTracer && <Handle x={P.X(trX)} y={handleY} color={K.mute} r={5} onPointerDown={drag('tr')} />}
      </Svg>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '2px 14px', fontSize: 15, margin: '2px 0' }}>
        {fns.map((fn, i) => (
          <span key={i} style={{ color: fn.ok ? COLORS[fn.ci] : K.bad, whiteSpace: 'nowrap' }}>
            <span style={{ display: 'inline-block', width: 16, borderTop: `3px ${fn.ok && !fn.usesX ? 'dashed' : 'solid'} ${COLORS[fn.ci]}`, verticalAlign: 'middle', marginRight: 5 }} />
            {fn.ok ? fn.name || 'y = ' + fn.label : '式子写错了：' + fn.src}
          </span>
        ))}
      </div>
      <Readout>{readMain}</Readout>
      <Note>{items.length && showTracer ? trText : showTracer ? (named ? '点图上任意位置，读出那里的数' : '点图上任意位置或拖下面的小圆点，看对应的 y') : '拖黑色切点，看切线怎么变'}</Note>
      {params.map(q => (
        <Slider key={q.name} label={p.pl?.[q.name] || q.name} value={v[q.name]} min={q.lo} max={q.hi} step={q.st}
          onChange={x => setVals(o => ({ ...o, [q.name]: x }))} show={x => fmt(x, Math.max(2, q.dec))} />
      ))}
    </Frame>
  );
}
