'use client';
// bfield：带电粒子在匀强磁场里做匀速圆周运动（取 m = |q| = 1，r = v/B，T = 2π/B）。
// 参数：mode "free" 整圆 / "half" 单边界，拖入射方向 / "strip" 条形区域，垂直边界射入 / "circle" 圆形区域，正对圆心射入
//       v(1) B(1) q(1 正电荷，-1 负电荷) w(2：条形宽度或圆形区域半径)
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { K, num, clamp, fmt, Frame, Svg, Readout, Note, Row, Btn, Slider, Handle, useDrag } from '../common';

const W = 340, H = 250, D = Math.PI / 180;
function Arrow({ x, y, dx, dy, color, w = 2.6 }) {
  const L = Math.hypot(dx, dy); if (L < 2) return null;
  const ux = dx / L, uy = dy / L, h = Math.min(11, L * 0.55), bx = x + dx - ux * h, by = y + dy - uy * h, q = h * 0.45;
  return <g><line x1={x} y1={y} x2={bx} y2={by} stroke={color} strokeWidth={w} strokeLinecap="round" /><polygon points={`${x + dx},${y + dy} ${bx - uy * q},${by + ux * q} ${bx + uy * q},${by - ux * q}`} fill={color} /></g>;
}
const T = ({ x, y, children, c = K.ink, a = 'middle', s = 15 }) => (
  <text x={x} y={y} fontSize={s} fill={c} fontWeight="600" textAnchor={a} stroke="#fff" strokeWidth={3.5} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>{children}</text>
);
const pos = (v, d) => { const t = num(v, d); return Number.isFinite(t) && t !== 0 ? clamp(Math.abs(t), 0.2, 20) : d; };

export default function Bfield({ p = {} }) {
  p = p && typeof p === 'object' ? p : {};
  const mode = ['free', 'half', 'strip', 'circle'].includes(p.mode) ? p.mode : 'free';
  const v0 = pos(p.v, 1), b0 = pos(p.B, 1), w = pos(p.w, 2);
  const vM = Math.max(3, Math.ceil(v0 * 1.5)), bM = Math.max(2, Math.ceil(b0 * 1.5));
  const [v, setV] = useState(v0);
  const [B, setB] = useState(b0);
  const [q, setQ] = useState(num(p.q, 1) < 0 ? -1 : 1);
  const [into, setInto] = useState(true); // 磁场垂直纸面向里
  const [th, setTh] = useState(60); // half：速度与边界的夹角
  const [u, setU] = useState(0); // 过程 0～1
  const [run, setRun] = useState(false);
  const svgRef = useRef(null), clip = 'bf' + useId().replace(/[^a-zA-Z0-9_-]/g, '');

  const r = v / B, s = q * (into ? 1 : -1); // s=1：逆时针转
  // —— 比例和入射点（像素）——
  let S, x0, y0, dir;
  if (mode === 'free') { S = Math.min(60, 92 / r); x0 = 170; y0 = 125 + s * r * S; dir = 0; }
  else if (mode === 'half') { S = Math.min(60, 72 / r); x0 = s > 0 ? 205 : 135; y0 = 154; dir = th * D; }
  else if (mode === 'strip') { S = 105 / w; x0 = 120; y0 = s > 0 ? 234 : 16; dir = 0; }
  else { S = 92 / w; x0 = 78; y0 = 125; dir = 0; }
  // 总转角
  const turn = mode === 'free' ? 2 * Math.PI : mode === 'half' ? (s > 0 ? 2 * Math.PI - 2 * dir : 2 * dir)
    : mode === 'strip' ? (r <= w + 1e-9 ? Math.PI : Math.asin(w / r)) : 2 * Math.atan(w / r);
  const R = r * S, cx = x0 - s * R * Math.sin(dir), cy = y0 - s * R * Math.cos(dir); // 圆心（屏幕坐标，y 向下）
  const at = f => { // 转过 f 弧度后的位置和速度方向
    const d = dir + s * Math.min(f, turn), over = Math.max(0, f - turn) * R;
    return { x: cx + s * R * Math.sin(d) + over * Math.cos(d), y: cy + s * R * Math.cos(d) - over * Math.sin(d), d };
  };
  const ext = mode === 'free' ? 0 : 60 / R, tot = turn + ext, f = u * tot, P = at(f), out = f > turn + 1e-6 && mode !== 'free', E = at(turn);
  const path = (a, b) => { const n = Math.max(2, Math.ceil((b - a) / 0.05)), o = []; for (let i = 0; i <= n; i++) { const c = at(a + ((b - a) * i) / n); o.push(`${c.x.toFixed(1)},${c.y.toFixed(1)}`); } return o.join(' '); };

  const dur = Math.max(0.7, tot / (B * (Math.PI / 2))); // B 相同，转一圈用时相同
  useEffect(() => {
    if (!run) return undefined;
    let id, last = null;
    const step = ts => { if (last != null) { const dt = Math.min(0.05, (ts - last) / 1000); setU(k => Math.min(1, k + dt / dur)); } last = ts; id = requestAnimationFrame(step); };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [run, dur]);
  useEffect(() => { if (run && u >= 1) setRun(false); }, [run, u]);
  const play = () => { if (run) { setRun(false); return; } if (u >= 1) setU(0); setRun(true); };

  const O = useRef(null); O.current = [x0, y0];
  const onMove = useCallback((id, m) => { const [a, b] = O.current; setTh(clamp(Math.round(Math.atan2(b - m.y, m.x - a) / D / 5) * 5, 0, 180) || 10); setU(0); }, []);
  const drag = useDrag(svgRef, onMove);
  const tq = Math.min(Math.max(th, 10), 170);
  useEffect(() => { if (tq !== th) setTh(tq); }, [tq, th]);

  const region = mode === 'half' ? <rect x={0} y={0} width={W} height={y0} /> : mode === 'strip' ? <rect x={x0} y={0} width={105} height={H} /> : mode === 'circle' ? <circle cx={170} cy={125} r={92} /> : <rect x={0} y={0} width={W} height={H} />;
  const marks = [];
  for (let i = 0; i < 11; i++) for (let j = 0; j < 8; j++) {
    const a = 14 + i * 31.2, b = 14 + j * 32;
    if (mode === 'half' && b > y0 - 8) continue;
    if (mode === 'strip' && (a < x0 + 6 || a > x0 + 99)) continue;
    if (mode === 'circle' && Math.hypot(a - 170, b - 125) > 86) continue;
    marks.push(into ? <path key={i + '-' + j} d={`M ${a - 4} ${b - 4} l 8 8 M ${a + 4} ${b - 4} l -8 8`} stroke={K.mute} strokeOpacity={0.55} strokeWidth={1.2} /> : <circle key={i + '-' + j} cx={a} cy={b} r={2} fill={K.mute} fillOpacity={0.7} />);
  }
  const Lv = (90 * v) / vM, LF = (125 * v * B) / (vM * bM);
  const Fx = cx - P.x, Fy = cy - P.y, Fl = Math.hypot(Fx, Fy) || 1;
  const deg = turn / D, fr = turn / (2 * Math.PI);
  const cIn = cx > 8 && cx < W - 8 && cy > 8 && cy < H - 8;
  const mid = [(cx + x0) / 2, (cy + y0) / 2];

  let head, notes;
  const rt = `r = mv/(qB) = ${fmt(r)}`;
  if (mode === 'free') { head = rt; notes = [`T = 2πm/(qB) = ${fmt((2 * Math.PI) / B)}，与 v 无关`, 'v 加倍，半径加倍，转一圈的时间不变']; }
  else if (mode === 'half') { head = `转过 ${fmt(deg, 1)}°，t = ${fmt(fr, 3)}T`; notes = [`${rt}，进出点相距 2r sinθ = ${fmt(2 * r * Math.sin(dir))}`, '射入、射出时，速度和边界的夹角相等']; }
  else if (mode === 'strip') {
    const eq = Math.abs(r - w) < 1e-6;
    head = eq ? 'r = 宽度：恰好和右边界相切' : r < w ? '转半圈，从左边界射出' : `从右边界射出，偏转 ${fmt(deg, 1)}°`;
    notes = [`${rt}，区域宽 d = ${fmt(w)}`, eq ? '这是能不能穿过去的临界状态' : r < w ? 'r < d，到不了右边界，t = T/2' : `r > d，sinθ = d/r = ${fmt(w / r)}，t = ${fmt(fr, 3)}T`];
  } else { head = `偏转 ${fmt(deg, 1)}°，t = ${fmt(fr, 3)}T`; notes = [`${rt}，区域半径 R = ${fmt(w)}，tan(θ/2) = R/r`, '正对圆心射入，射出时一定背离圆心；v 越大，偏转越小']; }

  return (
    <Frame>
      <Svg w={W} h={H} svgRef={svgRef}>
        <defs><clipPath id={clip}><rect x={0} y={0} width={W} height={H} /></clipPath></defs>
        <g clipPath={`url(#${clip})`}>
          <g fill={K.soft} fillOpacity={0.55} stroke={mode === 'free' ? 'none' : K.acc2} strokeWidth={1.4}>{region}</g>
          {marks}
          {mode !== 'free' && mode !== 'half' && <line x1={x0 - 60} y1={y0} x2={x0} y2={y0} stroke={K.blue} strokeWidth={1.6} strokeDasharray="5 4" />}
          <polyline points={path(0, tot)} fill="none" stroke={K.blue} strokeOpacity={0.6} strokeWidth={1.6} strokeDasharray="5 4" />
          <polyline points={path(0, Math.max(f, 1e-4))} fill="none" stroke={K.blue} strokeWidth={2.8} />
          <line x1={cx} y1={cy} x2={x0} y2={y0} stroke={K.ink} strokeWidth={1.3} strokeDasharray="4 3" />
          {mode !== 'free' && <line x1={cx} y1={cy} x2={E.x} y2={E.y} stroke={K.ink} strokeWidth={1.3} strokeDasharray="4 3" />}
          {mode === 'free' && f > 0.02 && <line x1={cx} y1={cy} x2={P.x} y2={P.y} stroke={K.ink} strokeWidth={1.1} strokeDasharray="4 3" />}
          {mode === 'circle' && <circle cx={170} cy={125} r={2.5} fill={K.acc2} />}
          {!out && <Arrow x={P.x} y={P.y} dx={(Fx / Fl) * LF} dy={(Fy / Fl) * LF} color={K.warm} />}
          {!out && LF > 14 && <T x={P.x + (Fx / Fl) * LF + Math.cos(P.d) * 12} y={P.y + (Fy / Fl) * LF - Math.sin(P.d) * 12 + 5} c={K.warm}>F</T>}
          <Arrow x={P.x} y={P.y} dx={Math.cos(P.d) * Lv} dy={-Math.sin(P.d) * Lv} color={K.acc} />
          {!(mode === 'half' && u === 0) && <T x={P.x + Math.cos(P.d) * (Lv + 11)} y={P.y - Math.sin(P.d) * (Lv + 11) + 5} c={K.acc}>v</T>}
          {cIn && <g><circle cx={cx} cy={cy} r={3} fill={K.ink} />{R > 34 && <T x={mode === 'half' ? (cx + E.x) / 2 - 8 * s : mid[0] - 9} y={mode === 'half' ? (cy + E.y) / 2 - (E.y > cy ? 5 : -14) : mid[1] + 5}>r</T>}</g>}
          <circle cx={P.x} cy={P.y} r={7} fill={q > 0 ? K.bad : K.blue} stroke="#fff" strokeWidth={1.5} />
          <path d={q > 0 ? `M ${P.x - 4} ${P.y} h 8 M ${P.x} ${P.y - 4} v 8` : `M ${P.x - 4} ${P.y} h 8`} stroke="#fff" strokeWidth={2} />
          {mode === 'half' && <T x={10} y={H - 12} a="start" s={13} c={K.mute}>θ = {tq}°（速度和边界的夹角）</T>}
        </g>
        {mode === 'half' && u === 0 && <Handle x={x0 + Math.cos(dir) * (Lv + 14)} y={y0 - Math.sin(dir) * (Lv + 14)} r={6} onPointerDown={drag('th')} />}
      </Svg>
      <Readout>{head}</Readout>
      {notes.map((t, i) => <Note key={i}>{t}</Note>)}
      <Slider label="速度 v" value={v} min={0.2} max={vM} step={0.1} onChange={setV} />
      <Slider label="磁场 B" value={B} min={0.2} max={bM} step={0.1} onChange={setB} />
      <Slider label="过程" value={u} min={0} max={1} step={0.01} onChange={x => { setRun(false); setU(x); }} show={() => `${fmt(Math.min(f, turn) / (2 * Math.PI))}T`} />
      <Row>
        <Btn on={run} onClick={play}>{run ? '暂停' : u >= 1 ? '重来' : '播放'}</Btn>
        <Btn onClick={() => { setQ(-q); setU(0); }}>{q > 0 ? '正电荷' : '负电荷'}</Btn>
        <Btn onClick={() => { setInto(!into); setU(0); }}>{into ? '磁场向里' : '磁场向外'}</Btn>
      </Row>
    </Frame>
  );
}
