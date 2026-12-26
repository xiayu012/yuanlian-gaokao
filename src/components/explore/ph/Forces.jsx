'use client';
// forces：力的合成与分解。拖两个力的箭头。
// 参数：F1([4,0]：大小 N、角度°) F2([3,90]) show(["sum"]；"decomp" 把 F1 沿 x、y 分解；"three" 第三个平衡力)
import { useCallback, useMemo, useRef, useState } from 'react';
import { K, num, clamp, fmt, round, Frame, Svg, Readout, Note, Handle, useDrag } from '../common';

const W = 340;
const list = v => (Array.isArray(v) ? v : typeof v === 'string' ? [v] : []);
function Arrow({ x1, y1, x2, y2, color = K.ink, w = 2.6, dash }) {
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy);
  if (L < 2) return null;
  const ux = dx / L, uy = dy / L, hb = Math.min(10, L * 0.55), hw = hb * 0.45, bx = x2 - ux * hb, by = y2 - uy * hb;
  return (
    <g>
      <line x1={x1} y1={y1} x2={bx} y2={by} stroke={color} strokeWidth={w} strokeDasharray={dash} />
      <polygon points={`${x2},${y2} ${bx - uy * hw},${by + ux * hw} ${bx + uy * hw},${by - ux * hw}`} fill={color} />
    </g>
  );
}
function Tx({ x, y, c = K.ink, a = 'middle', b, s = 14, children }) {
  return <text x={x} y={y} fontSize={s} fill={c} textAnchor={a} fontWeight={b ? 600 : 400} stroke="#fff" strokeWidth={3} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>{children}</text>;
}
const H = 290, ox = 170, oy = 146;
const rad = d => (d * Math.PI) / 180;
const xy = f => [f[0] * Math.cos(rad(f[1])), f[0] * Math.sin(rad(f[1]))];
const nm = d => ((Math.round(d) % 360) + 360) % 360;
const SNAP = []; for (let i = 0; i < 360; i += 5) SNAP.push(i);
[37, 53, 127, 143, 217, 233, 307, 323].forEach(v => SNAP.push(v));
const snapDeg = d => { let best = 0, m = 999; for (const v of SNAP) { const e = Math.abs(((d - v + 540) % 360) - 180); if (e < m) { m = e; best = v; } } return best; };
const read = (v, d) => (Array.isArray(v) ? [clamp(num(v[0], d[0]), 0, 1e5), nm(clamp(num(v[1], d[1]), -3600, 3600))] : d);
const Sub = ({ s }) => <tspan dy="4" fontSize="12">{s}</tspan>;

export default function Forces({ p }) {
  const q = p || {}, vel = !!q.vel, un = vel ? 'm/s' : 'N', nm = vel ? ['船速', '水速', '实际速度'] : ['F₁', 'F₂', 'F合']; // vel：同一张图用来看速度的合成
  const show = q.show === undefined || !list(q.show).length ? ['sum'] : list(q.show);
  const sum = show.includes('sum'), dec = show.includes('decomp'), three = show.includes('three');
  const two = sum || three || !dec; // 只看分解时不画 F2
  const [f, setF] = useState({ a: read(q.F1, [4, 0]), b: read(q.F2, [3, 90]) });
  // 比例尺按起始的力定一次
  const { S, step, Fm } = useMemo(() => {
    const a = xy(f.a), b = two ? xy(f.b) : [0, 0], r = [a[0] + b[0], a[1] + b[1]];
    const pts = [a, b, ...(two ? [r] : [])];
    const big = Math.max(f.a[0], two ? f.b[0] : 0, 1e-3);
    const s = 0.86 * Math.min(...pts.map(v => Math.min(140 / Math.max(Math.abs(v[0]), 1e-6), 118 / Math.max(Math.abs(v[1]), 1e-6))), 105 / big);
    const e = 10 ** Math.floor(Math.log10(big / 20)), m = big / 20 / e;
    return { S: s, step: big <= 12 && big > 1 ? 0.5 : (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * e, Fm: big };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const svgRef = useRef(null);
  const onMove = useCallback((id, s) => {
    const x = (s.x - ox) / S, y = (oy - s.y) / S;
    const n = [Math.max(step, round(Math.round(Math.hypot(x, y) / step) * step, 6)), snapDeg((Math.atan2(y, x) * 180) / Math.PI)];
    setF(o => {
      const w = { ...o, [id]: n }, A = xy(w.a), B = two ? xy(w.b) : [0, 0], z = xy(n);
      const ok = v => Math.abs(v[0]) * S <= 150 && Math.abs(v[1]) * S <= 126; // 力和合力都不出画面
      return ok(z) && ok([A[0] + B[0], A[1] + B[1]]) ? w : o;
    });
  }, [S, step, two]);
  const drag = useDrag(svgRef, onMove);

  const A = xy(f.a), B = xy(f.b), R = [A[0] + B[0], A[1] + B[1]];
  let Rm = Math.hypot(R[0], R[1]); if (Rm < 1e-6 * Fm) Rm = 0;
  let th = Math.abs(f.a[1] - f.b[1]); if (th > 180) th = 360 - th;
  const X = v => ox + v * S, Y = v => oy - v * S;
  const ang = (u, v) => { const l = Math.hypot(...u) * Math.hypot(...v); return l < 1e-9 ? 0 : (Math.acos(clamp((u[0] * v[0] + u[1] * v[1]) / l, -1, 1)) * 180) / Math.PI; };
  // 名字放在箭头尖的外侧，并朝背离合力的一边让开
  const tag = (u, away) => {
    const L = Math.hypot(...u) || 1, ux = u[0] / L, uy = u[1] / L;
    const s = away ? (ux * away[1] - uy * away[0] > 0 ? 1 : -1) : 0;
    const px = X(u[0]) + ux * (away ? 8 : 18) + uy * s * 20, py = Y(u[1]) - uy * (away ? 8 : 18) + ux * s * 20;
    return [clamp(px, 14, W - 16), clamp(py + 5, 16, H - 8)];
  };
  const la = tag(A, two ? (Rm > 0 && ang(A, R) > 1 ? R : [-A[1], A[0]]) : null);
  const lb = tag(B, Rm > 0 && ang(B, R) > 1 ? R : [B[1], -B[0]]);
  const lr = tag(R), l3 = tag([-R[0], -R[1]]);
  // 夹角弧
  const arc = () => {
    let d = f.b[1] - f.a[1]; while (d > 180) d -= 360; while (d < -180) d += 360;
    const r = 24, a1 = rad(f.a[1]), a2 = rad(f.a[1] + d);
    return `M${ox + r * Math.cos(a1)} ${oy - r * Math.sin(a1)}A${r} ${r} 0 0 ${d > 0 ? 0 : 1} ${ox + r * Math.cos(a2)} ${oy - r * Math.sin(a2)}`;
  };
  const lo = Math.abs(f.a[0] - f.b[0]), hi = f.a[0] + f.b[0];
  const ap = v => (Math.abs(v - round(v, 1)) < 1e-9 ? '=' : '≈') + ` ${fmt(v, 1)} N`;
  const comp = (fn, v) => <>F<sub>1{fn === 'cos' ? 'x' : 'y'}</sub> = {fmt(f.a[0])}{fn}{f.a[1]}° {ap(v)}</>;

  return (
    <Frame>
      <Svg w={W} h={H} svgRef={svgRef}>
        <g pointerEvents="none">
          <line x1={10} x2={330} y1={oy} y2={oy} stroke={K.line} strokeWidth="1.4" />
          <line x1={ox} x2={ox} y1={10} y2={H - 8} stroke={K.line} strokeWidth="1.4" />
          {dec && <><Tx x={326} y={oy + 18} c={K.mute}>x</Tx><Tx x={ox - 12} y={20} c={K.mute}>y</Tx></>}
          {two && f.a[0] > 0 && f.b[0] > 0 && th > 0 && <path d={arc()} fill="none" stroke={K.mute} strokeWidth="1.5" />}
          {two && (
            <g stroke={K.mute} strokeWidth="1.5" strokeDasharray="5 4">
              <line x1={X(A[0])} y1={Y(A[1])} x2={X(R[0])} y2={Y(R[1])} /><line x1={X(B[0])} y1={Y(B[1])} x2={X(R[0])} y2={Y(R[1])} />
            </g>
          )}
          {dec && (
            <g>
              <g stroke={K.mute} strokeWidth="1.5" strokeDasharray="5 4"><line x1={X(A[0])} y1={Y(A[1])} x2={X(A[0])} y2={oy} /><line x1={X(A[0])} y1={Y(A[1])} x2={ox} y2={Y(A[1])} /></g>
              <Arrow x1={ox} y1={oy} x2={X(A[0])} y2={oy} color={K.acc2} w={3} />
              <Arrow x1={ox} y1={oy} x2={ox} y2={Y(A[1])} color={K.acc2} w={3} />
              {Math.abs(A[0]) * S > 16 && Math.abs(A[1]) * S > 6 && <Tx x={X(A[0] * 0.6)} y={oy + (A[1] >= 0 ? 20 : -9)} c={K.acc2} b s={15}>F<Sub s="1x" /></Tx>}
              {Math.abs(A[1]) * S > 16 && Math.abs(A[0]) * S > 6 && <Tx x={ox + (A[0] >= 0 ? -17 : 17)} y={Y(A[1] * 0.6) + 5} c={K.acc2} b s={15}>F<Sub s="1y" /></Tx>}
            </g>
          )}
          {sum && Rm > 0 && <Arrow x1={ox} y1={oy} x2={X(R[0])} y2={Y(R[1])} color={K.warm} w={3.4} />}
          {three && Rm > 0 && <Arrow x1={ox} y1={oy} x2={X(-R[0])} y2={Y(-R[1])} color={K.ink} w={3.4} />}
          <Arrow x1={ox} y1={oy} x2={X(A[0])} y2={Y(A[1])} color={K.acc} w={3} />
          {two && <Arrow x1={ox} y1={oy} x2={X(B[0])} y2={Y(B[1])} color={K.blue} w={3} />}
          <circle cx={ox} cy={oy} r={4} fill={K.ink} />
          <Tx x={la[0]} y={la[1]} c={K.acc} b s={16}>{vel ? nm[0] : <>F<Sub s="1" /></>}</Tx>
          {two && <Tx x={lb[0]} y={lb[1]} c={K.blue} b s={16}>{vel ? nm[1] : <>F<Sub s="2" /></>}</Tx>}
          {sum && Rm * S > 12 && <Tx x={lr[0]} y={lr[1]} c={K.warm} b s={16}>{vel ? nm[2] : <>F<Sub s="合" /></>}</Tx>}
          {three && Rm * S > 12 && <Tx x={l3[0]} y={l3[1]} b s={16}>F<Sub s="3" /></Tx>}
        </g>
        <Handle x={X(A[0])} y={Y(A[1])} r={5} color={K.acc} onPointerDown={drag('a')} />
        {two && <Handle x={X(B[0])} y={Y(B[1])} r={5} color={K.blue} onPointerDown={drag('b')} />}
      </Svg>
      {two ? (
        <>
          <Readout>{three && !sum ? (Rm ? `F₃ = ${fmt(Rm)} N 时三力平衡` : 'F₁、F₂ 已经平衡') : `${nm[2]} = ${fmt(Rm)} ${un}`}</Readout>
          <Note>{nm[0]} = {fmt(f.a[0])} {un}，{nm[1]} = {fmt(f.b[0])} {un}，夹角 {fmt(th)}°</Note>
          {three ? <Note>F₃ 与 F₁、F₂ 的合力等大、反向</Note> : !p?.basic && <><Note>{Rm ? `${nm[2]}与${vel ? '' : ' '}${nm[0]}成 ${fmt(ang(R, A), 1)}°` : ''}</Note><Note>只转方向时，{nm[2]}在 {fmt(lo)}～{fmt(hi)} {un} 之间变</Note></>}
          {dec && <Note>{comp('cos', A[0])}，{comp('sin', A[1])}</Note>}
        </>
      ) : (
        <><Readout>{comp('cos', A[0])}</Readout><Readout>{comp('sin', A[1])}</Readout><Note>两个分力合起来的效果与 F₁ 相同</Note></>
      )}
      <Note>拖动箭头的端点</Note>
    </Frame>
  );
}
