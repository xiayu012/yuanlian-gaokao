'use client';
// 圆：周长（滚一圈）、面积（切开拼成近似长方形）、弦、弧和扇形、圆周角、切线。
// 参数：r(3)；show 可含 "roll"(滚一圈量周长) "sectors"(切开拼) "inscribed"(圆周角 = 圆心角一半) "tangent"(切线) "chord"(弦) "arc"(弧、圆心角、扇形)。
// show 为空时：拖半径，看圆心和半径。roll、sectors 和其他几项同时给时，上方有按钮切换。
import { useCallback, useRef, useState } from 'react';
import { Frame, Svg, Readout, Note, Row, Btn, Slider, Handle, useDrag, K, num, clamp, fmt } from './common';
import { useTween, CircleCut } from './Area';

const W = 340, D = Math.PI / 180;
const norm = a => ((a % 360) + 360) % 360;
const f1 = v => v.toFixed(1);
const gcd = (a, b) => (b ? gcd(b, a % b) : a);

// ---------- 滚一圈 ----------
function Roll({ r0 }) {
  const step = r0 < 1 ? 0.25 : 0.5;
  const rmin = step, rmax = clamp(r0 < 1 ? 1 : Math.max(3, Math.ceil(r0 / step) * step), rmin, 20);
  const [r, setR] = useState(() => clamp(Math.round(r0 / step) * step || step, rmin, rmax));
  const { t, go, set } = useTween(0);
  const u = 318 / ((2 * Math.PI + 2) * rmax);
  const XL = 10 + rmax * u, Ly = 132, H = 196;
  const C = 2 * Math.PI * r, d = 2 * r, R = r * u;
  const cx = XL + t * C * u, cy = Ly - R, th = 2 * Math.PI * t;
  const mx = cx - R * Math.sin(th), my = cy + R * Math.cos(th);

  const svgRef = useRef(null);
  const geo = useRef({}); geo.current = { XL, Cu: C * u };
  const onMove = useCallback((id, q) => { const g = geo.current; set(clamp((q.x - g.XL) / g.Cu, 0, 1)); }, [set]);
  const drag = useDrag(svgRef, onMove);

  // 数轴刻度
  const ticks = [];
  const kmax = Math.floor((W - 8 - XL) / u), every = u >= 18 ? 1 : u >= 9 ? 2 : 5;
  for (let k = 0; k <= kmax; k++) {
    const x = XL + k * u;
    ticks.push(<line key={k} x1={x} x2={x} y1={Ly} y2={Ly + (k % every === 0 ? 7 : 4)} stroke={K.mute} />);
    if (k % every === 0) ticks.push(<text key={'t' + k} x={x} y={Ly + 20} fontSize="11" fill={K.mute} textAnchor="middle">{k}</text>);
  }
  // 摆线轨迹
  const tr = [];
  for (let i = 0; i <= 80; i++) { const s = (t * i) / 80; tr.push(f1(XL + s * C * u - R * Math.sin(2 * Math.PI * s)) + ',' + f1(Ly - R + R * Math.cos(2 * Math.PI * s))); }
  const deg = th / D;
  const rim = deg >= 359.9 ? null : (() => {
    const a0 = (270 - deg) * D, x0 = cx + R * Math.cos(a0), y0 = cy - R * Math.sin(a0);
    return deg > 0.1 ? `M${f1(x0)} ${f1(y0)}A${f1(R)} ${f1(R)} 0 ${deg > 180 ? 1 : 0} 0 ${f1(cx)} ${f1(cy + R)}` : '';
  })();
  const done = t >= 0.999;
  const isPi = Math.abs(d - 1) < 1e-9;
  const nD = Math.floor(C / d + 1e-9);
  const bars = [];
  if (done) {
    for (let k = 0; k < nD; k++) bars.push(<rect key={k} x={XL + k * d * u} y={Ly + 28} width={d * u - 1} height="8" fill={k % 2 ? K.blue : K.acc} />);
    bars.push(<rect key="rest" x={XL + nD * d * u} y={Ly + 28} width={Math.max(1, (C - nD * d) * u)} height="8" fill={K.warm} />);
    bars.push(<line key="end" x1={XL + C * u} x2={XL + C * u} y1={Ly - 4} y2={Ly + 40} stroke={K.warm} strokeWidth="1.5" strokeDasharray="3 3" />);
    bars.push(<text key="lab" x={XL + C * u} y={Ly + 56} fontSize="14" fill={K.warm} fontWeight="700" textAnchor="middle">{isPi ? 'π' : 'C'}</text>);
  }
  let main, note;
  if (t <= 0.001) { main = `直径 d = ${fmt(d)}，滚一圈有多长？`; note = '点“滚一圈”，或拖着圆往右滚'; }
  else if (!done) { main = `滚了 ${fmt(t * C)}`; note = '圆上贴着 0 的点（橙色）转回到下面，就是一圈'; }
  else {
    main = isPi ? '滚一圈 = π ≈ 3.14159…' : `C = πd ≈ 3.14 × ${fmt(d)} = ${fmt(3.14 * d)}`;
    note = isPi ? '直径是 1 的圆，周长就是 π：数轴上有一个确定的点' : `C ÷ d = π ≈ 3.14，不管圆大还是小；周长是 ${nD} 个直径还多一点`;
  }
  return (
    <>
      <Svg w={W} h={H} svgRef={svgRef}>
        <line x1={XL - 8} x2={W - 6} y1={Ly} y2={Ly} stroke={K.ink} strokeWidth="1.5" />
        {ticks}
        {t > 0 && <line x1={XL} x2={cx} y1={Ly} y2={Ly} stroke={K.warm} strokeWidth="4" strokeLinecap="round" />}
        {t > 0 && <polyline points={tr.join(' ')} fill="none" stroke={K.warm} strokeWidth="1" strokeDasharray="3 3" />}
        <g style={{ cursor: 'grab', touchAction: 'none' }} onPointerDown={drag('c')}>
          <circle cx={cx} cy={cy} r={Math.max(R, 22)} fill="transparent" />
          <circle cx={cx} cy={cy} r={R} fill={K.soft} fillOpacity="0.6" stroke={K.acc} strokeWidth="2" />
        </g>
        {rim && <path d={rim} fill="none" stroke={K.warm} strokeWidth="4" />}
        {done && <circle cx={cx} cy={cy} r={R} fill="none" stroke={K.warm} strokeWidth="3" />}
        <line x1={cx} y1={cy} x2={mx} y2={my} stroke={K.acc} strokeWidth="1.5" pointerEvents="none" />
        <circle cx={cx} cy={cy} r="2.5" fill={K.acc} pointerEvents="none" />
        <circle cx={mx} cy={my} r="5" fill={K.warm} stroke="#fff" strokeWidth="1.5" pointerEvents="none" />
        {bars}
      </Svg>
      <Readout>{main}</Readout>
      <Note>{note}</Note>
      <Row><Btn on={t > 0 && t < 1} onClick={() => go(1, 2600, true, 0)}>滚一圈</Btn>{t > 0 && <Btn onClick={() => set(0)}>回到起点</Btn>}</Row>
      <Slider label="r" value={r} min={rmin} max={rmax} step={step} onChange={v => setR(clamp(v, rmin, rmax))} />
    </>
  );
}

// ---------- 几何：半径 / 弦 / 弧 / 圆周角 / 切线 ----------
function clipLine(x, y, dx, dy, x0, y0, x1, y1) {
  let lo = -1e9, hi = 1e9;
  for (const [pp, qq] of [[-dx, x - x0], [dx, x1 - x], [-dy, y - y0], [dy, y1 - y]]) {
    if (Math.abs(pp) < 1e-9) { if (qq < 0) return null; }
    else { const k = qq / pp; if (pp < 0) lo = Math.max(lo, k); else hi = Math.min(hi, k); }
  }
  return lo > hi ? null : [[x + lo * dx, y + lo * dy], [x + hi * dx, y + hi * dy]];
}
const SNAP = [30, 45, 60, 90, 120, 135, 150, 180];
const POLY = { 3: '正三角形', 4: '正方形', 6: '正六边形' };

function Geo({ r0, layers }) {
  const has = k => layers.includes(k);
  const arcOnly = has('arc') && !has('chord') && !has('inscribed');
  const hasIns = has('inscribed');
  const step = r0 >= 2 ? 0.5 : r0 >= 0.5 ? 0.1 : 0.05;
  const u = 100 / r0;
  const rmin = Math.max(step, Math.round((r0 * 0.4) / step) * step), rmax = Math.max(rmin + step, Math.floor((r0 * 1.35) / step) * step);
  const [r, setR] = useState(() => clamp(Math.round(r0 / step) * step, rmin, rmax));
  const H = 300, OX = 170, OY = 150, R = r * u;
  const [g, setG] = useState(() => ({
    A: arcOnly ? 0 : has('inscribed') ? 220 : 210, B: arcOnly ? 60 : has('inscribed') ? 320 : 330, C: 90, q: 40,
    tf: 300, td: 0.6 * r0, px: 1.9 * r0 * Math.cos(40 * D), py: 1.9 * r0 * Math.sin(40 * D),
  }));
  const [ext, setExt] = useState(false);

  const svgRef = useRef(null);
  const rr = useRef(r); rr.current = r;
  const onMove = useCallback((id, pt) => {
    const mx = (pt.x - OX) / u, my = (OY - pt.y) / u, rad = rr.current;
    const len = Math.hypot(mx, my);
    const raw = norm((Math.atan2(my, mx) / D));
    const ang = norm(Math.round(raw));
    setG(prev => {
      if (id === 'q') return { ...prev, q: ang };
      if (id === 'C') return Math.min(norm(ang - prev.A), norm(prev.A - ang), norm(ang - prev.B), norm(prev.B - ang)) < 3 ? prev : { ...prev, C: ang };
      if (id === 'B' && arcOnly) {
        let v = raw; while (v - prev.B > 180) v -= 360; while (prev.B - v > 180) v += 360;
        v = clamp(Math.round(v), 0, 360);
        for (const s of [90, 180, 270, 360]) if (Math.abs(v - s) <= 2) v = s;
        return { ...prev, B: v };
      }
      if (id === 'A' || id === 'B') {
        const other = id === 'A' ? prev.B : prev.A;
        let v = ang;
        const m0 = norm(v - other), m = m0 > 180 ? 360 - m0 : m0;
        for (const s of SNAP) if (Math.abs(m - s) <= 1.5) { const c1 = norm(other + s), c2 = norm(other - s); v = Math.abs(norm(v - c1 + 180) - 180) <= Math.abs(norm(v - c2 + 180) - 180) ? c1 : c2; break; }
        if (norm(v - other) === 0) return prev;
        if (hasIns && norm(v - prev.C) === 0) return prev;
        return { ...prev, [id]: v };
      }
      if (id === 'T') {
        let d = Math.min(len, 136 / u);
        if (Math.abs(d - rad) * u < 6) d = rad;
        return { ...prev, td: d, tf: len * u > 4 ? ang : prev.tf };
      }
      if (id === 'P') {
        let x = clamp(mx, -(OX - 14) / u, (W - 14 - OX) / u), y = clamp(my, -(H - 14 - OY) / u, (OY - 14) / u);
        const l2 = Math.hypot(x, y), need = rad * 1.12;
        if (l2 < need) { const k = need / Math.max(l2, 1e-6); x *= k; y *= k; if (l2 < 1e-6) x = need; }
        return { ...prev, px: x, py: y };
      }
      return prev;
    });
  }, [u, arcOnly, hasIns]);
  const drag = useDrag(svgRef, onMove);

  const S = (a, rad = R) => [OX + rad * Math.cos(a * D), OY - rad * Math.sin(a * D)];
  const arcD = (a1, m, rad = R) => {
    if (m >= 359.99) { const [x0, y0] = S(a1, rad), [x1, y1] = S(a1 + 180, rad); return `M${f1(x0)} ${f1(y0)}A${rad} ${rad} 0 1 0 ${f1(x1)} ${f1(y1)}A${rad} ${rad} 0 1 0 ${f1(x0)} ${f1(y0)}`; }
    const [x0, y0] = S(a1, rad), [x1, y1] = S(a1 + m, rad);
    return `M${f1(x0)} ${f1(y0)}A${f1(rad)} ${f1(rad)} 0 ${m > 180 ? 1 : 0} 0 ${f1(x1)} ${f1(y1)}`;
  };
  const sectorD = (a1, m, rad = R) => (m >= 359.99 ? arcD(a1, m, rad) : `M${OX} ${OY}L${arcD(a1, m, rad).slice(1)}Z`);
  // 顶点 V 处的小角弧（方向用数学角度，取小于 180° 的那一侧）
  const angMark = (V, d1, d2, rad) => {
    let a = d1, m = norm(d2 - d1); if (m > 180) { a = d2; m = 360 - m; }
    const p0 = [V[0] + rad * Math.cos(a * D), V[1] - rad * Math.sin(a * D)], p1 = [V[0] + rad * Math.cos((a + m) * D), V[1] - rad * Math.sin((a + m) * D)];
    return { d: `M${f1(V[0])} ${f1(V[1])}L${f1(p0[0])} ${f1(p0[1])}A${rad} ${rad} 0 0 0 ${f1(p1[0])} ${f1(p1[1])}Z`, mid: a + m / 2 };
  };
  const dir = (P, Q) => Math.atan2(-(Q[1] - P[1]), Q[0] - P[0]) / D;
  const rightMark = (V, u1, u2, s = 9) => `M${f1(V[0] + s * u1[0])} ${f1(V[1] + s * u1[1])}L${f1(V[0] + s * (u1[0] + u2[0]))} ${f1(V[1] + s * (u1[1] + u2[1]))}L${f1(V[0] + s * u2[0])} ${f1(V[1] + s * u2[1])}`;
  const lab = (a, text, color = K.ink, off = 16) => { const [x, y] = S(a, R + off); return <text key={'lab' + text} x={x} y={y + 5} fontSize="15" fontWeight="600" fill={color} textAnchor="middle">{text}</text>; };

  const back = [], front = [], handles = [], reads = [];
  const { A, B, C } = g;
  const PA = S(A), PB = S(B), PC = S(C), O = [OX, OY];

  // 弧：圆周角时取不含 C 的那段；弦时取劣弧；只有 arc 时从 A 逆时针到 B
  let a1 = 0, am = 0;
  if (has('inscribed')) { const m = norm(B - A); if (norm(C - A) < m) { a1 = B; am = 360 - m; } else { a1 = A; am = m; } }
  else if (has('chord')) { const m = norm(B - A); if (m <= 180) { a1 = A; am = m; } else { a1 = B; am = 360 - m; } }
  else if (arcOnly) { a1 = 0; am = B; }

  if (has('arc')) {
    if (am > 0) back.push(<path key="sec" d={sectorD(a1, am)} fill={K.soft} stroke="none" />);
    if (am > 0) front.push(<path key="arc" d={arcD(a1, am)} fill="none" stroke={K.acc} strokeWidth="5" strokeLinecap="round" />);
    const [ex1, ey1] = S(a1), [ex2, ey2] = S(a1 + am);
    front.push(<line key="oa" x1={OX} y1={OY} x2={ex1} y2={ey1} stroke={K.acc} strokeWidth="2" />, <line key="ob" x1={OX} y1={OY} x2={ex2} y2={ey2} stroke={K.acc} strokeWidth="2" />);
    if (am > 0 && am < 360) { const [lx, ly] = S(a1 + am / 2, Math.min(34, R * 0.45)); front.push(<text key="am" x={lx} y={ly + 5} fontSize="13" fontWeight="700" fill={K.acc} textAnchor="middle">{`${am}°`}</text>); }
  }

  if (has('chord')) {
    const m = am, c = 2 * r * Math.sin((m / 2) * D), dd = r * Math.cos((m / 2) * D);
    const M = [(PA[0] + PB[0]) / 2, (PA[1] + PB[1]) / 2];
    front.push(<line key="ch" x1={PA[0]} y1={PA[1]} x2={PB[0]} y2={PB[1]} stroke={K.blue} strokeWidth="3" strokeLinecap="round" />);
    if (m < 179.5 && !has('arc')) {
      const ml = Math.hypot(M[0] - OX, M[1] - OY) || 1, uo = [(OX - M[0]) / ml, (OY - M[1]) / ml];
      const cl = Math.hypot(PB[0] - PA[0], PB[1] - PA[1]) || 1, ua = [(PA[0] - M[0]) / cl * 2, (PA[1] - M[1]) / cl * 2];
      front.push(<line key="om" x1={OX} y1={OY} x2={M[0]} y2={M[1]} stroke={K.warm} strokeWidth="2" strokeDasharray="5 4" />);
      front.push(<line key="oa2" x1={OX} y1={OY} x2={PA[0]} y2={PA[1]} stroke={K.mute} strokeWidth="1.5" />);
      if (ml > 12) front.push(<path key="rm" d={rightMark(M, uo, ua)} fill="none" stroke={K.warm} strokeWidth="1.4" />);
      if (ml > 18) front.push(<text key="dl" x={(OX + M[0]) / 2 + uo[1] * 12} y={(OY + M[1]) / 2 - uo[0] * 12 + 5} fontSize="14" fontWeight="600" fill={K.warm} textAnchor="middle">d</text>);
    }
    front.push(lab(A, 'A', K.blue), lab(B, 'B', K.blue));
    if (has('arc')) {
      let nt = '弦越长，它对的圆心角越大';
      if (m === 60) nt = 'AB = r：△AOB 是等边三角形，6 条这样的弦围成正六边形';
      else if (m >= 30 && 360 % m === 0 && m < 180) nt = `360° ÷ ${m}° = ${360 / m}：${360 / m} 条这样的弦首尾相接，围成${POLY[360 / m] || `正 ${360 / m} 边形`}`;
      else if (m === 180) nt = 'AB 过圆心，是直径，圆心角 180°';
      reads.push({ main: `AB = ${fmt(c)}${Math.abs(c - r) < 0.005 ? ' = r' : ''}，∠AOB = ${m}°`, note: nt });
    } else if (m >= 179.5) {
      reads.push({ main: `AB 过圆心：最长，AB = 2r = ${fmt(2 * r)}`, note: '最长的弦就是直径，d = 2r' });
    } else {
      const d2 = Math.round(dd * dd * 100) / 100, h2 = Math.round((r * r - d2) * 100) / 100;
      reads.push({ main: `弦 AB = ${fmt(c)}，弦心距 d = ${fmt(dd)}`, note: `垂足平分弦；r² = d² + (AB/2)²：${fmt(r * r)} = ${fmt(d2)} + ${fmt(h2)}` });
    }
    handles.push(<Handle key="hA" x={PA[0]} y={PA[1]} onPointerDown={drag('A')} color={K.blue} />, <Handle key="hB" x={PB[0]} y={PB[1]} onPointerDown={drag('B')} color={K.blue} />);
  }

  if (has('inscribed')) {
    const ins = am / 2;
    front.push(<line key="ca" x1={PC[0]} y1={PC[1]} x2={PA[0]} y2={PA[1]} stroke={K.warm} strokeWidth="2.2" />, <line key="cb" x1={PC[0]} y1={PC[1]} x2={PB[0]} y2={PB[1]} stroke={K.warm} strokeWidth="2.2" />);
    if (!has('arc')) front.push(<line key="oa3" x1={OX} y1={OY} x2={PA[0]} y2={PA[1]} stroke={K.acc} strokeWidth="2" />, <line key="ob3" x1={OX} y1={OY} x2={PB[0]} y2={PB[1]} stroke={K.acc} strokeWidth="2" />);
    const mk = angMark(PC, dir(PC, PA), dir(PC, PB), 22);
    front.push(<path key="mc" d={mk.d} fill={K.warmSoft} stroke={K.warm} strokeWidth="1.5" />);
    const [lx, ly] = [PC[0] + 40 * Math.cos(mk.mid * D), PC[1] - 40 * Math.sin(mk.mid * D)];
    front.push(<text key="cv" x={lx} y={ly + 5} fontSize="13" fontWeight="700" fill={K.warm} textAnchor="middle">{`${fmt(ins)}°`}</text>);
    if (!has('arc') && am > 0) {
      front.push(<path key="mo" d={`M${OX} ${OY}L${arcD(a1, am, 18).slice(1)}Z`} fill={K.soft} stroke={K.acc} strokeWidth="1.5" />);
      const [ox2, oy2] = S(a1 + am / 2, 34); front.push(<text key="ov" x={ox2} y={oy2 + 5} fontSize="13" fontWeight="700" fill={K.acc} textAnchor="middle">{`${am}°`}</text>);
    }
    if (!has('chord')) front.push(lab(A, 'A', K.acc), lab(B, 'B', K.acc));
    front.push(lab(C, 'C', K.warm));
    if (am < 180) reads.unshift({ main: `∠ACB = ½∠AOB = ½ × ${am}° = ${fmt(ins)}°`, note: `在优弧上拖 C：∠ACB 一直是 ${fmt(ins)}°` });
    else if (am === 180) reads.unshift({ main: '∠ACB = 90°', note: 'AB 是直径：直径所对的圆周角是直角' });
    else reads.unshift({ main: `∠ACB = ½ × ${am}° = ${fmt(ins)}°`, note: `C 在劣弧上：${fmt(ins)}° + ${fmt(180 - ins)}° = 180°，弦两侧的圆周角互补` });
    if (!has('chord')) handles.push(<Handle key="hA" x={PA[0]} y={PA[1]} onPointerDown={drag('A')} />, <Handle key="hB" x={PB[0]} y={PB[1]} onPointerDown={drag('B')} />);
    handles.push(<Handle key="hC" x={PC[0]} y={PC[1]} onPointerDown={drag('C')} color={K.warm} />);
  }

  if (arcOnly) {
    const n = B, gg = gcd(n, 360) || 1;
    const frac = n === 360 ? '整个圆' : n === 0 ? '0' : `${n / gg}/${360 / gg}`;
    reads.push({ main: n === 0 ? 'n = 0°：还没有扇形' : n === 360 ? 'n = 360°：整个圆' : `n = ${n}°：扇形是整个圆的 ${frac}`,
      note: `弧长 = n/360 × 2πr ≈ ${fmt((3.14 * 2 * r * n) / 360)}，面积 = n/360 × πr² ≈ ${fmt((3.14 * r * r * n) / 360)}` });
    front.push(lab(0, 'A', K.acc));
    handles.push(<Handle key="hB" x={PB[0]} y={PB[1]} onPointerDown={drag('B')} label="B" />);
  }

  if (has('tangent')) {
    if (!ext) {
      const { tf, td } = g, F = S(tf, td * u), tv = [-Math.sin(tf * D), -Math.cos(tf * D)];
      const seg = clipLine(F[0], F[1], tv[0], tv[1], 6, 6, W - 6, H - 6);
      if (seg) front.push(<line key="tl" x1={seg[0][0]} y1={seg[0][1]} x2={seg[1][0]} y2={seg[1][1]} stroke={K.blue} strokeWidth="2.5" />);
      const tang = td === r, cut = td < r;
      if (td * u > 3) {
        front.push(<line key="of" x1={OX} y1={OY} x2={F[0]} y2={F[1]} stroke={tang ? K.acc : K.warm} strokeWidth={tang ? 2.5 : 2} strokeDasharray={tang ? undefined : '5 4'} />);
        const uo = [(OX - F[0]) / (td * u), (OY - F[1]) / (td * u)];
        front.push(<path key="tr" d={rightMark(F, uo, tv)} fill="none" stroke={tang ? K.acc : K.warm} strokeWidth="1.4" />);
        front.push(<text key="td" x={(OX + F[0]) / 2 + uo[1] * 12} y={(OY + F[1]) / 2 - uo[0] * 12 + 5} fontSize="14" fontWeight="600" fill={tang ? K.acc : K.warm} textAnchor="middle">d</text>);
      }
      if (cut) { const k = Math.sqrt(r * r - td * td) * u; for (const sg of [1, -1]) front.push(<circle key={'x' + sg} cx={F[0] + sg * k * tv[0]} cy={F[1] + sg * k * tv[1]} r="5" fill={K.blue} />); }
      if (tang) front.push(<circle key="tp" cx={F[0]} cy={F[1]} r="5" fill={K.acc} />);
      reads.push(cut ? { main: 'd < r：相交，2 个公共点', note: `d = ${fmt(td)}，r = ${fmt(r)}；把直线往外拖` }
        : tang ? { main: 'd = r：相切，只有 1 个公共点', note: '连接圆心和切点：半径 ⊥ 切线' }
          : { main: 'd > r：相离，没有公共点', note: `d = ${fmt(td)}，r = ${fmt(r)}` });
      handles.push(<Handle key="hT" x={F[0]} y={F[1]} onPointerDown={drag('T')} color={K.blue} />);
    } else {
      const L0 = Math.hypot(g.px, g.py) || 1, L = Math.max(L0, r * 1.12), px = (g.px * L) / L0, py = (g.py * L) / L0; // 半径变大时把 P 推到圆外
      const P = [OX + px * u, OY - py * u];
      const th0 = Math.atan2(py, px) / D, al = Math.acos(clamp(r / L, -1, 1)) / D;
      const T1 = S(th0 + al), T2 = S(th0 - al), tl = Math.sqrt(Math.max(0, L * L - r * r));
      front.push(<line key="op" x1={OX} y1={OY} x2={P[0]} y2={P[1]} stroke={K.mute} strokeWidth="1.5" strokeDasharray="5 4" />);
      [[T1, 'A', 1], [T2, 'B', 2]].forEach(([T, nm, i]) => {
        const e = [T[0] + (T[0] - P[0]) * 0.35, T[1] + (T[1] - P[1]) * 0.35];
        const lt = Math.hypot(T[0] - P[0], T[1] - P[1]) || 1, ut = [(P[0] - T[0]) / lt, (P[1] - T[1]) / lt], uo = [(OX - T[0]) / R, (OY - T[1]) / R];
        front.push(<line key={'pt' + i} x1={P[0]} y1={P[1]} x2={e[0]} y2={e[1]} stroke={K.blue} strokeWidth="2.5" />);
        front.push(<line key={'ot' + i} x1={OX} y1={OY} x2={T[0]} y2={T[1]} stroke={K.acc} strokeWidth="2" />);
        front.push(<path key={'rt' + i} d={rightMark(T, uo, ut)} fill="none" stroke={K.acc} strokeWidth="1.4" />);
        front.push(<circle key={'tc' + i} cx={T[0]} cy={T[1]} r="4" fill={K.acc} />);
        const [lx, ly] = S(i === 1 ? th0 + al : th0 - al, R + 15); front.push(<text key={'tn' + i} x={lx} y={ly + 5} fontSize="15" fontWeight="600" fill={K.ink} textAnchor="middle">{nm}</text>);
      });
      front.push(<text key="pn" x={P[0] + 12} y={P[1] - 12} fontSize="15" fontWeight="600" fill={K.ink}>P</text>);
      reads.push({ main: `PA = PB = ${fmt(tl)}`, note: `∠APO = ∠BPO = ${fmt(Math.asin(clamp(r / L, -1, 1)) / D, 1)}°；OA ⊥ PA，OB ⊥ PB` });
      handles.push(<Handle key="hP" x={P[0]} y={P[1]} onPointerDown={drag('P')} color={K.blue} />);
    }
  }

  if (!layers.length) {
    const P = S(g.q), Q = S(g.q + 180);
    front.push(<line key="dia" x1={Q[0]} y1={Q[1]} x2={P[0]} y2={P[1]} stroke={K.mute} strokeWidth="1.5" strokeDasharray="5 4" />);
    front.push(<line key="rad" x1={OX} y1={OY} x2={P[0]} y2={P[1]} stroke={K.acc} strokeWidth="3" />);
    const [lx, ly] = S(g.q + 8, R * 0.55); front.push(<text key="rl" x={lx} y={ly + 5} fontSize="15" fontWeight="700" fill={K.acc} textAnchor="middle">r</text>);
    reads.push({ main: `r = ${fmt(r)}，d = 2r = ${fmt(2 * r)}`, note: `圆心定位置，半径定大小；C = 2πr ≈ ${fmt(6.28 * r)}，S = πr² ≈ ${fmt(3.14 * r * r)}` });
    handles.push(<Handle key="hq" x={P[0]} y={P[1]} onPointerDown={drag('q')} />);
  }

  const first = reads[0] || { main: '', note: '' };
  return (
    <>
      <Svg w={W} h={H} svgRef={svgRef}>
        {back}
        <circle cx={OX} cy={OY} r={R} fill="none" stroke={K.ink} strokeWidth="2" />
        {front}
        <circle cx={OX} cy={OY} r="3.5" fill={K.ink} />
        <text x={OX - 9} y={OY - 7} fontSize="14" fill={K.ink} textAnchor="end">O</text>
        {handles}
      </Svg>
      <Readout>{first.main}</Readout>
      {first.note && <Note>{first.note}</Note>}
      {reads.slice(1).map((x, i) => <Note key={i}>{x.main}{x.note ? '；' + x.note : ''}</Note>)}
      {has('tangent') && <Row><Btn on={!ext} onClick={() => setExt(false)}>直线和圆</Btn><Btn on={ext} onClick={() => setExt(true)}>从圆外一点画切线</Btn></Row>}
      <Slider label="r" value={r} min={rmin} max={rmax} step={step} onChange={v => setR(clamp(v, rmin, rmax))} />
    </>
  );
}

export default function Circle({ p }) {
  const q = p && typeof p === 'object' ? p : {};
  const show = Array.isArray(q.show) ? q.show.filter(x => typeof x === 'string') : typeof q.show === 'string' ? [q.show] : [];
  const r0 = clamp(num(q.r, 3), 0.1, 100);
  const layers = ['chord', 'arc', 'inscribed', 'tangent'].filter(k => show.includes(k));
  const views = [];
  if (show.includes('roll')) views.push('roll');
  if (show.includes('sectors')) views.push('sectors');
  if (layers.length || !views.length) views.push('geo');
  const [v, setV] = useState(views[0]);
  const cur = views.includes(v) ? v : views[0];
  const geoName = layers.includes('inscribed') ? '圆周角' : layers.includes('chord') ? '弦' : layers.includes('arc') ? '扇形' : layers.includes('tangent') ? '切线' : '半径';
  const names = { roll: '滚一圈', sectors: '切开拼', geo: geoName };
  return (
    <Frame>
      {views.length > 1 && <Row>{views.map(k => <Btn key={k} on={cur === k} onClick={() => setV(k)}>{names[k]}</Btn>)}</Row>}
      {cur === 'roll' ? <Roll r0={r0} /> : cur === 'sectors' ? <CircleCut r0={r0} /> : <Geo r0={r0} layers={layers} />}
    </Frame>
  );
}
