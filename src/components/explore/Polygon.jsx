'use client';
// 互动图 polygon：平行四边形、长方形、菱形、正方形、梯形的性质；多边形内角和。
// 参数：type "para"/"rect"/"rhombus"/"square"/"trap"/"free"（默认 free），n（free 时边数，默认 5），
//       show：可含 "diagonals" "angles" "sides" "sum"。拖动顶点，图形按各自的规则变化。
import { useCallback, useMemo, useRef, useState } from 'react';
import { Frame, Svg, Readout, Note, Row, Btn, Handle, useDrag, plane, K, num, clamp, fmt } from './common';

const TYPES = ['para', 'rect', 'rhombus', 'square', 'trap', 'free'];
const SHOWS = ['diagonals', 'angles', 'sides', 'sum'];
const LET = 'ABCDEFGHIJ';
const CN = ['', '', '', '三', '四', '五', '六', '七', '八', '九', '十'];
const DEG = Math.PI / 180;
const W = 340, H = 256, X0 = -0.5, X1 = 10.5, Y0 = -0.5, Y1 = 7.5;
const BX = [0, 10], BY = [0, 7];

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const addv = (a, b) => [a[0] + b[0], a[1] + b[1]];
const mul = (a, k) => [a[0] * k, a[1] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const len = a => Math.hypot(a[0], a[1]);
const dist = (a, b) => len(sub(a, b));
const rot90 = a => [-a[1], a[0]];
const snap = v => Math.round(v * 2) / 2;
const inB = p => p[0] >= BX[0] - 1e-9 && p[0] <= BX[1] + 1e-9 && p[1] >= BY[0] - 1e-9 && p[1] <= BY[1] + 1e-9;
const area2 = ps => { let s = 0; for (let i = 0; i < ps.length; i++) s += cross(ps[i], ps[(i + 1) % ps.length]); return s; };
const d1 = v => fmt(v, 1);

function initPts(type, n) {
  if (type === 'para') return [[1, 1], [7, 1], [9, 5], [3, 5]];
  if (type === 'rect') return [[1, 1], [8, 1], [8, 5], [1, 5]];
  if (type === 'rhombus') return [[1, 1], [6, 1], [9, 5], [4, 5]];
  if (type === 'square') return [[2.5, 1], [7.5, 1], [7.5, 6], [2.5, 6]];
  if (type === 'trap') return [[1, 1], [9, 1], [6.5, 5], [2, 5]];
  // free：不太规则的 n 边形，A 在左下，逆时针
  const rf = [1, 0.86, 1.08, 0.92, 1.04, 0.9, 1.06, 0.95, 1.02, 0.9], aj = [0, 9, -7, 6, -5, 8, -6, 4, -3, 5];
  const out = [];
  for (let k = 0; k < n; k++) {
    const a = (-90 - 180 / n + k * 360 / n + (n > 4 ? aj[k] : aj[k] * 0.6)) * DEG;
    const p = [5 + 4.3 * rf[k] * Math.cos(a), 3.5 + 3.1 * rf[k] * Math.sin(a)];
    out.push([clamp(snap(p[0]), 0, 10), clamp(snap(p[1]), 0, 7)]);
  }
  // 去掉重合点（理论上不会发生）
  for (let i = 0; i < out.length; i++) for (let j = 0; j < i; j++) if (dist(out[i], out[j]) < 0.4) out[i] = [clamp(out[i][0] + 0.5, 0, 10), out[i][1]];
  return out;
}

// 拖动规则：各种四边形拖一个顶点时，别的顶点怎样跟着动，保证图形还是原来那一类
function applyDrag(type, prev, i, q) {
  const n = prev.length;
  let pts = prev.map(p => p.slice());
  if (type === 'free') { pts[i] = q; }
  else if (type === 'para') {
    const a = prev[(i + 1) % 4], b = prev[(i + 3) % 4];
    pts[i] = q; pts[(i + 2) % 4] = sub(addv(a, b), q);
  } else if (type === 'rect') {
    const Y = prev[(i + 2) % 4], X = prev[i];
    if (Math.sign(q[0] - Y[0]) !== Math.sign(X[0] - Y[0]) || Math.sign(q[1] - Y[1]) !== Math.sign(X[1] - Y[1])) return prev;
    if (Math.abs(q[0] - Y[0]) < 1 || Math.abs(q[1] - Y[1]) < 1) return prev;
    pts[i] = q; pts[(i + 2) % 4] = Y.slice();
    if (i % 2 === 0) { pts[(i + 1) % 4] = [Y[0], q[1]]; pts[(i + 3) % 4] = [q[0], Y[1]]; }
    else { pts[(i + 1) % 4] = [q[0], Y[1]]; pts[(i + 3) % 4] = [Y[0], q[1]]; }
  } else if (type === 'square' || type === 'rhombus') {
    const Y = prev[(i + 2) % 4];
    const M = mul(addv(q, Y), 0.5), hv = mul(sub(q, Y), 0.5);
    if (len(hv) < 0.7) return prev;
    let half;
    if (type === 'square') half = rot90(hv);
    else {
      const q2 = Math.max(0.5, dist(prev[(i + 1) % 4], prev[(i + 3) % 4]) / 2);
      half = mul(rot90(hv), q2 / len(hv));
    }
    pts[i] = q; pts[(i + 2) % 4] = Y.slice();
    pts[(i + 1) % 4] = addv(M, half); pts[(i + 3) % 4] = sub(M, half);
  } else if (type === 'trap') {
    const [A, B, C, D] = prev;
    const u = sub(B, A), k = dot(sub(C, D), u) / dot(u, u);
    if (i === 0 || i === 1) {
      const A2 = i === 0 ? q : A, B2 = i === 1 ? q : B, u2 = sub(B2, A2);
      if (len(u2) < 1) return prev;
      const C2 = addv(D, mul(u2, k));
      pts = [A2, B2, C2, D.slice()];
    } else {
      const nn = rot90(mul(u, 1 / len(u)));
      if (i === 3) {
        const C2 = addv(C, mul(nn, dot(sub(q, C), nn)));
        const k2 = dot(sub(C2, q), u) / dot(u, u);
        if (k2 < 0.1) return prev;
        pts = [A, B, C2, q];
      } else {
        const D2 = addv(D, mul(nn, dot(sub(q, D), nn)));
        const k2 = dot(sub(q, D2), u) / dot(u, u);
        if (k2 < 0.1) return prev;
        pts = [A, B, q, D2];
      }
      if (dot(sub(pts[3], A), nn) < 0.5) return prev;
    }
  }
  if (!pts.every(inB)) return prev;
  // 不能压扁，也不能翻面（四边形保持逆时针）
  const ar = area2(pts) / 2;
  if (type !== 'free' && ar < 1) return prev;
  for (let j = 0; j < n; j++) if (dist(pts[j], pts[(j + 1) % n]) < 0.45) return prev;
  return pts;
}

function segInter(p1, p2, p3, p4) {
  const d = cross(sub(p2, p1), sub(p4, p3));
  if (Math.abs(d) < 1e-12) return null;
  const t = cross(sub(p3, p1), sub(p4, p3)) / d, s = cross(sub(p3, p1), sub(p2, p1)) / d;
  if (t <= 1e-9 || t >= 1 - 1e-9 || s <= 1e-9 || s >= 1 - 1e-9) return null;
  return addv(p1, mul(sub(p2, p1), t));
}

export default function Polygon({ p = {} }) {
  p = p && typeof p === 'object' ? p : {};
  const type = TYPES.includes(p.type) ? p.type : 'free';
  const show = useMemo(() => {
    const s = Array.isArray(p.show) ? p.show : typeof p.show === 'string' ? [p.show] : [];
    return SHOWS.filter(k => s.includes(k));
  }, [p.show]);
  const n0 = type === 'free' ? clamp(Math.round(num(p.n, 5)), 3, 10) : 4;
  const [n, setN] = useState(n0);
  const [pts, setPts] = useState(() => initPts(type, n0));
  const has = k => show.includes(k);
  const canDiag = has('diagonals') || has('sum');
  const [on, setOn] = useState(() => ({ sides: has('sides'), angles: has('angles'), sum: has('sum') }));
  // 对角线：off → fan（从 A 出发）→ all
  const [diag, setDiag] = useState(() => (has('diagonals') && show.length > 1 && !has('sum') ? 'all' : 'off'));

  const P = useMemo(() => plane(X0, X1, Y0, Y1, W, H, 16), []);
  const svgRef = useRef(null);
  const typeRef = useRef(type); typeRef.current = type;
  const onMove = useCallback((id, pt) => {
    const q = [clamp(snap(P.ix(pt.x)), BX[0], BX[1]), clamp(snap(P.iy(pt.y)), BY[0], BY[1])];
    setPts(prev => (id >= 0 && id < prev.length ? applyDrag(typeRef.current, prev, id, q) : prev));
  }, [P]);
  const drag = useDrag(svgRef, onMove);

  const N = pts.length;
  const ccw = area2(pts) >= 0;
  const S = v => [P.X(v[0]), P.Y(v[1])];
  const sides = pts.map((a, i) => dist(a, pts[(i + 1) % N]));
  const angles = pts.map((v, i) => {
    const a = sub(pts[(i + N - 1) % N], v), b = sub(pts[(i + 1) % N], v);
    let th = Math.atan2(cross(b, a), dot(b, a)); if (!ccw) th = -th;
    if (th < 0) th += 2 * Math.PI;
    return th / DEG;
  });
  const cen = mul(pts.reduce((s, v) => addv(s, v), [0, 0]), 1 / N);
  let crossing = false;
  for (let i = 0; i < N; i++) for (let j = i + 2; j < N; j++) { if (i === 0 && j === N - 1) continue; if (segInter(pts[i], pts[(i + 1) % N], pts[j], pts[(j + 1) % N])) crossing = true; }

  // 对角线
  const diagList = [];
  if (canDiag && diag !== 'off') {
    if (diag === 'fan') for (let j = 2; j <= N - 2; j++) diagList.push([0, j]);
    else for (let i = 0; i < N; i++) for (let j = i + 2; j < N; j++) if (!(i === 0 && j === N - 1)) diagList.push([i, j]);
  }
  const O = N === 4 && diag === 'all' ? segInter(pts[0], pts[2], pts[1], pts[3]) : null;

  // ---------- 读数 ----------
  const L = i => LET[i] || '?';
  const ang = i => Math.round(angles[i]);
  const eq = (a, b, tol = 0.02) => Math.abs(a - b) < tol;
  const lines = [];
  const isRect = N === 4 && angles.every(a => Math.abs(a - 90) < 0.5);
  if (crossing) lines.push('边交叉了，这不是多边形');
  if (type === 'free') {
    const sumA = angles.reduce((s, a) => s + a, 0);
    if (on.sum) {
      lines.push(`内角和 = (${N} − 2) × 180° = ${(N - 2) * 180}°`);
      if (!crossing) lines.push(`量一量：${angles.map((_, i) => '∠' + L(i)).join(' + ')} = ${Math.round(sumA)}°`);
    }
    if (diag === 'fan') lines.push(`从 A 出发 ${N - 3} 条对角线，分成 ${N - 2} 个三角形${on.sum ? `：${N - 2} × 180° = ${(N - 2) * 180}°` : ''}`);
    if (diag === 'all') lines.push(`边 ${N} 条 + 对角线 ${N * (N - 3) / 2} 条 = ${N * (N - 1) / 2} 条线`);
    if (on.sides) lines.push(`周长 = ${sides.map(d1).join(' + ')} = ${d1(sides.reduce((s, v) => s + v, 0))}`);
    if (on.angles && !on.sum && !crossing) lines.push(`${angles.map((_, i) => '∠' + L(i)).join(' + ')} = ${Math.round(sumA)}°`);
  } else {
    const [AB, BC, CD, DA] = sides;
    if (on.sum) lines.push(`内角和 = (4 − 2) × 180° = 360°：${angles.map((_, i) => '∠' + L(i)).join(' + ')} = ${Math.round(angles.reduce((s, a) => s + a, 0))}°`);
    if (type === 'para') {
      if (on.sides) lines.push(`AB = CD = ${d1(AB)}，AD = BC = ${d1(BC)}`);
      if (on.angles) lines.push(`∠A = ∠C = ${ang(0)}°，∠B = ∠D = ${ang(1)}°`);
      if (on.angles) lines.push(`∠A + ∠B = 180°`);
      if (O) lines.push(`OA = OC = ${d1(dist(O, pts[0]))}，OB = OD = ${d1(dist(O, pts[1]))}`);
      if (on.sides) lines.push(`周长 = (${d1(AB)} + ${d1(BC)}) × 2 = ${d1(2 * (AB + BC))}`);
      if (isRect) lines.push('四个角都是直角：成了长方形');
    } else if (type === 'rect') {
      if (on.sides) lines.push(`周长 = (${d1(AB)} + ${d1(BC)}) × 2 = ${d1(2 * (AB + BC))}`);
      if (on.sides && eq(AB, BC)) lines.push(`长 = 宽，成了正方形：周长 = ${d1(AB)} × 4 = ${d1(4 * AB)}`);
      else if (on.sides) lines.push(`AB = CD = ${d1(AB)}，AD = BC = ${d1(BC)}`);
      if (O) lines.push(`AC = BD = ${d1(dist(pts[0], pts[2]))}，OA = OB = OC = OD = ${d1(dist(O, pts[0]))}`);
      if (on.angles) lines.push('四个角都是 90°');
    } else if (type === 'rhombus') {
      if (on.sides) lines.push(`四条边都是 ${d1(AB)}，周长 ${d1(4 * AB)}`);
      if (O) { const p1 = dist(pts[0], pts[2]), p2 = dist(pts[1], pts[3]); lines.push(`AC ⊥ BD，S = ${d1(p1)} × ${d1(p2)} ÷ 2 = ${d1(p1 * p2 / 2)}`); }
      if (on.angles) lines.push(`∠A = ∠C = ${ang(0)}°，∠B = ∠D = ${ang(1)}°`);
      if (isRect) lines.push('四个角都是直角：成了正方形');
    } else if (type === 'square') {
      if (on.sides) lines.push(`边长 ${d1(AB)}，周长 = ${d1(AB)} × 4 = ${d1(4 * AB)}`);
      if (O) { const dg = dist(pts[0], pts[2]); lines.push(`AC = BD = ${d1(dg)}，AC ÷ AB ≈ ${fmt(dg / AB, 2)}（√2）`); }
      if (on.angles) lines.push(O ? '四个角都是 90°，对角线和边成 45°' : '四个角都是 90°');
    } else if (type === 'trap') {
      const k = CD / AB;
      if (on.sides) lines.push(`AB ∥ DC：上底 ${d1(CD)}，下底 ${d1(AB)}，腰 ${d1(DA)} 和 ${d1(BC)}`);
      if (on.angles) lines.push(`∠A + ∠D = 180°，∠B + ∠C = 180°`);
      if (O) lines.push(`AC = ${d1(dist(pts[0], pts[2]))}，BD = ${d1(dist(pts[1], pts[3]))}`);
      if (eq(k, 1, 0.01)) lines.push('上底 = 下底：两组对边都平行，成了平行四边形');
      else if (Math.abs(angles[0] - 90) < 0.5 || Math.abs(angles[1] - 90) < 0.5) lines.push('有一条腰和底垂直：直角梯形');
      else if (eq(DA, BC)) lines.push('两腰相等：等腰梯形');
    }
    const cut = diag === 'fan' ? `沿对角线 AC 剪开：分成 2 个三角形${on.sum ? '，2 × 180° = 360°' : ''}` : diag === 'all' ? '两条对角线：分成 4 个三角形' : '';
    if (cut) { if (!on.sides && !on.angles) lines.unshift(cut); else lines.push(cut); }
  }
  if (!lines.length) lines.push('拖动顶点看看');

  // ---------- 画图 ----------
  const px = S;
  const els = [];
  // 网格
  const grid = [];
  for (let x = BX[0]; x <= BX[1]; x++) grid.push(<line key={'gx' + x} x1={P.X(x)} x2={P.X(x)} y1={P.Y(BY[0])} y2={P.Y(BY[1])} stroke={K.grid} />);
  for (let y = BY[0]; y <= BY[1]; y++) grid.push(<line key={'gy' + y} y1={P.Y(y)} y2={P.Y(y)} x1={P.X(BX[0])} x2={P.X(BX[1])} stroke={K.grid} />);

  const poly = pts.map(v => px(v).join(',')).join(' ');
  // 分成三角形时给每块上色
  if (diag === 'fan' && !crossing) {
    const tints = [K.warmSoft, K.blueSoft, K.soft];
    for (let j = 1; j <= N - 2; j++) els.push(<polygon key={'tri' + j} points={[pts[0], pts[j], pts[j + 1]].map(v => px(v).join(',')).join(' ')} fill={tints[(j - 1) % 3]} />);
  }

  // 等长记号和平行记号（特殊四边形）
  const marks = [];
  if (on.sides && type !== 'free') {
    const groups = [];
    sides.forEach((s, i) => { let g = groups.find(g => Math.abs(g.v - s) < 0.02); if (!g) { g = { v: s, idx: [] }; groups.push(g); } g.idx.push(i); });
    let t = 0;
    groups.forEach(g => {
      if (g.idx.length < 2) return; t++;
      g.idx.forEach(i => {
        const a = px(pts[i]), b = px(pts[(i + 1) % N]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const d = sub(b, a), u = mul(d, 1 / (len(d) || 1)), nn = rot90(u);
        for (let k = 0; k < t; k++) {
          const off = (k - (t - 1) / 2) * 5, c = addv(m, mul(u, off));
          marks.push(<line key={`tk${i}-${k}`} x1={c[0] - nn[0] * 6} y1={c[1] - nn[1] * 6} x2={c[0] + nn[0] * 6} y2={c[1] + nn[1] * 6} stroke={K.acc} strokeWidth="2" />);
        }
      });
    });
    // 平行：AB∥DC 一个箭头，AD∥BC 两个箭头
    const par = (i, j) => Math.abs(cross(sub(pts[(i + 1) % N], pts[i]), sub(pts[(j + 1) % N], pts[j]))) < 1e-6;
    const pairs = [[0, 2, 1], [1, 3, 2]];
    pairs.forEach(([i, j, cnt]) => {
      if (!par(i, j)) return;
      [i, j].forEach(e => {
        const a = px(pts[e]), b = px(pts[(e + 1) % N]);
        const dirIdx = e === i ? 1 : -1; // 两条对边方向相反，箭头要同向
        const d = mul(sub(b, a), dirIdx), u = mul(d, 1 / (len(d) || 1)), nn = rot90(u);
        for (let k = 0; k < cnt; k++) {
          const c = addv(addv(a, mul(sub(b, a), 0.3)), mul(u, k * 7));
          marks.push(<polyline key={`pa${e}-${k}`} points={`${c[0] - u[0] * 5 + nn[0] * 4},${c[1] - u[1] * 5 + nn[1] * 4} ${c[0]},${c[1]} ${c[0] - u[0] * 5 - nn[0] * 4},${c[1] - u[1] * 5 - nn[1] * 4}`} fill="none" stroke={K.acc} strokeWidth="1.8" />);
        }
      });
    });
  }

  // 角
  const angEls = [];
  if (on.angles || on.sum) {
    pts.forEach((v, i) => {
      const a = sub(pts[(i + N - 1) % N], v), b = sub(pts[(i + 1) % N], v);
      const th = angles[i] * DEG;
      const sa = px(a.map((x, k) => x + v[k])), sb = px(b.map((x, k) => x + v[k])), sv = px(v);
      const la = dist(sa, sv), lb = dist(sb, sv);
      const r = Math.max(14, Math.min(22, 0.32 * Math.min(la, lb)));
      const b0 = Math.atan2(b[1], b[0]), dir = ccw ? 1 : -1;
      if (Math.abs(angles[i] - 90) < 0.5) {
        const ua = mul(a, 1 / len(a)), ub = mul(b, 1 / len(b)), s = 11 / P.sx;
        const q1 = addv(v, mul(ub, s)), q2 = addv(addv(v, mul(ub, s)), mul(ua, s)), q3 = addv(v, mul(ua, s));
        angEls.push(<polyline key={'ra' + i} points={[q1, q2, q3].map(q => px(q).join(',')).join(' ')} fill="none" stroke={K.warm} strokeWidth="1.6" />);
      } else {
        const ptsArc = [];
        for (let k = 0; k <= 20; k++) { const t = b0 + dir * th * k / 20; ptsArc.push([sv[0] + r * Math.cos(t), sv[1] - r * Math.sin(t)]); }
        angEls.push(<polyline key={'arc' + i} points={ptsArc.map(q => q.join(',')).join(' ')} fill="none" stroke={K.warm} strokeWidth="1.6" />);
      }
      const mid = b0 + dir * th / 2, rt = r + 13;
      angEls.push(<text key={'at' + i} x={sv[0] + rt * Math.cos(mid)} y={sv[1] - rt * Math.sin(mid) + 4} fontSize="11.5" fill={K.warm} textAnchor="middle" fontWeight="600">{ang(i)}°</text>);
    });
  }

  // 边长
  const sideEls = [];
  if (on.sides) {
    pts.forEach((a, i) => {
      const b = pts[(i + 1) % N], m = mul(addv(a, b), 0.5);
      const d = sub(b, a), u = mul(d, 1 / (len(d) || 1));
      const out = ccw ? [u[1], -u[0]] : [-u[1], u[0]];
      const q = px(addv(m, mul(out, 0.55)));
      sideEls.push(<text key={'sl' + i} x={q[0]} y={q[1] + 4} fontSize="12" fill={K.ink} textAnchor="middle">{d1(sides[i])}</text>);
    });
  }

  // 顶点字母
  const labEls = pts.map((v, i) => {
    let d = sub(v, cen); const l = len(d) || 1; d = mul(d, 1 / l);
    const q = px(v);
    return <text key={'lb' + i} x={q[0] + d[0] * 17} y={q[1] - d[1] * 17 + 5} fontSize="14" fill={K.ink} fontWeight="600" textAnchor="middle">{L(i)}</text>;
  });

  const diagEls = diagList.map(([i, j]) => { const a = px(pts[i]), b = px(pts[j]); return <line key={`dg${i}-${j}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={K.blue} strokeWidth="2" strokeDasharray={diag === 'all' && N > 4 ? '0' : '6 4'} />; });
  const oEls = [];
  if (O) {
    const q = px(O);
    oEls.push(<circle key="o" cx={q[0]} cy={q[1]} r="3.2" fill={K.blue} />);
    oEls.push(<text key="ot" x={q[0] + 7} y={q[1] + 15} fontSize="13" fill={K.blue} fontWeight="600">O</text>);
    const u1 = sub(pts[2], pts[0]), u2 = sub(pts[3], pts[1]);
    if (Math.abs(dot(u1, u2)) < 1e-6) {
      const a = mul(u1, 1 / len(u1)), b = mul(u2, 1 / len(u2)), s = 9 / P.sx;
      const q1 = addv(O, mul(a, s)), q2 = addv(addv(O, mul(a, s)), mul(b, s)), q3 = addv(O, mul(b, s));
      oEls.push(<polyline key="operp" points={[q1, q2, q3].map(z => px(z).join(',')).join(' ')} fill="none" stroke={K.blue} strokeWidth="1.5" />);
    }
  }

  const changeN = d => {
    const m = clamp(n + d, 3, 10); if (m === n) return;
    setN(m); setPts(initPts('free', m));
  };
  const diagLabel = has('diagonals') ? (diag === 'fan' ? '对角线：从 A 出发' : diag === 'all' ? '对角线：全部' : '对角线') : '分成三角形';
  const nextDiag = () => setDiag(d => {
    if (!has('diagonals')) return d === 'off' ? 'fan' : 'off';
    if (N === 3) return 'off';
    return d === 'off' ? 'fan' : d === 'fan' ? 'all' : 'off';
  });
  const shown = lines.filter(Boolean);

  return (
    <Frame>
      <Svg w={W} h={H} svgRef={svgRef}>
        <g>{grid}</g>
        {els}
        <polygon points={poly} fill={diag === 'fan' ? 'none' : K.soft} fillOpacity={diag === 'fan' ? 0 : 0.85} stroke={crossing ? K.bad : K.acc} strokeWidth="2.5" strokeLinejoin="round" />
        {diagEls}
        {oEls}
        {marks}
        {angEls}
        {sideEls}
        {labEls}
        {pts.map((v, i) => <Handle key={'h' + i} x={P.X(v[0])} y={P.Y(v[1])} r={6} onPointerDown={drag(i)} />)}
      </Svg>
      <Readout>{shown[0]}</Readout>
      {shown.slice(1, 3).map((t, i) => <Note key={i}>{t}</Note>)}
      <Row>
        {show.includes('sides') && <Btn on={on.sides} onClick={() => setOn(o => ({ ...o, sides: !o.sides }))}>边</Btn>}
        {show.includes('angles') && <Btn on={on.angles} onClick={() => setOn(o => ({ ...o, angles: !o.angles }))}>角</Btn>}
        {show.includes('sum') && <Btn on={on.sum} onClick={() => setOn(o => ({ ...o, sum: !o.sum }))}>内角和</Btn>}
        {canDiag && N > 3 && <Btn on={diag !== 'off'} onClick={nextDiag}>{diagLabel}</Btn>}
        {type === 'free' && <Btn onClick={() => changeN(-1)}>少一条边</Btn>}
        {type === 'free' && <Btn onClick={() => changeN(1)}>多一条边</Btn>}
      </Row>
    </Frame>
  );
}
