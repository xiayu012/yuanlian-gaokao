// 交互题型的判题与排版（纯 JS，浏览器和 node 都能用；不含 React）
// 题型：grid 网格/坐标作图、numberline 数轴、vertical 竖式、bars 统计图、judge 判断、match 连线、order 步骤排序、steps 多问解答题
// 所有比较都用精确分数（mathjs Fraction），不用浮点近似。
import { create, all } from 'mathjs';
import { checkAnswer } from './check.mjs';

const M = create(all, { number: 'Fraction' });
const NUM = create(all, {});

export const WIDGET_TYPES = ['grid', 'numberline', 'vertical', 'bars', 'judge', 'match', 'order', 'steps'];
export const isWidgetType = t => WIDGET_TYPES.includes(t);

// ---------------------------------------------------------------- 精确数
// 接受 3、-2、0.5、"1/3"、"-3/2"、"2.25"；返回 Fraction
export function fr(v) {
  if (M.isFraction(v)) return v;
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) throw new Error(`不是有限数：${v}`);
    return Number.isInteger(v) ? M.fraction(v) : M.fraction(String(v));
  }
  const s = String(v ?? '').trim().replace(/[−–—]/g, '-').replace(/\s+/g, '').replace(/^\+/, '');
  if (!/^-?(\d+\/\d+|\d+(\.\d+)?|\.\d+)$/.test(s)) throw new Error(`看不懂的数：${v}`);
  return M.fraction(s);
}
export const fkey = v => fr(v).toFraction();
// 输出到答案 JSON：整数用 number，非整数用 "p/q" 字符串（保证精确）
export function fout(v) { const s = fr(v).toFraction(); return s.includes('/') ? s : Number(s); }
export const fnum = v => (typeof v === 'number' ? v : Number(fr(v).valueOf()));
const feq = (a, b) => fr(a).equals(fr(b));

// ---------------------------------------------------------------- 网格 grid
const pt = a => [fr(a[0]), fr(a[1])];
const pkey = p => `${p[0].toFraction()},${p[1].toFraction()}`;
const peq = (a, b) => a[0].equals(b[0]) && a[1].equals(b[1]);
const cross = (o, a, b) => a[0].sub(o[0]).mul(b[1].sub(o[1])).sub(a[1].sub(o[1]).mul(b[0].sub(o[0])));
const dot = (o, a, b) => a[0].sub(o[0]).mul(b[0].sub(o[0])).add(a[1].sub(o[1]).mul(b[1].sub(o[1])));

export function namedPoints(q) {
  const m = {};
  for (const p of q.given?.points || []) if (p.name) m[p.name] = pt(p.at);
  for (const p of q.snap || []) if (p.name) m[p.name] = pt(p.at);
  return m;
}
function resolve(p, names) {
  if (typeof p === 'string') { if (!names[p]) throw new Error(`没有名为 ${p} 的点`); return names[p]; }
  return pt(p);
}
const specsOf = q => (Array.isArray(q.answer) ? q.answer : [q.answer]).filter(Boolean);

// 题目允许的工具：q.tools，或由答案类型推出
export function gridTools(q) {
  if (Array.isArray(q.tools) && q.tools.length) return q.tools;
  const t = new Set();
  for (const s of specsOf(q)) t.add({ points: 'point', plot: 'point', shape: 'polygon', segment: 'segment', line: 'line', ray: 'ray' }[s.kind] || 'point');
  return [...t];
}

export function gridConfig(q) {
  const g = q.grid || {};
  const [xmin, xmax] = (g.x || [0, 10]).map(fr), [ymin, ymax] = (g.y || [0, 8]).map(fr);
  const step = fr(g.step ?? 1);
  const nx = Number(xmax.sub(xmin).div(step).valueOf()), ny = Number(ymax.sub(ymin).div(step).valueOf());
  if (!Number.isInteger(nx) || !Number.isInteger(ny) || nx <= 0 || ny <= 0) throw new Error('grid 的范围必须是 step 的整数倍');
  const names = namedPoints(q);
  const snaps = [];
  for (const p of q.given?.points || []) snaps.push({ name: p.name, at: pt(p.at).map(fout), given: true });
  for (const p of q.snap || []) snaps.push({ name: p.name, at: pt(p.at).map(fout), hidden: !!p.hidden });
  const plot = specsOf(q).find(s => s.kind === 'plot');
  return { xmin, xmax, ymin, ymax, step, nx, ny, axes: g.axes ?? false, labels: g.labels ?? (g.axes ?? false), snaps, names, tools: gridTools(q), plot };
}

function normGrid(v) {
  const L = k => (Array.isArray(v?.[k]) ? v[k] : []);
  return {
    points: L('points').map(pt),
    segments: L('segments').map(s => s.map(pt)),
    lines: L('lines').map(s => s.map(pt)),
    rays: L('rays').map(s => s.map(pt)),
    polygons: L('polygons').map(p => p.map(pt)),
  };
}
function sameKeys(a, b) {
  const A = [...new Set(a)].sort(), B = [...new Set(b)].sort();
  return a.length === A.length && A.length === B.length && A.every((x, i) => x === B[i]);
}
// 去掉重复点和共线的中间点，得到真正的顶点序列
function simplifyPoly(P) {
  let a = P.filter((p, i) => !peq(p, P[(i + 1) % P.length]));
  let changed = true;
  while (changed && a.length > 3) {
    changed = false;
    for (let i = 0; i < a.length; i++) {
      const p = a[(i - 1 + a.length) % a.length], c = a[i], n = a[(i + 1) % a.length];
      if (cross(p, c, n).equals(0)) { a.splice(i, 1); changed = true; break; }
    }
  }
  return a;
}
// 顶点相同、相邻关系相同（起点任意、方向任意）
function cyclicEq(a, b) {
  a = simplifyPoly(a); b = simplifyPoly(b);
  const n = a.length;
  if (n !== b.length || n < 3) return false;
  const ka = a.map(pkey), kb = b.map(pkey);
  for (let s = 0; s < n; s++) for (const d of [1, -1]) {
    if (ka.every((k, i) => k === kb[((s + d * i) % n + n) % n])) return true;
  }
  return false;
}
const onLine = (p, q, x) => cross(p, q, x).equals(0);
const segKey = s => [pkey(s[0]), pkey(s[1])].sort().join('|');
function bijection(student, target, match) {
  if (student.length !== target.length) return false;
  const used = new Set();
  return target.every(t => { const j = student.findIndex((s, k) => !used.has(k) && match(s, t)); if (j < 0) return false; used.add(j); return true; });
}

// 点 (x,y) 是否在 y=f(x) 上：先精确分数计算，算不了（如含根号）再用浮点
export function onCurve(f, x, y) {
  const fx = String(f).replace(/^\s*y\s*=/, '');
  try {
    const r = M.evaluate(fx, { x: fr(x) });
    if (M.isFraction(r)) return r.equals(fr(y));
  } catch { /* 用浮点再算 */ }
  try {
    const r = Number(NUM.evaluate(fx, { x: fnum(x) }));
    return Number.isFinite(r) && Math.abs(r - fnum(y)) <= 1e-9 * Math.max(1, Math.abs(r));
  } catch { return false; }
}
// 浮点求值（只用于画图）
export function evalF(f, x) {
  try { const r = Number(NUM.evaluate(String(f).replace(/^\s*y\s*=/, ''), { x })); return Number.isFinite(r) ? r : NaN; } catch { return NaN; }
}

const CAT = { points: ['points', 'plot'], segments: ['segment'], lines: ['line'], rays: ['ray'], polygons: ['shape'] };

function checkGrid(q, value) {
  const v = normGrid(value), names = namedPoints(q), specs = specsOf(q);
  if (!specs.length) return false;
  for (const s of specs) {
    if (s.kind === 'points') {
      if (!sameKeys(v.points.map(pkey), s.points.map(p => pkey(resolve(p, names))))) return false;
    } else if (s.kind === 'plot') {
      const pts = v.points;
      if (pts.length < (s.min ?? 3)) return false;
      const xs = pts.map(p => p[0].toFraction());
      if (new Set(xs).size !== xs.length) return false;
      if (!pts.every(p => onCurve(s.f, p[0], p[1]))) return false;
      if (!(s.mustX || []).every(x => xs.includes(fkey(x)))) return false;
    } else if (s.kind === 'shape') {
      const shapes = (s.shapes || [s.vertices]).map(sh => sh.map(p => resolve(p, names)));
      if (!bijection(v.polygons, shapes, cyclicEq)) return false;
    } else if (s.kind === 'segment') {
      const segs = s.segments.map(sg => sg.map(p => resolve(p, names)));
      if (!sameKeys(v.segments.map(segKey), segs.map(segKey))) return false;
    } else if (s.kind === 'line') {
      const lines = s.lines.map(l => l.map(p => resolve(p, names)));
      if (!bijection(v.lines, lines, (a, t) => !peq(a[0], a[1]) && onLine(t[0], t[1], a[0]) && onLine(t[0], t[1], a[1]))) return false;
    } else if (s.kind === 'ray') {
      const rays = s.rays.map(l => l.map(p => resolve(p, names)));
      if (!bijection(v.rays, rays, (a, t) => peq(a[0], t[0]) && !peq(a[0], a[1]) && onLine(t[0], t[1], a[1]) && dot(t[0], t[1], a[1]).compare(0) > 0)) return false;
    } else return false;
  }
  // 没被任何要求用到的那类对象，学生不能多画
  const used = new Set(specs.map(s => s.kind));
  for (const [cat, kinds] of Object.entries(CAT)) if (!kinds.some(k => used.has(k)) && v[cat].length) return false;
  return true;
}

function solveGrid(q) {
  const names = namedPoints(q), out = { points: [], segments: [], lines: [], rays: [], polygons: [] };
  const P = p => resolve(p, names).map(fout);
  for (const s of specsOf(q)) {
    if (s.kind === 'points') out.points.push(...s.points.map(P));
    if (s.kind === 'shape') out.polygons.push(...(s.shapes || [s.vertices]).map(sh => sh.map(P)));
    if (s.kind === 'segment') out.segments.push(...s.segments.map(sg => sg.map(P)));
    if (s.kind === 'line') out.lines.push(...s.lines.map(sg => sg.map(P)));
    if (s.kind === 'ray') out.rays.push(...s.rays.map(sg => sg.map(P)));
    if (s.kind === 'plot') {
      const c = gridConfig(q), want = s.min ?? 3;
      const xs = [...(s.mustX || []).map(fr)];
      // 以必描点为中心，向两边依次取格点
      const center = xs.length ? xs[0] : c.xmin.add(c.xmax).div(2);
      const lattice = [];
      for (let i = 0; i <= c.nx; i++) lattice.push(c.xmin.add(c.step.mul(i)));
      lattice.sort((a, b) => Math.abs(a.sub(center).valueOf()) - Math.abs(b.sub(center).valueOf()));
      for (const x of lattice) if (!xs.some(z => z.equals(x))) xs.push(x);
      for (const x of xs) {
        if (out.points.length >= want && !(s.mustX || []).some(m => fr(m).equals(x))) continue;
        let y; try { y = M.evaluate(String(s.f).replace(/^\s*y\s*=/, ''), { x }); } catch { continue; }
        if (!M.isFraction(y) || y.compare(c.ymin) < 0 || y.compare(c.ymax) > 0) continue;
        const k = y.sub(c.ymin).div(c.step);
        if (!k.equals(k.floor())) continue;
        out.points.push([fout(x), fout(y)]);
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------- 数轴 numberline
// 集合 = 若干区间 + 若干孤立点；端点 null 表示无穷
export function parseSet(src) {
  const s = String(src).replace(/\s+/g, '').replace(/[−–—]/g, '-').replace(/∞/g, 'inf')
    .replace(/（/g, '(').replace(/）/g, ')').replace(/，/g, ',').replace(/【/g, '[').replace(/】/g, ']');
  const out = { ivs: [], pts: [] };
  if (s === '∅' || s === '' || s === '{}') return out;
  if (s === 'R' || s === 'ℝ') { out.ivs.push({ lo: null, hi: null, loC: false, hiC: false }); return out; }
  for (const piece of s.split(/∪|U/)) {
    if (/^\{.*\}$/.test(piece)) { piece.slice(1, -1).split(',').filter(Boolean).forEach(x => out.pts.push(fr(x))); continue; }
    const m = piece.match(/^([(\[])([^,]+),([^,]+)([)\]])$/);
    if (!m) throw new Error(`看不懂的区间：${piece}`);
    const lo = /^-inf$/.test(m[2]) ? null : fr(m[2]);
    const hi = /^\+?inf$/.test(m[3]) ? null : fr(m[3]);
    out.ivs.push({ lo, hi, loC: m[1] === '[' && lo !== null, hiC: m[4] === ']' && hi !== null });
  }
  return out;
}
function inSet(S, x) {
  if (S.pts.some(p => p.equals(x))) return true;
  return S.ivs.some(({ lo, hi, loC, hiC }) =>
    (lo === null || (loC ? x.compare(lo) >= 0 : x.compare(lo) > 0)) &&
    (hi === null || (hiC ? x.compare(hi) <= 0 : x.compare(hi) < 0)));
}
function boundary(S) {
  const m = new Map();
  for (const iv of S.ivs) for (const e of [iv.lo, iv.hi]) if (e !== null) m.set(e.toFraction(), e);
  for (const p of S.pts) m.set(p.toFraction(), p);
  return [...m.values()].sort((a, b) => a.compare(b));
}
// 两个集合是否相同：在所有端点和端点之间各取一个样本点比较
export function setsEqual(A, B) {
  const bs = boundary({ ivs: [...A.ivs, ...B.ivs], pts: [...A.pts, ...B.pts] });
  if (!bs.length) return inSet(A, M.fraction(0)) === inSet(B, M.fraction(0));
  const xs = [bs[0].sub(1)];
  bs.forEach((b, i) => { xs.push(b); if (i + 1 < bs.length) xs.push(b.add(bs[i + 1]).div(2)); });
  xs.push(bs[bs.length - 1].add(1));
  return xs.every(x => inSet(A, x) === inSet(B, x));
}
// 学生在数轴上画的：dots 实心/空心点，shade 涂色段（相邻两点之间或射向无穷）
export function numberlineSet(value) {
  const dots = Array.isArray(value?.dots) ? value.dots : [];
  const shade = Array.isArray(value?.shade) ? value.shade : [];
  return {
    ivs: shade.map(([a, b]) => ({ lo: a == null ? null : fr(a), hi: b == null ? null : fr(b), loC: false, hiC: false })),
    pts: dots.filter(d => !d.open).map(d => fr(d.x)),
  };
}
export function numberlineConfig(q) {
  const [lo, hi] = (q.range || [-5, 5]).map(fr), step = fr(q.step ?? 1);
  const n = Number(hi.sub(lo).div(step).valueOf());
  if (!Number.isInteger(n) || n <= 0) throw new Error('numberline 的 range 必须是 step 的整数倍');
  const ticks = []; for (let i = 0; i <= n; i++) ticks.push(fout(lo.add(step.mul(i))));
  const labelStep = fr(q.labelStep ?? (step.compare(1) < 0 ? 1 : step));
  return { lo, hi, step, ticks, labelStep };
}
function checkNumberline(q, value) {
  const A = parseSet(q.answer), S = numberlineSet(value);
  if (!setsEqual(A, S)) return false;
  // 点必须正好画在端点上（不多不少）
  const dots = (value?.dots || []).map(d => fkey(d.x));
  return sameKeys(dots, boundary(A).map(b => b.toFraction()));
}
function solveNumberline(q) {
  const A = parseSet(q.answer), bs = boundary(A);
  const dots = bs.map(b => ({ x: fout(b), open: !inSet(A, b) }));
  const shade = [];
  const edges = [null, ...bs, null];
  for (let i = 0; i + 1 < edges.length; i++) {
    const a = edges[i], b = edges[i + 1];
    if (a === null && b === null) continue;
    const mid = a === null ? b.sub(1) : b === null ? a.add(1) : a.add(b).div(2);
    if (inSet(A, mid)) shade.push([a === null ? null : fout(a), b === null ? null : fout(b)]);
  }
  return { dots, shade };
}

// ---------------------------------------------------------------- 竖式 vertical
// 排版：rows 从上到下；每行 kind = given（题目给出的数字）/ input（学生填）/ line（横线）
// input 行：cols 是可填的列，expect 是每格应填的数字（'' 表示应空着），opt 表示该格写 0 或空都算对（小数末尾的 0）
const OPS = { '+': '+', '-': '-', '−': '-', '*': '*', '×': '*', 'x': '*', '/': '/', '÷': '/' };
const rightAlign = (str, cols) => { const e = cols.map(() => ''); const d = str.split(''); for (let k = 0; k < d.length; k++) e[cols.length - d.length + k] = d[k]; return e; };

export function verticalLayout(q) {
  const op = OPS[q.op];
  const A = String(q.a).trim(), B = String(q.b).trim();
  if (op === '+' || op === '-') return addSubLayout(op, A, B);
  if (op === '*') return mulLayout(A, B);
  if (op === '/') return divLayout(A, B);
  throw new Error(`不支持的运算：${q.op}`);
}
function splitDec(s) {
  const m = s.match(/^(\d+)(?:\.(\d+))?$/);
  if (!m) throw new Error(`竖式只支持非负整数或小数：${s}`);
  return [m[1].replace(/^0+(?=\d)/, ''), m[2] || ''];
}
function addSubLayout(op, A, B) {
  const [ai, af] = splitDec(A), [bi, bf] = splitDec(B);
  const dp = Math.max(af.length, bf.length);
  const X = BigInt(ai + af.padEnd(dp, '0')), Y = BigInt(bi + bf.padEnd(dp, '0'));
  const R = op === '+' ? X + Y : X - Y;
  if (R < 0n) throw new Error('减法竖式要求被减数不小于减数');
  const rs = R.toString().padStart(dp + 1, '0');
  const ri = rs.slice(0, rs.length - dp), rf = rs.slice(rs.length - dp);
  // 加法多留一位给进位，不让格子数泄露答案位数
  const I = op === '+' ? Math.max(ai.length, bi.length) + 1 : Math.max(ai.length, bi.length, ri.length);
  const W = dp ? I + 2 + dp : I + 1;
  const intCols = Array.from({ length: I }, (_, k) => 1 + k);
  const fracCols = Array.from({ length: dp }, (_, k) => I + 2 + k);
  const numCells = (i, f) => {
    const cells = i.split('').map((ch, k) => ({ c: 1 + I - i.length + k, ch }));
    if (f) { cells.push({ c: I + 1, ch: '.' }); f.split('').forEach((ch, k) => cells.push({ c: I + 2 + k, ch })); }
    return cells;
  };
  const expect = [...rightAlign(ri, intCols), ...rf.split('')];
  const opt = expect.map(() => false);
  for (let k = dp - 1; k >= 0 && rf[k] === '0'; k--) opt[I + k] = true;
  return {
    op, W,
    rows: [
      { id: 'a', kind: 'given', cells: numCells(ai, af) },
      { id: 'b', kind: 'given', cells: [{ c: 0, ch: op === '+' ? '+' : '−' }, ...numCells(bi, bf)] },
      { id: 'l1', kind: 'line', from: 0, to: W - 1 },
      { id: 'r', kind: 'input', role: 'result', dir: 'rtl', cols: [...intCols, ...fracCols], expect, opt, fixed: dp ? [{ c: I + 1, ch: '.' }] : [] },
    ],
  };
}
function mulLayout(A, B) {
  if (!/^\d+$/.test(A) || !/^\d+$/.test(B)) throw new Error('乘法竖式目前只支持整数');
  const a = BigInt(A), b = BigInt(B);
  const bd = B.split('').reverse().map(Number);
  const nz = bd.filter(d => d > 0).length;
  const partials = nz > 1 ? bd.map((d, i) => ({ i, s: (a * BigInt(d)).toString(), d })).filter(p => p.d > 0) : [];
  const rs = (a * b).toString();
  // 积最多 A.length+B.length 位，按最多位留格，不让格子数泄露答案位数
  const W = 1 + Math.max(A.length + B.length, rs.length, ...partials.map(p => p.s.length + p.i));
  const right = (str, shift = 0) => str.split('').map((ch, k) => ({ c: W - 1 - shift - (str.length - 1 - k), ch }));
  const range = (from, to) => Array.from({ length: to - from + 1 }, (_, k) => from + k);
  const rows = [
    { id: 'a', kind: 'given', cells: right(A) },
    { id: 'b', kind: 'given', cells: [{ c: 0, ch: '×' }, ...right(B)] },
    { id: 'l1', kind: 'line', from: 0, to: W - 1 },
  ];
  partials.forEach((p, n) => {
    const cols = range(1, W - 1 - p.i);
    rows.push({ id: `p${n + 1}`, kind: 'input', role: 'partial', dir: 'rtl', cols, expect: rightAlign(p.s, cols) });
  });
  if (partials.length) rows.push({ id: 'l2', kind: 'line', from: 0, to: W - 1 });
  const cols = range(1, W - 1);
  rows.push({ id: 'r', kind: 'input', role: 'result', dir: 'rtl', cols, expect: rightAlign(rs, cols) });
  return { op: '*', W, rows };
}
function divLayout(A, B) {
  if (!/^\d+$/.test(A) || !/^[1-9]\d*$/.test(B)) throw new Error('除法竖式目前只支持整数（除数不为 0）');
  const a = BigInt(A), b = BigInt(B);
  if (a < b) throw new Error('除法竖式要求被除数不小于除数');
  const L = B.length, n = A.length, first = L + 1, W = L + 1 + n;
  const range = (from, to) => Array.from({ length: to - from + 1 }, (_, k) => from + k);
  const qCols = range(first, W - 1);
  const rows = [
    { id: 'q', kind: 'input', role: 'result', dir: 'ltr', cols: qCols, expect: rightAlign((a / b).toString(), qCols) },
    { id: 'd', kind: 'given', bracket: L, bar: [first, W - 1], cells: [...B.split('').map((ch, k) => ({ c: k, ch })), ...A.split('').map((ch, k) => ({ c: first + k, ch }))] },
  ];
  let cur = 0n, started = false, steps = 0;
  for (let j = 0; j < n; j++) {
    cur = cur * 10n + BigInt(A[j]);
    if (!started && cur < b) continue;
    started = true;
    const qd = cur / b;
    if (qd === 0n) continue;
    const cols = range(first, first + j);
    if (steps > 0) rows.push({ id: `m${steps}`, kind: 'input', role: 'partial', dir: 'ltr', cols, expect: rightAlign(cur.toString(), cols) });
    steps++;
    rows.push({ id: `p${steps}`, kind: 'input', role: 'partial', dir: 'rtl', cols, expect: rightAlign((qd * b).toString(), cols) });
    rows.push({ id: `l${steps}`, kind: 'line', from: first, to: first + j });
    cur -= qd * b;
  }
  // 最后一行：余数（向下落完剩下的数位后）
  const cols = range(first, W - 1);
  rows.push({ id: 'rem', kind: 'input', role: 'result', dir: 'ltr', cols, expect: rightAlign(cur.toString(), cols) });
  return { op: '/', W, rows, quotient: (a / b).toString(), remainder: cur.toString() };
}
export function verticalRequired(q) {
  const op = OPS[q.op];
  return q.require || (op === '+' || op === '-' ? ['result'] : ['partial', 'result']);
}
// 每个需要判的格子对不对：{ 行id: [true/false…] }
export function markVertical(q, value) {
  const L = verticalLayout(q), req = verticalRequired(q), out = {};
  for (const row of L.rows) {
    if (row.kind !== 'input' || !req.includes(row.role)) continue;
    const got = Array.isArray(value?.[row.id]) ? value[row.id] : [];
    out[row.id] = row.expect.map((e, k) => {
      const g = String(got[k] ?? '');
      return g === e || (!!row.opt?.[k] && (g === '' || g === '0'));
    });
  }
  return out;
}
function checkVertical(q, value) {
  return Object.values(markVertical(q, value)).every(r => r.every(Boolean));
}
function solveVertical(q) {
  const out = {};
  for (const row of verticalLayout(q).rows) if (row.kind === 'input') out[row.id] = row.expect.slice();
  return out;
}

// ---------------------------------------------------------------- 统计图 bars
export function barsMissing(q) { return (q.values || []).map((v, i) => (v == null ? i : -1)).filter(i => i >= 0); }
function checkBars(q, value) {
  if (!Array.isArray(value)) return false;
  return barsMissing(q).every(i => value[i] != null && value[i] !== '' && feq(value[i], q.answer[i]));
}
const solveBars = q => q.values.map((v, i) => (v == null ? fout(q.answer[i]) : v));

// ---------------------------------------------------------------- 判断 judge
const asList = v => (Array.isArray(v) ? v : [v]);
function checkJudge(q, value) {
  const a = asList(q.answer), v = asList(value);
  return a.length === v.length && a.every((x, i) => v[i] === x);
}

// ---------------------------------------------------------------- 连线 match
function checkMatch(q, value) {
  if (!Array.isArray(value) || value.length !== q.left.length) return false;
  return q.answer.every((x, i) => (x == null ? value[i] == null : value[i] === x));
}

// ---------------------------------------------------------------- 排序 order
export function orderSeqOk(q, seq) {
  if (!Array.isArray(seq)) return false;
  if (q.constraints) {
    if (!sameKeys(seq.map(String), q.answer.map(String))) return false;
    return q.constraints.every(([a, b]) => seq.indexOf(a) < seq.indexOf(b));
  }
  return [q.answer, ...(q.alternatives || [])].some(o => o.length === seq.length && o.every((x, i) => x === seq[i]));
}
export function reasonOk(q, i, picked) {
  const r = q.reasons?.answer?.[i];
  if (r == null) return true;
  return (Array.isArray(r) ? r : [r]).includes(picked);
}
function checkOrder(q, value) {
  const seq = value?.seq;
  if (!orderSeqOk(q, seq)) return false;
  if (!q.reasons) return true;
  return seq.every(i => reasonOk(q, i, value?.reasons?.[i] ?? null));
}
function solveOrder(q) {
  const reasons = q.steps.map((_, i) => { const r = q.reasons?.answer?.[i]; return r == null ? null : Array.isArray(r) ? r[0] : r; });
  return q.reasons ? { seq: q.answer.slice(), reasons } : { seq: q.answer.slice() };
}

// ---------------------------------------------------------------- 多问解答题 steps
export function checkPart(p, v) {
  if (p.type === 'self') return v === true; // 证明、说明类小问：学生写完对照解析自己判
  if (isWidgetType(p.type)) return checkWidget(p, v);
  if (v == null || (p.type !== 'choice' && !String(v).trim())) return false;
  return checkAnswer(p, v);
}
export function checkParts(q, value) {
  return (q.parts || []).map((p, i) => { try { return !!checkPart(p, Array.isArray(value) ? value[i] : undefined); } catch { return false; } });
}

// ---------------------------------------------------------------- 总入口
const CHECK = { grid: checkGrid, numberline: checkNumberline, vertical: checkVertical, bars: checkBars, judge: checkJudge, match: checkMatch, order: checkOrder,
  steps: (q, v) => { const r = checkParts(q, v); return r.length > 0 && r.every(Boolean); } };

export function checkWidget(q, value) {
  const f = CHECK[q?.type];
  if (!f) return false;
  try { return !!f(q, value); } catch { return false; }
}

// 标准答案对应的“作答值”（用来在同一个控件上展示正确答案，也用来自检题目）
export function solutionValue(q) {
  switch (q.type) {
    case 'grid': return solveGrid(q);
    case 'numberline': return solveNumberline(q);
    case 'vertical': return solveVertical(q);
    case 'bars': return solveBars(q);
    case 'judge': return q.answer;
    case 'match': return q.answer.slice();
    case 'order': return solveOrder(q);
    case 'steps': return q.parts.map(p => (p.type === 'self' ? true : isWidgetType(p.type) ? solutionValue(p) : p.type === 'choice' ? p.answer : String(p.answer)));
    default: throw new Error(`未知题型 ${q.type}`);
  }
}

// 题目自检：返回问题列表（空数组 = 没问题）
export function validateWidget(q) {
  const errs = [];
  try {
    if (!isWidgetType(q.type)) return [`未知题型 ${q.type}`];
    if (q.type === 'grid') gridConfig(q);
    if (q.type === 'numberline') numberlineConfig(q);
    if (q.type === 'match' && q.answer.length !== q.left.length) errs.push('match 的 answer 长度要等于 left 的长度');
    if (q.type === 'bars' && q.answer.length !== q.categories.length) errs.push('bars 的 answer 长度要等于 categories 的长度');
    if (q.type === 'steps') q.parts.forEach((p, i) => { if (isWidgetType(p.type)) validateWidget(p).forEach(e => errs.push(`第 ${i + 1} 问：${e}`)); });
    const s = solutionValue(q);
    if (!checkWidget(q, s)) errs.push('用标准答案作答，判题却不通过（答案或参数有误）');
  } catch (e) { errs.push(e.message); }
  return errs;
}

// —— 初中写法的解集：x≥-2、-1<x≤3、x<-1 或 x>2、m>-6 且 m≠-4、全体实数 ——
const CMP = { '=': c => c === 0, '<': c => c < 0, '>': c => c > 0, '≤': c => c <= 0, '≥': c => c >= 0, '≠': c => c !== 0 };
function cleanIneq(src) {
  return String(src ?? '').normalize('NFKC').replace(/\s+/g, '').replace(/[−–—]/g, '-')
    .replace(/>=|⩾|≧/g, '≥').replace(/<=|⩽|≦/g, '≤').replace(/!=/g, '≠')
    .replace(/[,，;；]|并且|and/g, '且').replace(/或者|or/g, '或').replace(/。$/, '');
}
function chain(atom, nums) {
  const toks = atom.split(/(≤|≥|<|>|≠|=)/);
  if (toks.length < 3 || toks.length % 2 === 0) throw new Error('看不懂的不等式');
  const isVar = t => /^[a-z]$/.test(t);
  if (toks.filter((t, i) => i % 2 === 0 && isVar(t)).length !== 1) throw new Error('看不懂的不等式');
  const vals = toks.map((t, i) => (i % 2 ? t : isVar(t) ? null : fr(t)));
  vals.forEach((v, i) => { if (i % 2 === 0 && v) nums.push(v); });
  const cs = [];
  for (let i = 1; i < toks.length; i += 2) {
    const a = vals[i - 1], op = toks[i], b = vals[i + 1];
    cs.push(x => CMP[op]((a ?? x).compare(b ?? x)));
  }
  return x => cs.every(c => c(x));
}
export function looksLikeIneq(src) { return /[a-z≠≤≥<>⩽⩾≦≧=]|且|或|实数|无解|空集/.test(String(src ?? '').normalize('NFKC').replace(/inf/g, '')); }
export function ineqSetEqual(src, S) {
  const s = cleanIneq(src);
  const nums = [];
  let pred;
  if (/^(全体实数|一切实数|任意实数|任何实数|R|ℝ)$/.test(s)) pred = () => true;
  else if (/^(无解|空集|∅)$/.test(s)) pred = () => false;
  else {
    const alts = s.split('或').map(alt => alt.split('且').map(a => chain(a, nums)));
    pred = x => alts.some(conj => conj.every(c => c(x)));
  }
  const m = new Map();
  for (const b of [...boundary(S), ...nums]) m.set(b.toFraction(), b);
  const bs = [...m.values()].sort((a, b) => a.compare(b));
  const xs = bs.length ? [bs[0].sub(1)] : [M.fraction(0)];
  bs.forEach((b, i) => { xs.push(b); if (i + 1 < bs.length) xs.push(b.add(bs[i + 1]).div(2)); });
  if (bs.length) xs.push(bs[bs.length - 1].add(1));
  return xs.every(x => inSet(S, x) === pred(x));
}
// 区间答案 → 初中写法（显示标准答案用）
export function setToIneq(S, v = 'x') {
  const f = x => x.toFraction();
  const ivs = [...S.ivs].sort((a, b) => (a.lo === null ? -1 : b.lo === null ? 1 : a.lo.compare(b.lo)));
  if (!ivs.length && !S.pts.length) return '无解';
  if (ivs.length === 1 && ivs[0].lo === null && ivs[0].hi === null) return '全体实数';
  const one = iv => iv.lo === null ? `${v}${iv.hiC ? '≤' : '<'}${f(iv.hi)}`
    : iv.hi === null ? `${v}${iv.loC ? '≥' : '>'}${f(iv.lo)}`
    : `${f(iv.lo)}${iv.loC ? '≤' : '<'}${v}${iv.hiC ? '≤' : '<'}${f(iv.hi)}`;
  if (ivs.length === 2 && !S.pts.length && ivs[0].hi && ivs[1].lo && ivs[0].hi.equals(ivs[1].lo) && !ivs[0].hiC && !ivs[1].loC) {
    return `${one({ lo: ivs[0].lo, hi: ivs[1].hi, loC: ivs[0].loC, hiC: ivs[1].hiC })}且${v}≠${f(ivs[0].hi)}`;
  }
  return [...ivs.map(one), ...S.pts.map(p => `${v}=${f(p)}`)].join('或');
}
