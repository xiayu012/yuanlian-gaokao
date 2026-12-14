'use client';
// 圆锥曲线（kind: conic）：椭圆、双曲线、抛物线的定义和性质
// 参数：type "ellipse"/"hyperbola"/"parabola"，a (4)，b (3)，p (2)，
// show：可含 "foci" "sum"(到两焦点距离和/差；抛物线是到焦点距离=到准线距离) "directrix" "asym"。
// 不写 show 时默认 ["foci","sum"]（抛物线再加 "directrix"）。
// 椭圆 x²/a²+y²/b²=1（b>a 时焦点在 y 轴上），双曲线 x²/a²−y²/b²=1，抛物线 y²=2px。
// 学生可以：拖曲线上的点 P；拖滑块改 a、b、p。
import { useCallback, useId, useMemo, useRef, useState } from 'react';
import { Frame, Svg, Readout, Note, Slider, Handle, useDrag, K, num, clamp, fmt } from './common';

const W = 340, PAD = 14;
const isF = Number.isFinite;
const r2 = v => Math.round(v * 100) / 100;
const sq = v => v * v;
// 根号形式：c² 是整数但不是平方数时写 √n
function rootStr(c2) {
  if (c2 < 1e-12) return '0';
  const c = Math.sqrt(c2), r = Math.round(c);
  if (Math.abs(c - r) < 1e-9) return String(r);
  const n = Math.round(c2);
  if (Math.abs(c2 - n) < 1e-9) {
    let k = 1, m = n; // n = k²·m
    for (let i = Math.floor(Math.sqrt(n)); i > 1; i--) if (n % (i * i) === 0) { k = i; m = n / (i * i); break; }
    return (k > 1 ? k : '') + '√' + m;
  }
  return '≈' + fmt(c);
}
const approx = v => (Math.abs(v - Math.round(v * 100) / 100) > 1e-7 ? '≈' : '') + fmt(v);
function ratioStr(b, a) {
  const r = b / a;
  if (Math.abs(r - Math.round(r)) < 1e-9) return fmt(r);
  const g = (x, y) => (y < 1e-9 ? x : g(y, x % y));
  const ia = Math.round(a * 2), ib = Math.round(b * 2);
  if (Math.abs(a * 2 - ia) < 1e-9 && Math.abs(b * 2 - ib) < 1e-9) { const d = g(ib, ia); return `${ib / d}/${ia / d}`; }
  return approx(r);
}
const sqStr = v => { const q = sq(v); return Math.abs(q - Math.round(q * 100) / 100) < 1e-9 ? fmt(q) : '(' + fmt(v) + ')²'; };
const term = (n, v) => (Math.abs(sq(v) - 1) < 1e-12 ? n + '²' : `${n}²/${sqStr(v)}`);
const eqs = (n, t) => (t[0] === '≈' ? `${n} ≈ ${t.slice(1)}` : `${n} = ${t}`);

function sliderRange(v0, lo) {
  const st = Math.abs(v0 * 2 - Math.round(v0 * 2)) < 1e-9 ? 0.5 : 0.1;
  return { lo, hi: Math.max(Math.ceil(v0) + 1, 3), st };
}

export default function Conic({ p }) {
  p = p && typeof p === 'object' ? p : {};
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const type = ['ellipse', 'hyperbola', 'parabola'].includes(p.type) ? p.type : 'ellipse';
  const a0 = clamp(Math.abs(num(p.a, 4)) || 4, 0.5, 20), b0 = clamp(Math.abs(num(p.b, 3)) || 3, 0.5, 20), p0 = clamp(Math.abs(num(p.p, 2)) || 2, 0.25, 20);
  const rawShow = Array.isArray(p.show) ? p.show : typeof p.show === 'string' ? [p.show] : null;
  const show = (rawShow || (type === 'parabola' ? ['foci', 'sum', 'directrix'] : ['foci', 'sum'])).map(String);
  const has = k => show.includes(k);

  // 固定视野（拖滑块时不缩放，大小变化才看得出来）
  const view = useMemo(() => {
    const ra = sliderRange(a0, 0.5), rb = sliderRange(b0, 0.5);
    let x0, x1, ey;
    if (type === 'parabola') {
      x0 = -(Math.max(p0 + 1, 3) / 2 + 1); x1 = x0 + Math.max(10, 5.5 * p0);
      ey = ((x1 - x0) / 2) * 0.82;
    } else if (type === 'hyperbola') {
      const E = Math.sqrt(sq(ra.hi) + sq(rb.hi)) + 0.6;
      x0 = -E; x1 = E; ey = E * 0.82;
    } else {
      const E = Math.max(ra.hi, rb.hi) + 0.8;
      x0 = -E; x1 = E; ey = E * 0.86;
    }
    const k = (W - 2 * PAD) / (x1 - x0);
    const H = Math.round(2 * ey * k + 2 * PAD);
    const rp = { lo: 0.5, hi: Math.max(Math.ceil(p0) + 2, 4), st: Math.abs(p0 * 2 - Math.round(p0 * 2)) < 1e-9 ? 0.5 : 0.1 };
    return { x0, x1, ey, k, H, ra, rb, rp };
  }, [type, a0, b0, p0]);
  const { x0, x1, ey, k, H, ra, rb, rp } = view;
  const X = x => PAD + (x - x0) * k, Y = y => H / 2 - y * k;
  const ix = px => x0 + (px - PAD) / k, iy = py => (H / 2 - py) / k;

  const [a, setA] = useState(clamp(a0, ra.lo, ra.hi));
  const [b, setB] = useState(clamp(b0, rb.lo, rb.hi));
  const [pp, setP] = useState(clamp(p0, rp.lo, rp.hi));
  // P 的参数：椭圆用角 t，双曲线用 u 和分支，抛物线用纵坐标
  const [t, setT] = useState(type === 'parabola' ? Math.min(1.5 * p0, ey * 0.7) : type === 'hyperbola' ? 0.7 : Math.PI / 3);
  const [br, setBr] = useState(1);

  const svgRef = useRef(null);
  const ctx = useRef(null);
  ctx.current = { type, a, b, ey, ix, iy };
  const onMove = useCallback((id, pt) => {
    const c = ctx.current;
    const mx = c.ix(pt.x), my = c.iy(pt.y);
    if (!isF(mx) || !isF(my)) return;
    if (c.type === 'ellipse') setT(Math.atan2(my / c.b, mx / c.a));
    else if (c.type === 'hyperbola') {
      if (Math.abs(mx) > 1e-6) setBr(mx > 0 ? 1 : -1);
      setT(clamp(Math.asinh(my / c.b), -Math.asinh((c.ey * 0.95) / c.b), Math.asinh((c.ey * 0.95) / c.b)));
    } else setT(clamp(my, -c.ey * 0.95, c.ey * 0.95));
  }, []);
  const drag = useDrag(svgRef, onMove);

  // ---------- 几何 ----------
  let P, F1, F2, curve, c2 = 0, e = 0, dirs = [], eq = '', sumText = '', dirText = '', asymText = '';
  const segs = []; // 要画的线段 {x1,y1,x2,y2,color,label}
  if (type === 'ellipse') {
    const vert = b > a; // 焦点在 y 轴上
    const A = Math.max(a, b);
    c2 = Math.abs(sq(a) - sq(b));
    const c = Math.sqrt(c2);
    e = c / A;
    P = [a * Math.cos(t), b * Math.sin(t)];
    F1 = vert ? [0, -c] : [-c, 0]; F2 = vert ? [0, c] : [c, 0];
    if (c > 1e-9) dirs = vert ? [{ y: -sq(A) / c }, { y: sq(A) / c }] : [{ x: -sq(A) / c }, { x: sq(A) / c }];
    curve = <ellipse cx={X(0)} cy={Y(0)} rx={a * k} ry={b * k} fill="none" stroke={K.acc} strokeWidth="2.6" />;
    eq = `${term('x', a)} + ${term('y', b)} = 1`;
    const d1 = Math.hypot(P[0] - F1[0], P[1] - F1[1]), d2 = Math.hypot(P[0] - F2[0], P[1] - F2[1]);
    sumText = c < 1e-9
      ? `a = b 时是圆：|PO| = ${fmt(a)}，两个焦点重合在圆心`
      : `|PF₁| + |PF₂| = ${fmt(d1)} + ${fmt(2 * A - r2(d1))} = ${fmt(2 * A)} = 2${vert ? 'b' : 'a'}`; // 两位小数显示时让和对得上
    if (dirs.length) {
      const dd = vert ? Math.abs(P[1] - dirs[1].y) : Math.abs(P[0] - dirs[1].x);
      dirText = `|PF₂| ÷ d = ${fmt(d2)} ÷ ${fmt(dd)} = ${fmt(d2 / dd)} = e`;
    } else dirText = '圆没有准线（e = 0）';
    if (has('sum')) {
      segs.push({ a: P, b: F1, color: K.warm, label: fmt(d1) });
      segs.push({ a: P, b: F2, color: K.blue, label: c < 1e-9 ? '' : fmt(2 * A - r2(d1)) });
    }
    if (has('directrix') && dirs.length) {
      const D = vert ? [P[0], dirs[1].y] : [dirs[1].x, P[1]];
      segs.push({ a: P, b: D, color: K.mute, dash: true, label: 'd' });
      if (!has('sum')) segs.push({ a: P, b: F2, color: K.blue, label: fmt(d2) });
    }
  } else if (type === 'hyperbola') {
    c2 = sq(a) + sq(b);
    const c = Math.sqrt(c2);
    e = c / a;
    const uMax = Math.min(Math.asinh((0.95 * ey) / b), Math.acosh(Math.max(1, (0.95 * x1) / a)));
    const u = clamp(t, -uMax, uMax);
    P = [br * a * Math.cosh(u), b * Math.sinh(u)];
    F1 = [-c, 0]; F2 = [c, 0];
    dirs = [{ x: -sq(a) / c }, { x: sq(a) / c }];
    const U = Math.asinh((ey * 1.3) / b);
    const branch = s => {
      const pts = [];
      for (let i = 0; i <= 120; i++) { const u = -U + (2 * U * i) / 120; pts.push(`${X(s * a * Math.cosh(u)).toFixed(1)} ${Y(b * Math.sinh(u)).toFixed(1)}`); }
      return 'M' + pts.join('L');
    };
    curve = <path d={branch(1) + branch(-1)} fill="none" stroke={K.acc} strokeWidth="2.6" />;
    eq = `${term('x', a)} − ${term('y', b)} = 1`;
    const d1 = Math.hypot(P[0] - F1[0], P[1] - F1[1]), d2 = Math.hypot(P[0] - F2[0], P[1] - F2[1]);
    sumText = br > 0
      ? `|PF₁| − |PF₂| = ${fmt(d1)} − ${fmt(r2(d1) - 2 * a)} = ${fmt(2 * a)} = 2a`
      : `|PF₂| − |PF₁| = ${fmt(d2)} − ${fmt(r2(d2) - 2 * a)} = ${fmt(2 * a)} = 2a`;
    const Fn = br > 0 ? F2 : F1, dn = br > 0 ? dirs[1] : dirs[0], dF = br > 0 ? d2 : d1, nm = br > 0 ? '₂' : '₁';
    const dd = Math.abs(P[0] - dn.x);
    dirText = `|PF${nm}| ÷ d = ${fmt(dF)} ÷ ${fmt(dd)} = ${fmt(dF / dd)} = e`;
    const rs = ratioStr(b, a);
    asymText = `渐近线 y = ±${rs === '1' ? '' : rs.includes('/') ? '(' + rs + ')' : rs.replace('≈', '')}x`;
    if (has('sum')) {
      segs.push({ a: P, b: F1, color: K.warm, label: br > 0 ? fmt(d1) : fmt(r2(d2) - 2 * a) });
      segs.push({ a: P, b: F2, color: K.blue, label: br > 0 ? fmt(r2(d1) - 2 * a) : fmt(d2) });
    }
    if (has('directrix')) {
      segs.push({ a: P, b: [dn.x, P[1]], color: K.mute, dash: true, label: 'd' });
      if (!has('sum')) segs.push({ a: P, b: Fn, color: br > 0 ? K.blue : K.warm, label: fmt(dF) });
    }
  } else {
    e = 1;
    const yMax = Math.min(0.95 * ey, Math.sqrt(2 * pp * 0.95 * x1));
    const y = clamp(t, -yMax, yMax);
    P = [sq(y) / (2 * pp), y];
    F1 = [pp / 2, 0]; F2 = null;
    dirs = [{ x: -pp / 2 }];
    const pts = [];
    for (let i = 0; i <= 120; i++) { const yy = -ey * 1.3 + (2.6 * ey * i) / 120; pts.push(`${X(sq(yy) / (2 * pp)).toFixed(1)} ${Y(yy).toFixed(1)}`); }
    curve = <path d={'M' + pts.join('L')} fill="none" stroke={K.acc} strokeWidth="2.6" />;
    eq = `y² = ${fmt(2 * pp)}x`;
    const dF = Math.hypot(P[0] - F1[0], P[1] - F1[1]), dd = P[0] + pp / 2;
    sumText = `|PF| = ${fmt(dF)}，P 到准线的距离 d = ${fmt(dd)}`;
    dirText = `|PF| ÷ d = 1 = e`;
    if (has('sum') || has('directrix')) {
      segs.push({ a: P, b: F1, color: K.warm, label: fmt(dF) });
      segs.push({ a: P, b: [-pp / 2, P[1]], color: K.blue, label: fmt(dd) });
    }
  }
  const showDir = has('directrix') || (type === 'parabola' && has('sum'));
  const showFoci = has('foci') || has('sum');

  // 读数
  const cStr = type === 'parabola' ? '' : rootStr(c2);
  const params = type === 'parabola'
    ? `p = ${fmt(pp)}，焦点 (${fmt(pp / 2)}, 0)，准线 x = −${fmt(pp / 2)}`
    : `a = ${fmt(a)}，b = ${fmt(b)}，${eqs('c', cStr)}，${eqs('e', approx(e))}`;
  let main = eq, note = params;
  if (has('sum')) { main = sumText; note = eq + '；' + params; }
  else if (has('directrix')) { main = dirText; note = eq + '；' + params; }
  else if (has('asym') && type === 'hyperbola') { main = asymText; note = eq + '；' + params; }
  if (has('asym') && type === 'hyperbola' && main !== asymText) note = asymText + '；' + note;

  // 坐标网格
  const gx = [], gy = [];
  const gst = x1 - x0 <= 18 ? 1 : x1 - x0 <= 40 ? 2 : 5;
  for (let v = Math.ceil(x0 / gst) * gst; v <= x1; v += gst) gx.push(v);
  for (let v = Math.ceil(-ey / gst) * gst; v <= ey; v += gst) gy.push(v);
  const lst = gst * (x1 - x0 > 16 * gst ? 4 : 2);
  const clipId = 'cc' + uid;
  const L = PAD, R = W - PAD, T = PAD, B = H - PAD;

  return (
    <Frame>
      <Svg w={W} h={H} svgRef={svgRef}>
        <defs><clipPath id={clipId}><rect x={L} y={T} width={R - L} height={B - T} /></clipPath></defs>
        <g pointerEvents="none">
          {gx.map(v => <line key={'gx' + v} x1={X(v)} x2={X(v)} y1={T} y2={B} stroke={K.grid} />)}
          {gy.map(v => <line key={'gy' + v} y1={Y(v)} y2={Y(v)} x1={L} x2={R} stroke={K.grid} />)}
          <line x1={L} x2={R + 4} y1={Y(0)} y2={Y(0)} stroke={K.mute} strokeWidth="1.5" />
          {x0 <= 0 && <line x1={X(0)} x2={X(0)} y1={B} y2={T - 4} stroke={K.mute} strokeWidth="1.5" />}
          <path d={`M${R + 6} ${Y(0)}l-8 -4v8z`} fill={K.mute} />
          {x0 <= 0 && <path d={`M${X(0)} ${T - 6}l-4 8h8z`} fill={K.mute} />}
          <text x={R + 2} y={Y(0) - 8} fontSize="13" fill={K.mute} fontStyle="italic" textAnchor="end">x</text>
          {x0 <= 0 && <text x={X(0) + 7} y={T + 6} fontSize="13" fill={K.mute} fontStyle="italic">y</text>}
          {gx.filter(v => v !== 0 && v % lst === 0).map(v => <text key={'lx' + v} x={X(v)} y={Y(0) + 15} fontSize="11" fill={K.mute} textAnchor="middle" stroke="#fff" strokeWidth="3" paintOrder="stroke">{fmt(v)}</text>)}
          {gy.filter(v => v !== 0 && v % lst === 0).map(v => <text key={'ly' + v} x={X(0) - 5} y={Y(v) + 4} fontSize="11" fill={K.mute} textAnchor="end" stroke="#fff" strokeWidth="3" paintOrder="stroke">{fmt(v)}</text>)}
          <text x={X(0) - 5} y={Y(0) + 15} fontSize="11" fill={K.mute} textAnchor="end">O</text>

          <g clipPath={`url(#${clipId})`}>
            {/* 渐近线 */}
            {has('asym') && type === 'hyperbola' && [1, -1].map(s => (
              <line key={'as' + s} x1={X(x0)} x2={X(x1)} y1={Y((s * b * x0) / a)} y2={Y((s * b * x1) / a)} stroke={K.mute} strokeWidth="1.3" strokeDasharray="6 5" />
            ))}
            {has('asym') && type === 'hyperbola' && (
              <rect x={X(-a)} y={Y(b)} width={2 * a * k} height={2 * b * k} fill="none" stroke={K.line} strokeDasharray="3 4" />
            )}
            {/* 准线 */}
            {showDir && dirs.map((d, i) => ('x' in d
              ? <line key={'d' + i} x1={X(d.x)} x2={X(d.x)} y1={T} y2={B} stroke={K.ink} strokeWidth="1.3" strokeDasharray="6 5" opacity="0.6" />
              : <line key={'d' + i} y1={Y(d.y)} y2={Y(d.y)} x1={L} x2={R} stroke={K.ink} strokeWidth="1.3" strokeDasharray="6 5" opacity="0.6" />))}
            {curve}
            {segs.map((sgm, i) => (
              <line key={'s' + i} x1={X(sgm.a[0])} y1={Y(sgm.a[1])} x2={X(sgm.b[0])} y2={Y(sgm.b[1])} stroke={sgm.color} strokeWidth={sgm.dash ? 1.6 : 2.4} strokeDasharray={sgm.dash ? '4 4' : undefined} />
            ))}
          </g>
          {showDir && dirs.map((d, i) => ('x' in d
            ? (d.x > x0 && d.x < x1 ? <text key={'dt' + i} x={X(d.x) + (d.x >= 0 ? 4 : -4)} y={T + 12} fontSize="12" fill={K.ink} textAnchor={d.x >= 0 ? 'start' : 'end'} stroke="#fff" strokeWidth="3" paintOrder="stroke">x = {d.x < 0 ? '−' : ''}{type === 'parabola' ? 'p/2' : 'a²/c'}</text> : null)
            : (Math.abs(d.y) < ey ? <text key={'dt' + i} x={R - 2} y={Y(d.y) - 5} fontSize="12" fill={K.ink} textAnchor="end" stroke="#fff" strokeWidth="3" paintOrder="stroke">y = {d.y < 0 ? '−' : ''}b²/c</text> : null)))}
          {segs.filter(sgm => sgm.label).map((sgm, i) => {
            const mx = (X(sgm.a[0]) + X(sgm.b[0])) / 2, my = (Y(sgm.a[1]) + Y(sgm.b[1])) / 2;
            return <text key={'sl' + i} x={clamp(mx, L + 12, R - 12)} y={clamp(my - 6, T + 10, B - 4)} fontSize="12" fill={sgm.color === K.mute ? K.ink : sgm.color} textAnchor="middle" fontWeight="600" stroke="#fff" strokeWidth="3" paintOrder="stroke">{sgm.label}</text>;
          })}
          {/* 焦点 */}
          {showFoci && [F1, F2].filter(Boolean).map((F, i) => (
            <g key={'f' + i}>
              <circle cx={X(F[0])} cy={Y(F[1])} r={4.5} fill={K.ink} />
              <text x={X(F[0]) + (type === 'ellipse' && b > a ? 8 : 0)} y={Y(F[1]) + (type === 'ellipse' && b > a ? 4 : 18)} fontSize="13" fill={K.ink} textAnchor={type === 'ellipse' && b > a ? 'start' : 'middle'} fontWeight="600" stroke="#fff" strokeWidth="3" paintOrder="stroke">
                {type === 'parabola' ? 'F' : i === 0 ? 'F₁' : 'F₂'}
              </text>
            </g>
          ))}
        </g>
        {<Handle x={X(P[0])} y={Y(P[1])} onPointerDown={drag('P')} label="P" />}
      </Svg>
      <Readout>{main}</Readout>
      <Note>{note}</Note>
      {type === 'parabola'
        ? <Slider label="p" value={pp} min={rp.lo} max={rp.hi} step={rp.st} onChange={setP} />
        : (
          <>
            <Slider label="a" value={a} min={ra.lo} max={ra.hi} step={ra.st} onChange={setA} />
            <Slider label="b" value={b} min={rb.lo} max={rb.hi} step={rb.st} onChange={setB} />
          </>
        )}
    </Frame>
  );
}
