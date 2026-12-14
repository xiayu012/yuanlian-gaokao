'use client';
// triangle：拖动三个顶点，看角、边、内角和（撕拼）、勾股（三边上的正方形）、中位线、高、中线、角平分线、内切圆、外接圆、面积、正弦/余弦定理。
// 参数：A([0,0]) B([6,0]) C([2,4])；show 可含 "angles" "sides" "sum" "pythag" "midline" "altitude" "median" "bisector" "incircle" "circumcircle" "area" "law"
// 高、中线、角平分线、中位线、面积、撕拼都对着一个“顶点”（默认最高的那个），有按钮可换。
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { K, num, clamp, fmt, round, Frame, Svg, Readout, Note, Row, Btn, Handle, useDrag } from './common';

const W = 340;
const NAMES = ['A', 'B', 'C'];
const arr = v => (Array.isArray(v) ? v : typeof v === 'string' ? [v] : []);
const pnt = (v, d) => (Array.isArray(v) && v.length >= 2 ? [clamp(num(v[0], d[0]), -50, 50), clamp(num(v[1], d[1]), -50, 50)] : d);
const sub = (p, q) => [p[0] - q[0], p[1] - q[1]];
const add = (p, q) => [p[0] + q[0], p[1] + q[1]];
const mulv = (p, k) => [p[0] * k, p[1] * k];
const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const cross = (u, v) => u[0] * v[1] - u[1] * v[0];
const dotp = (u, v) => u[0] * v[0] + u[1] * v[1];
const area2 = (A, B, C) => cross(sub(B, A), sub(C, A));
const angAt = (V, U, Wp) => {
  const u = sub(U, V), w = sub(Wp, V), lu = Math.hypot(...u), lw = Math.hypot(...w);
  if (lu < 1e-9 || lw < 1e-9) return 0;
  return (Math.acos(clamp(dotp(u, w) / (lu * lw), -1, 1)) * 180) / Math.PI;
};
const foot = (P, A, B) => { const d = sub(B, A), L2 = dotp(d, d) || 1, t = dotp(sub(P, A), d) / L2; return [add(A, mulv(d, t)), t]; };
// 三个角取整后加起来正好 180（最大余数法）
function roundAngles(a) {
  const f = a.map(Math.floor); let rest = 180 - f.reduce((s, v) => s + v, 0);
  const order = a.map((v, i) => [v - Math.floor(v), i]).sort((x, y) => y[0] - x[0]);
  for (let k = 0; k < order.length && rest > 0; k++, rest--) f[order[k][1]] += 1;
  return f;
}
const f2 = v => fmt(v, 2);

export default function Triangle({ p = {} }) {
  const show = useMemo(() => arr(p.show), [p.show]);
  const has = k => show.includes(k);
  const init = useMemo(() => {
    let P = [pnt(p.A, [0, 0]), pnt(p.B, [6, 0]), pnt(p.C, [2, 4])];
    if (Math.abs(area2(...P)) < 1e-6) P = [[0, 0], [6, 0], [2, 4]]; // 三点共线就用默认
    return P;
  }, [JSON.stringify(p.A), JSON.stringify(p.B), JSON.stringify(p.C)]); // eslint-disable-line react-hooks/exhaustive-deps

  // 视窗：按起始三角形（和要画的正方形、外接圆）定一次，拖动时不变
  const view = useMemo(() => {
    const pts = [...init];
    const s = Math.sign(area2(...init));
    if (has('pythag')) for (let i = 0; i < 3; i++) {
      const P = init[(i + 1) % 3], Q = init[(i + 2) % 3], d = sub(Q, P);
      const n = [d[1] * s, -d[0] * s]; // 朝外
      pts.push(add(P, n), add(Q, n));
    }
    if (has('circumcircle')) {
      const [A, B, C] = init, D = 2 * (A[0] * (B[1] - C[1]) + B[0] * (C[1] - A[1]) + C[0] * (A[1] - B[1]));
      if (Math.abs(D) > 1e-9) {
        const ux = ((A[0] ** 2 + A[1] ** 2) * (B[1] - C[1]) + (B[0] ** 2 + B[1] ** 2) * (C[1] - A[1]) + (C[0] ** 2 + C[1] ** 2) * (A[1] - B[1])) / D;
        const uy = ((A[0] ** 2 + A[1] ** 2) * (C[0] - B[0]) + (B[0] ** 2 + B[1] ** 2) * (A[0] - C[0]) + (C[0] ** 2 + C[1] ** 2) * (B[0] - A[0])) / D;
        const R = dist([ux, uy], A);
        if (R < 40) pts.push([ux - R, uy - R], [ux + R, uy + R]);
      }
    }
    let x0 = Math.min(...pts.map(q => q[0])), x1 = Math.max(...pts.map(q => q[0]));
    let y0 = Math.min(...pts.map(q => q[1])), y1 = Math.max(...pts.map(q => q[1]));
    const span = Math.max(x1 - x0, y1 - y0, 2);
    const m = Math.max(1, span * 0.12); // 留出拖动和写字的地方
    x0 -= m; x1 += m; y0 -= m; y1 += m;
    const pad = 16, maxH = 400, minH = 240;
    const sc = Math.min((W - 2 * pad) / (x1 - x0), (maxH - 2 * pad) / (y1 - y0));
    let H = Math.round((y1 - y0) * sc + 2 * pad);
    if (H < minH) { const extra = (minH - H) / sc / 2; y0 -= extra; y1 += extra; H = minH; }
    const ex = ((W - 2 * pad) / sc - (x1 - x0)) / 2; x0 -= ex; x1 += ex; // 横向居中
    return { x0, x1, y0, y1, sc, pad, H, X: x => pad + (x - x0) * sc, Y: y => H - pad - (y - y0) * sc, ix: px => x0 + (px - pad) / sc, iy: py => y0 + (H - pad - py) / sc };
  }, [init, show.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const { X, Y, sc, H } = view;

  const [V, setV] = useState(init);
  const [apexSel, setApexSel] = useState(null); // null = 自动（最高的顶点）
  const [t, setT] = useState(0); // 撕拼进度 0..1
  const tRef = useRef(0);
  const raf = useRef(0);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  const svgRef = useRef(null);
  const cid = 'tc' + useId().replace(/[^a-zA-Z0-9_-]/g, '');

  const onMove = useCallback((id, s) => {
    const x = clamp(Math.round(view.ix(s.x)), Math.ceil(view.x0 + 0.2), Math.floor(view.x1 - 0.2));
    const y = clamp(Math.round(view.iy(s.y)), Math.ceil(view.y0 + 0.2), Math.floor(view.y1 - 0.2));
    setV(o => {
      if (o[id][0] === x && o[id][1] === y) return o;
      const n = o.slice(); n[id] = [x, y];
      return Math.abs(area2(...n)) < 1e-9 ? o : n; // 不让三点共线
    });
  }, [view]);
  const drag = useDrag(svgRef, onMove);

  const animate = to => {
    cancelAnimationFrame(raf.current);
    const from = tRef.current, t0 = performance.now(), dur = 1400 * Math.abs(to - from) + 1;
    const step = now => {
      const k = Math.min(1, (now - t0) / dur), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      const v = from + (to - from) * e; tRef.current = v; setT(v);
      if (k < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  };

  // —— 几何量 ——
  const [A, B, C] = V;
  const sides = [dist(B, C), dist(C, A), dist(A, B)]; // a=BC b=CA c=AB（对着 A、B、C）
  const angs = [angAt(A, B, C), angAt(B, C, A), angAt(C, A, B)];
  const angR = roundAngles(angs);
  const S2 = Math.abs(area2(A, B, C)), S = S2 / 2;
  const per = sides[0] + sides[1] + sides[2];
  const orient = Math.sign(area2(A, B, C)) || 1;
  const cen = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3];
  const auto = V.reduce((bi, q, i) => (q[1] > V[bi][1] + 1e-9 ? i : bi), 0);
  const ti = apexSel ?? auto; // 顶点
  const T = V[ti], Pp = V[(ti + 1) % 3], Qq = V[(ti + 2) % 3];
  const tn = NAMES[ti], pn = NAMES[(ti + 1) % 3], qn = NAMES[(ti + 2) % 3];
  const baseName = [pn, qn].sort().join(''), baseLen = dist(Pp, Qq);
  const [Hf, ht] = foot(T, Pp, Qq);
  const hLen = dist(T, Hf);
  // 底边上的点（高的垂足 H、中点 M、角平分线的 D），重合时名字合在一起写
  const feet = [];
  if ((has('altitude') || has('area')) && hLen > 1e-9 && dist(Hf, Pp) > 1e-6 && dist(Hf, Qq) > 1e-6) feet.push([Hf, 'H', K.acc]);
  if (has('median')) feet.push([mid(Pp, Qq), 'M', K.blue]);
  if (has('bisector') && !has('incircle')) { const lp = dist(T, Pp), lq = dist(T, Qq); feet.push([add(Pp, mulv(sub(Qq, Pp), lp / (lp + lq))), 'D', K.acc2]); }
  const footGroups = [];
  feet.forEach(f => { const g = footGroups.find(g => dist(g[0], f[0]) < 0.05); if (g) { g[1] += '、' + f[1]; g[2] = K.ink; } else footGroups.push([...f]); });
  const P2 = q => [X(q[0]), Y(q[1])];
  const pxPath = pts => pts.map((q, i) => `${i ? 'L' : 'M'} ${X(q[0]).toFixed(1)} ${Y(q[1]).toFixed(1)}`).join(' ') + ' Z';
  // 圆心：外心、内心
  const Dd = 2 * (A[0] * (B[1] - C[1]) + B[0] * (C[1] - A[1]) + C[0] * (A[1] - B[1]));
  const O = [((A[0] ** 2 + A[1] ** 2) * (B[1] - C[1]) + (B[0] ** 2 + B[1] ** 2) * (C[1] - A[1]) + (C[0] ** 2 + C[1] ** 2) * (A[1] - B[1])) / Dd,
    ((A[0] ** 2 + A[1] ** 2) * (C[0] - B[0]) + (B[0] ** 2 + B[1] ** 2) * (A[0] - C[0]) + (C[0] ** 2 + C[1] ** 2) * (B[0] - A[0])) / Dd];
  const Rc = (sides[0] * sides[1] * sides[2]) / (2 * S2 || 1);
  const I = [(sides[0] * A[0] + sides[1] * B[0] + sides[2] * C[0]) / per, (sides[0] * A[1] + sides[1] * B[1] + sides[2] * C[1]) / per];
  const rIn = S2 / per;

  // —— 小画笔 ——
  const dirPx = (from, to) => { const dx = X(to[0]) - X(from[0]), dy = Y(to[1]) - Y(from[1]), L = Math.hypot(dx, dy) || 1; return [dx / L, dy / L]; };
  const arcPath = (Vi, r) => {
    const v = V[Vi], u1 = dirPx(v, V[(Vi + 1) % 3]), u2 = dirPx(v, V[(Vi + 2) % 3]);
    const a1 = Math.atan2(u1[1], u1[0]); let d = Math.atan2(u2[1], u2[0]) - a1;
    while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    const [vx, vy] = P2(v);
    return { d: `M ${vx} ${vy} L ${vx + r * u1[0]} ${vy + r * u1[1]} A ${r} ${r} 0 0 ${d > 0 ? 1 : 0} ${vx + r * Math.cos(a1 + d)} ${vy + r * Math.sin(a1 + d)} Z`, mid: a1 + d / 2 };
  };
  const rightMark = (v, u1, u2, q = 11) => { const [vx, vy] = P2(v); return `M ${vx + u1[0] * q} ${vy + u1[1] * q} L ${vx + (u1[0] + u2[0]) * q} ${vy + (u1[1] + u2[1]) * q} L ${vx + u2[0] * q} ${vy + u2[1] * q}`; };
  const minSidePx = Math.min(...sides) * sc;
  const arcR = clamp(minSidePx * 0.28, 12, 26);
  const tick = (p1, p2, n = 1, col = K.ink) => { // 等长记号
    const m = P2(mid(p1, p2)), u = dirPx(p1, p2), nn = [-u[1], u[0]];
    return Array.from({ length: n }, (_, k) => { const o = (k - (n - 1) / 2) * 4; return <line key={k} x1={m[0] + u[0] * o - nn[0] * 6} y1={m[1] + u[1] * o - nn[1] * 6} x2={m[0] + u[0] * o + nn[0] * 6} y2={m[1] + u[1] * o + nn[1] * 6} stroke={col} strokeWidth={1.6} />; });
  };
  const ptLabel = (q, name, col = K.ink, away = cen) => {
    const [x, y] = P2(q), u = dirPx(away, q);
    return <text x={x + u[0] * 14} y={y + u[1] * 14 + 5} fontSize="14" fontWeight="600" fill={col} textAnchor="middle">{name}</text>;
  };
  const dotAt = (q, col) => <circle cx={X(q[0])} cy={Y(q[1])} r={3.5} fill={col} />;

  // —— 说明 ——
  const lines = []; // [主句, 补充…]
  const angLine = `∠A = ${angR[0]}°，∠B = ${angR[1]}°，∠C = ${angR[2]}°`;
  const sName = ['BC', 'CA', 'AB'];
  const sq = v => round(v * v, 2);
  if (has('law')) {
    const sines = sides.map((l, i) => l / Math.sin((angs[i] * Math.PI) / 180));
    const cosC = Math.cos((angs[2] * Math.PI) / 180);
    lines.push([`a/sinA = b/sinB = c/sinC = ${f2(sines[2])}`,
      `a = BC = ${f2(sides[0])}，b = CA = ${f2(sides[1])}，c = AB = ${f2(sides[2])}`,
      `c² = a² + b² − 2ab·cosC：${fmt(sq(sides[2]))} = ${fmt(sq(sides[0]))} + ${fmt(sq(sides[1]))} − ${fmt(round(2 * sides[0] * sides[1] * cosC, 2))}`,
      has('circumcircle') ? `这个比值就是外接圆直径 2R = ${f2(2 * Rc)}` : '']);
  }
  if (has('pythag')) {
    const idx = [0, 1, 2].sort((i, j) => sides[i] - sides[j]);
    const [i1, i2, iL] = idx, s1 = sq(sides[i1]), s2 = sq(sides[i2]), sL = sq(sides[iL]);
    const tot = round(s1 + s2, 2), right = Math.abs(sides[i1] ** 2 + sides[i2] ** 2 - sides[iL] ** 2) < 1e-6 * Math.max(1, sL);
    const vName = NAMES[iL];
    lines.push([right ? `${fmt(s1)} + ${fmt(s2)} = ${fmt(sL)}` : `${fmt(s1)} + ${fmt(s2)} = ${fmt(tot)} ${tot > sL ? '>' : '<'} ${fmt(sL)}`,
      right ? `${sName[i1]}² + ${sName[i2]}² = ${sName[iL]}²，∠${vName} = 90°` : `两个小正方形的面积和${tot > sL ? '大于' : '小于'}大正方形：∠${vName} ${tot > sL ? '< 90°（锐角）' : '> 90°（钝角）'}`,
      right ? '直角边上两个正方形的面积和 = 斜边上正方形的面积' : `把 ∠${vName} 拖成直角试试`]);
  }
  if (has('sum')) lines.push([`∠A + ∠B + ∠C = ${angR[0]}° + ${angR[1]}° + ${angR[2]}° = 180°`, t > 0.99 ? `三个角拼成一个平角` : '点“撕下来拼一拼”']);
  if (has('midline')) {
    const e1 = [tn, pn].sort().join(''), e2 = [tn, qn].sort().join('');
    lines.push([`EF = ${f2(baseLen / 2)}，${baseName} = ${f2(baseLen)}`, `E、F 是 ${e1}、${e2} 的中点：EF ∥ ${baseName}，EF = ½${baseName}`]);
  }
  if (has('area')) lines.push([`面积 = ½ × ${f2(baseLen)} × ${f2(hLen)} = ${f2(S)}`, `底 ${baseName} = ${f2(baseLen)}，高 = ${f2(hLen)}`]);
  if (has('incircle')) lines.push([`内切圆半径 r = ${f2(rIn)}`, '三条角平分线交于一点 I（内心），I 到三边距离相等']);
  if (has('circumcircle')) lines.push([`外接圆半径 R = ${f2(Rc)}`, `OA = OB = OC：O 是三边垂直平分线的交点（外心）`]);
  if (has('altitude') && !has('area')) lines.push([`${baseName} 边上的高 = ${f2(hLen)}`, ht < -1e-9 || ht > 1 + 1e-9 ? `钝角三角形：高在三角形外面，垂足在 ${baseName} 的延长线上` : Math.abs(ht) < 1e-9 || Math.abs(ht - 1) < 1e-9 ? '直角三角形：这条高就是一条直角边' : `从 ${tn} 向 ${baseName} 作垂线`]);
  if (has('median')) lines.push([`中线 ${tn}M：${pn}M = M${qn} = ${f2(baseLen / 2)}`, `M 是 ${baseName} 的中点`]);
  if (has('bisector') && !has('incircle')) lines.push([`角平分线 ${tn}D：∠1 = ∠2 = ${fmt(angs[ti] / 2, 1)}°`, `把 ∠${tn} 分成相等的两半`]);
  if (has('angles') && !has('sum')) lines.push([angLine, '三个角加起来 = 180°']);
  if (has('sides')) {
    const iL = [0, 1, 2].reduce((bi, i) => (sides[i] > sides[bi] ? i : bi), 0), o = [0, 1, 2].filter(i => i !== iL);
    lines.push([`AB = ${f2(sides[2])}，BC = ${f2(sides[0])}，CA = ${f2(sides[1])}`, `${sName[o[0]]} + ${sName[o[1]]} = ${f2(sides[o[0]] + sides[o[1]])} > ${sName[iL]} = ${f2(sides[iL])}：两边之和大于第三边`]);
  }
  if (!lines.length) lines.push([angLine, `周长 = ${f2(per)}，面积 = ${f2(S)}`]);

  const needApex = ['altitude', 'median', 'midline', 'sum', 'area'].some(has) || (has('bisector') && !has('incircle'));
  const showAngles = has('angles') || has('sum') || has('law');
  const showSides = has('sides') || has('law');
  const triPath = pxPath(V);

  // 撕拼：两个底角各绕所在边的中点转 180°，落到顶点处
  const sumEls = [];
  if (has('sum')) {
    const cols = [K.acc, K.warm, K.blue];
    const r = clamp(minSidePx * 0.3, 14, 32);
    [0, 1, 2].forEach(i => {
      const { d } = arcPath(i, r);
      if (i === ti) { sumEls.push(<path key={i} d={d} fill={cols[i]} fillOpacity={0.35} stroke={cols[i]} strokeWidth={1.5} />); return; }
      const m = P2(mid(V[i], T));
      sumEls.push(
        <g key={i}>
          {t > 0 && <path d={d} fill="none" stroke={cols[i]} strokeWidth={1} strokeDasharray="3 3" />}
          <path d={d} transform={`rotate(${(180 * t).toFixed(2)} ${m[0].toFixed(2)} ${m[1].toFixed(2)})`} fill={cols[i]} fillOpacity={0.35} stroke={cols[i]} strokeWidth={1.5} />
        </g>,
      );
    });
    if (t > 0.98) {
      const u = sub(Qq, Pp), L = Math.hypot(...u) || 1, k = (r * 2.2) / sc / L;
      const e1 = sub(T, mulv(u, k)), e2 = add(T, mulv(u, k));
      sumEls.push(<line key="flat" x1={X(e1[0])} y1={Y(e1[1])} x2={X(e2[0])} y2={Y(e2[1])} stroke={K.ink} strokeWidth={1.3} strokeDasharray="5 4" />);
    }
  }

  return (
    <Frame>
      <Svg w={W} h={H} svgRef={svgRef}>
        <defs><clipPath id={cid}><rect x={0} y={0} width={W} height={H} /></clipPath></defs>
        <g clipPath={`url(#${cid})`} pointerEvents="none">
          {/* 格点 */}
          {(() => {
            const out = [], st = Math.max(1, Math.ceil(30 / sc));
            for (let gx = Math.ceil(view.x0 / st) * st; gx <= view.x1; gx += st) for (let gy = Math.ceil(view.y0 / st) * st; gy <= view.y1; gy += st) out.push(<circle key={gx + '_' + gy} cx={X(gx)} cy={Y(gy)} r={1.3} fill={K.line} />);
            return out;
          })()}

          {has('pythag') && [0, 1, 2].map(i => {
            const P = V[(i + 1) % 3], Q = V[(i + 2) % 3], d = sub(Q, P), n = [d[1] * orient, -d[0] * orient];
            const sqPts = [P, Q, add(Q, n), add(P, n)], c = add(mid(P, Q), mulv(n, 0.5));
            const fills = [[K.soft, K.acc], [K.blueSoft, K.blue], [K.warmSoft, K.warm]][i];
            return (
              <g key={'sq' + i}>
                <path d={pxPath(sqPts)} fill={fills[0]} stroke={fills[1]} strokeWidth={1.4} />
                <text x={X(c[0])} y={Y(c[1]) + 5} fontSize="14" fontWeight="700" fill={fills[1]} textAnchor="middle">{fmt(sq(sides[i]))}</text>
              </g>
            );
          })}

          <path d={triPath} fill={has('area') ? K.soft : '#fff'} fillOpacity={has('area') ? 1 : 0.6} stroke="none" />

          {has('circumcircle') && Number.isFinite(O[0]) && (
            <g>
              <circle cx={X(O[0])} cy={Y(O[1])} r={Rc * sc} fill="none" stroke={K.blue} strokeWidth={1.8} />
              {V.map((q, i) => <line key={i} x1={X(O[0])} y1={Y(O[1])} x2={X(q[0])} y2={Y(q[1])} stroke={K.blue} strokeWidth={1.1} strokeDasharray="4 4" />)}
              {dotAt(O, K.blue)}{ptLabel(O, 'O', K.blue, A)}
            </g>
          )}

          {has('incircle') && (
            <g>
              <circle cx={X(I[0])} cy={Y(I[1])} r={rIn * sc} fill={K.warmSoft} fillOpacity={0.6} stroke={K.warm} strokeWidth={1.8} />
              {[0, 1, 2].map(i => { const [F] = foot(I, V[(i + 1) % 3], V[(i + 2) % 3]); return <line key={i} x1={X(I[0])} y1={Y(I[1])} x2={X(F[0])} y2={Y(F[1])} stroke={K.warm} strokeWidth={1} strokeDasharray="3 3" />; })}
            </g>
          )}
          {has('incircle') && [0, 1, 2].map(i => {
            // 每个角的角平分线：画到对边
            const v = V[i], P = V[(i + 1) % 3], Q = V[(i + 2) % 3];
            const lp = dist(v, P), lq = dist(v, Q), D = add(P, mulv(sub(Q, P), lp / (lp + lq)));
            return <line key={'ib' + i} x1={X(v[0])} y1={Y(v[1])} x2={X(D[0])} y2={Y(D[1])} stroke={K.acc2} strokeWidth={1.4} />;
          })}
          {has('incircle') && <g>{dotAt(I, K.warm)}{ptLabel(I, 'I', K.warm, [I[0] - 1, I[1] - 1])}</g>}

          {sumEls}

          {showAngles && !has('sum') && [0, 1, 2].map(i => {
            const right = Math.abs(angs[i] - 90) < 0.05;
            if (right) return <path key={'ar' + i} d={rightMark(V[i], dirPx(V[i], V[(i + 1) % 3]), dirPx(V[i], V[(i + 2) % 3]))} fill="none" stroke={K.warm} strokeWidth={1.5} />;
            const { d } = arcPath(i, arcR);
            return <path key={'ar' + i} d={d} fill={K.warmSoft} stroke={K.warm} strokeWidth={1.3} />;
          })}
          {(has('pythag') || has('altitude') || has('area')) && !showAngles && [0, 1, 2].filter(i => Math.abs(angs[i] - 90) < 0.05).map(i => (
            <path key={'rm' + i} d={rightMark(V[i], dirPx(V[i], V[(i + 1) % 3]), dirPx(V[i], V[(i + 2) % 3]))} fill="none" stroke={K.ink} strokeWidth={1.4} />
          ))}

          {/* 三角形的边 */}
          <path d={triPath} fill="none" stroke={K.ink} strokeWidth={2.2} strokeLinejoin="round" />

          {has('midline') && (() => {
            const E = mid(T, Pp), F = mid(T, Qq);
            return (
              <g>
                <line x1={X(Pp[0])} y1={Y(Pp[1])} x2={X(Qq[0])} y2={Y(Qq[1])} stroke={K.blue} strokeWidth={3} />
                <line x1={X(E[0])} y1={Y(E[1])} x2={X(F[0])} y2={Y(F[1])} stroke={K.warm} strokeWidth={3} />
                {tick(T, E, 1)}{tick(E, Pp, 1)}{tick(T, F, 2)}{tick(F, Qq, 2)}
                {dotAt(E, K.warm)}{dotAt(F, K.warm)}
                {ptLabel(E, 'E', K.warm, mid(F, Qq))}{ptLabel(F, 'F', K.warm, mid(E, Pp))}
              </g>
            );
          })()}

          {(has('altitude') || has('area')) && (
            <g>
              {(ht < 0 || ht > 1) && <line x1={X((ht < 0 ? Pp : Qq)[0])} y1={Y((ht < 0 ? Pp : Qq)[1])} x2={X(Hf[0])} y2={Y(Hf[1])} stroke={K.mute} strokeWidth={1.4} strokeDasharray="5 4" />}
              {hLen > 1e-9 && <line x1={X(T[0])} y1={Y(T[1])} x2={X(Hf[0])} y2={Y(Hf[1])} stroke={K.acc} strokeWidth={has('altitude') ? 2.4 : 1.6} strokeDasharray={has('altitude') ? undefined : '5 4'} />}
              {hLen > 1e-9 && dist(Hf, Pp) * sc > 4 && dist(Hf, Qq) * sc > 4 && <path d={rightMark(Hf, dirPx(Hf, T), dirPx(Hf, ht < 0.5 ? Qq : Pp), 9)} fill="none" stroke={K.acc} strokeWidth={1.3} />}
              {hLen > 1e-9 && dist(Hf, Pp) * sc > 4 && dist(Hf, Qq) * sc > 4 && dotAt(Hf, K.acc)}
              {hLen * sc > 30 && (() => { const m = P2(add(Hf, mulv(sub(T, Hf), 0.35))), u = dirPx(Hf, ht < 0.5 ? Qq : Pp); return <text x={m[0] + u[0] * 10} y={m[1] + u[1] * 10 + 5} fontSize="14" fontWeight="700" fontStyle="italic" fill={K.acc} textAnchor="middle">h</text>; })()}
            </g>
          )}

          {has('median') && (() => {
            const M = mid(Pp, Qq);
            return (
              <g>
                <line x1={X(T[0])} y1={Y(T[1])} x2={X(M[0])} y2={Y(M[1])} stroke={K.blue} strokeWidth={2.2} />
                {tick(Pp, M, 1, K.blue)}{tick(M, Qq, 1, K.blue)}
                {dotAt(M, K.blue)}
              </g>
            );
          })()}

          {has('bisector') && !has('incircle') && (() => {
            const lp = dist(T, Pp), lq = dist(T, Qq), D = add(Pp, mulv(sub(Qq, Pp), lp / (lp + lq)));
            const r1 = clamp(minSidePx * 0.3, 16, 30);
            // 两个半角各画一小段弧
            const u0 = dirPx(T, Pp), u1 = dirPx(T, D), u2 = dirPx(T, Qq), [tx, ty] = P2(T);
            const half = (ua, ub, rr) => { const a1 = Math.atan2(ua[1], ua[0]); let dd = Math.atan2(ub[1], ub[0]) - a1; while (dd > Math.PI) dd -= 2 * Math.PI; while (dd < -Math.PI) dd += 2 * Math.PI; return { d: `M ${tx + rr * ua[0]} ${ty + rr * ua[1]} A ${rr} ${rr} 0 0 ${dd > 0 ? 1 : 0} ${tx + rr * Math.cos(a1 + dd)} ${ty + rr * Math.sin(a1 + dd)}`, m: a1 + dd / 2 }; };
            const h1 = half(u0, u1, r1), h2 = half(u1, u2, r1 + 5);
            return (
              <g>
                <line x1={tx} y1={ty} x2={X(D[0])} y2={Y(D[1])} stroke={K.acc2} strokeWidth={2.2} />
                <path d={h1.d} fill="none" stroke={K.acc2} strokeWidth={1.6} />
                <path d={h2.d} fill="none" stroke={K.acc2} strokeWidth={1.6} />
                <text x={tx + (r1 + 13) * Math.cos(h1.m)} y={ty + (r1 + 13) * Math.sin(h1.m) + 5} fontSize="12" fill={K.acc2} fontWeight="700" textAnchor="middle">1</text>
                <text x={tx + (r1 + 18) * Math.cos(h2.m)} y={ty + (r1 + 18) * Math.sin(h2.m) + 5} fontSize="12" fill={K.acc2} fontWeight="700" textAnchor="middle">2</text>
                {dotAt(D, K.acc2)}
              </g>
            );
          })()}

          {/* 角的度数 */}
          {showAngles && [0, 1, 2].map(i => {
            const { mid: m } = arcPath(i, arcR), [vx, vy] = P2(V[i]);
            const rr = has('sum') ? clamp(minSidePx * 0.3, 14, 32) + 14 : arcR + 15;
            const flip = has('sum') && t > 0.02 && i !== ti;
            if (flip) return null;
            if (Math.abs(angs[i] - 90) < 0.05 && (has('pythag') || ((has('altitude') || has('area')) && i === ti))) return null; // 直角记号已经说明了
            return <text key={'ad' + i} x={vx + rr * Math.cos(m)} y={vy + rr * Math.sin(m) + 5} fontSize="13" fontWeight="600" fill={K.warm} textAnchor="middle">{angR[i]}°</text>;
          })}

          {/* 边长 */}
          {showSides && [0, 1, 2].map(i => {
            const P = V[(i + 1) % 3], Q = V[(i + 2) % 3];
            const txt = has('law') ? `${'abc'[i]} = ${f2(sides[i])}` : f2(sides[i]);
            const tp = { fontSize: 13, fontWeight: 600, textAnchor: 'middle', style: { paintOrder: 'stroke' }, stroke: '#fff', strokeWidth: 3 };
            if (has('pythag')) {
              // 有正方形时，边长写在正方形里、面积下面
              const d = sub(Q, P), n = [d[1] * orient, -d[0] * orient], c = P2(add(mid(P, Q), mulv(n, 0.5)));
              return <text key={'sl' + i} x={c[0]} y={c[1] + 22} {...tp} fontSize={11} fill={K.mute} stroke="none">{`边长 ${txt}`}</text>;
            }
            // 沿边找一个离 H、M、D 远一点的位置
            const fp = feet.map(f => P2(f[0]));
            let at = mid(P, Q);
            for (const k of [0.5, 0.3, 0.7, 0.2, 0.8]) { const q = add(P, mulv(sub(Q, P), k)), pq = P2(q); if (fp.every(f => Math.hypot(f[0] - pq[0], f[1] - pq[1]) > 26)) { at = q; break; } }
            const m = P2(at), u = dirPx(V[i], mid(P, Q));
            return <text key={'sl' + i} x={m[0] + u[0] * 14} y={m[1] + u[1] * 14 + 5} {...tp} fill={K.ink}>{txt}</text>;
          })}

          {footGroups.map(([q, name, col]) => <g key={'ft' + name}>{ptLabel(q, name, col, T)}</g>)}

          {/* 顶点名字 */}
          {V.map((q, i) => {
            const [x, y] = P2(q), u = dirPx(cen, q);
            return <text key={'vn' + i} x={x + u[0] * 22} y={y + u[1] * 22 + 6} fontSize="17" fontWeight="700" fill={i === ti && needApex ? K.acc : K.ink} textAnchor="middle">{NAMES[i]}</text>;
          })}
        </g>
        {V.map((q, i) => <Handle key={i} x={X(q[0])} y={Y(q[1])} r={6} onPointerDown={drag(i)} />)}
      </Svg>

      <Readout>{lines[0][0]}</Readout>
      {lines[0].slice(1).filter(Boolean).map((s, i) => <Note key={'a' + i}>{s}</Note>)}
      {lines.slice(1).map((l, i) => (
        <div key={'l' + i}>
          <Note><b style={{ color: K.ink }}>{l[0]}</b></Note>
          {l.slice(1).filter(Boolean).map((s, j) => <Note key={j}>{s}</Note>)}
        </div>
      ))}
      <Row>
        {has('sum') && <Btn on={t > 0.5} onClick={() => animate(tRef.current > 0.5 ? 0 : 1)}>{t > 0.5 ? '放回去' : '撕下来拼一拼'}</Btn>}
        {needApex && NAMES.map((n, i) => <Btn key={n} on={ti === i} onClick={() => setApexSel(i)}>{`顶点 ${n}`}</Btn>)}
      </Row>
      <Note>拖动顶点 A、B、C</Note>
    </Frame>
  );
}
