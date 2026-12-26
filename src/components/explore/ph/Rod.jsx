'use client';
// rod：水平导轨上的导体棒切割磁感线（俯视图，磁场垂直纸面向里，不计摩擦和棒、导轨的电阻），下面同步画 v-t 图。
// 参数：B(1 T) L(1 m) R(1 Ω) m(1 kg) v0(4 m/s，向右) F(0 N，向右的恒力)
import { useEffect, useMemo, useState } from 'react';
import { K, num, clamp, Frame, Svg, Readout, Note, Row, Btn, Slider } from '../common';

const W = 340;
const sg = (v, n = 3) => { if (!Number.isFinite(v) || Math.abs(v) < 1e-9) return '0'; const s = Number(v.toPrecision(n)); return (s < 0 ? '−' : '') + String(Math.abs(s)); };
const niceStep = (span, n) => { const q = span / n, p = 10 ** Math.floor(Math.log10(q)), m = q / p; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p; };
const ticks = (max, n) => { const s = niceStep(max, n), o = []; for (let i = 1; i * s <= max * 0.94; i++) o.push(Number((i * s).toPrecision(6))); return o; };
const T = ({ x, y, children, c = K.ink, a = 'middle', s = 14, b = 600 }) => (
  <text x={x} y={y} fontSize={s} fill={c} fontWeight={b} textAnchor={a} stroke="#fff" strokeWidth={3.5} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>{children}</text>
);
function HArrow({ x, y, d, c }) { // 水平箭头，长 |d|
  if (Math.abs(d) < 2) return null;
  const s = Math.sign(d), h = Math.min(10, Math.abs(d) * 0.6);
  return <g><line x1={x} x2={x + d - s * h} y1={y} y2={y} stroke={c} strokeWidth={3} /><polygon points={`${x + d},${y} ${x + d - s * h},${y - h * 0.5} ${x + d - s * h},${y + h * 0.5}`} fill={c} /></g>;
}
const Tri = ({ x, y, a }) => <polygon transform={`translate(${x} ${y}) rotate(${a})`} points="7,0 -5,-5 -5,5" fill={K.warm} />;
// 解 m dv/dt = F − B²L²v/R
function motion(k, m, F, v0, t) { // k = B²L²/R
  const a = k / m;
  if (a * t < 1e-6) return { v: v0 + (F / m) * t, x: v0 * t + (F / m) * t * t / 2 };
  const vm = F / k, e = Math.exp(-a * t);
  return { v: vm + (v0 - vm) * e, x: vm * t + ((v0 - vm) * (1 - e)) / a };
}

export default function Rod({ p = {} }) {
  p = p && typeof p === 'object' ? p : {};
  const pos = (v, d, hi) => { const t = num(v, d); return t > 0 && Number.isFinite(t) ? clamp(t, 0.01, hi) : d; };
  const B0 = pos(p.B, 1, 20), L = pos(p.L, 1, 20), R = pos(p.R, 1, 1000), m = pos(p.m, 1, 1000);
  const F0 = clamp(num(p.F, 0), 0, 1000), vi = clamp(num(p.v0, 4), 0, 1000), v0 = F0 === 0 && vi === 0 ? 4 : vi;
  const [B, setB] = useState(B0);
  const [F, setF] = useState(F0);
  const [u, setU] = useState(0);
  const [run, setRun] = useState(false);
  // 时间轴按起始参数定一次（约 5 个时间常数），改 B、F 时好比较
  const TM = useMemo(() => { const x = (5 * m * R) / (B0 * B0 * L * L), q = 10 ** Math.floor(Math.log10(x)); return Math.ceil(x / q - 1e-9) * q; }, [m, R, B0, L]);
  const k = (B * B * L * L) / R, t = u * TM, S = motion(k, m, F, v0, t), v = S.v, x = S.x;
  const I = (B * L * v) / R, Fa = B * I * L, vm = F / k, a = (F - Fa) / m;
  const xM = Math.max(motion(k, m, F, v0, TM).x, 1e-6), vMax = Math.max(v0, motion(k, m, F, v0, TM).v, F > 0 && vm < 4 * Math.max(v0, motion(k, m, F, v0, TM).v) ? vm : 0, 1e-6);

  useEffect(() => {
    if (!run) return undefined;
    let id, last = null;
    const step = ts => { if (last != null) { const dt = Math.min(0.05, (ts - last) / 1000); setU(q => Math.min(1, q + dt / 5)); } last = ts; id = requestAnimationFrame(step); };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [run]);
  useEffect(() => { if (run && u >= 1) setRun(false); }, [run, u]);
  const play = () => { if (run) { setRun(false); return; } if (u >= 1) setU(0); setRun(true); };

  // 俯视图
  const xa = 98, xb = 274, X = q => xa + (q / xM) * (xb - xa), y1 = 30, y2 = 104, ym = (y1 + y2) / 2, rx = X(x), go = I > 1e-6 * ((B * L * vMax) / R) && I > 0.005 * ((B * L * vMax) / R);
  const fU = 54 / Math.max(F, B * B * L * L * vMax / R, 1e-9), vU = 46 / vMax;
  const marks = []; for (let i = 0; i < 10; i++) for (let j = 0; j < 3; j++) marks.push([52 + i * 30, 44 + j * 23]);
  const xt = ticks(xM, 4);
  // v-t 图
  const H2 = 150, gl = 40, gr = 326, gt = 20, gb = 124, GX = q => gl + (q / TM) * (gr - gl), GY = q => gb - (q / (vMax * 1.12)) * (gb - gt);
  const curve = (e, n = 80) => { const o = []; for (let i = 0; i <= n; i++) { const tt = (e * i) / n; o.push(`${GX(tt).toFixed(1)},${GY(motion(k, m, F, v0, tt).v).toFixed(1)}`); } return o.join(' '); };

  const stop = v < 0.01 * v0 && F === 0, eq = F > 0 && Math.abs(F - Fa) < 0.01 * F;
  let why;
  if (F === 0) why = stop ? `几乎停下：动能都变成了 R 上的热，Q = ${sg((m * v0 * v0) / 2)} J` : '安培力阻碍运动：v 减小，I 减小，加速度也减小';
  else why = eq ? `安培力和 F 平衡，匀速：v = FR/(B²L²) = ${sg(vm)} m/s` : Fa < F ? '安培力小于 F：加速，但加速度越来越小' : '安培力大于 F：减速，直到两力相等';
  const bMax = Math.max(2, Math.ceil(B0 * 2)), fMax = Math.max(4, Math.ceil(F0 * 2));
  return (
    <Frame>
      <Svg w={W} h={142}>
        {marks.map(([a1, b1]) => <path key={a1 + '-' + b1} d={`M ${a1 - 4} ${b1 - 4} l 8 8 M ${a1 + 4} ${b1 - 4} l -8 8`} stroke={K.mute} strokeOpacity={0.5} strokeWidth={1.2} />)}
        <path d={`M 332 ${y1} H 28 V ${y2} H 332`} fill="none" stroke={K.ink} strokeWidth={2.2} />
        <rect x={20} y={ym - 19} width={16} height={38} fill="#fff" stroke={K.ink} strokeWidth={1.8} /><T x={11} y={ym + 5}>R</T>
        {go && <g><Tri x={(28 + rx) / 2} y={y1} a={180} /><Tri x={(28 + rx) / 2} y={y2} a={0} /></g>}
        <line x1={rx} x2={rx} y1={y1 - 7} y2={y2 + 7} stroke={K.acc} strokeWidth={6} strokeLinecap="round" />
        {go && <Tri x={rx} y={y2 - 14} a={-90} />}
        {go && <T x={rx + 14} y={y2 - 9} c={K.warm}>I</T>}
        <HArrow x={rx} y={ym} d={-Fa * fU} c={K.bad} />{Fa * fU > 12 && <T x={rx - Math.max(22, (Fa * fU) / 2)} y={ym - 9} c={K.bad} s={13}>F安</T>}
        <HArrow x={rx} y={ym} d={F * fU} c={K.acc2} />{F > 0 && <T x={Math.min(rx + (F * fU) / 2 + 4, 330)} y={ym - 9} c={K.acc2}>F</T>}
        <HArrow x={rx} y={14} d={v * vU} c={K.blue} />{v * vU > 3 && <T x={rx - 10} y={18} c={K.blue}>v</T>}
        <line x1={xa} x2={xa} y1={y2 + 10} y2={y2 + 17} stroke={K.mute} strokeWidth={1.2} /><text x={xa} y={138} fontSize="13" fill={K.mute} textAnchor="middle">0</text>
        {xt.map(q => <g key={q}><line x1={X(q)} x2={X(q)} y1={y2 + 10} y2={y2 + 17} stroke={K.mute} strokeWidth={1.2} /><text x={X(q)} y={138} fontSize="13" fill={K.mute} textAnchor="middle">{sg(q)}</text></g>)}
        <text x={334} y={138} fontSize="13" fill={K.mute} textAnchor="end">x/m</text>
      </Svg>
      <Svg w={W} h={H2}>
        {ticks(TM, 5).map(q => <g key={'t' + q}><line x1={GX(q)} x2={GX(q)} y1={gt} y2={gb} stroke={K.grid} /><text x={GX(q)} y={gb + 16} fontSize="13" fill={K.mute} textAnchor="middle">{sg(q)}</text></g>)}
        {ticks(vMax * 1.12, 3).map(q => <g key={'v' + q}><line x1={gl} x2={gr} y1={GY(q)} y2={GY(q)} stroke={K.grid} /><text x={gl - 5} y={GY(q) + 4} fontSize="13" fill={K.mute} textAnchor="end">{sg(q)}</text></g>)}
        {u > 0 && <polygon points={`${gl},${gb} ${curve(t)} ${GX(t).toFixed(1)},${gb}`} fill={K.blueSoft} />}
        {F > 0 && vm <= vMax * 1.05 && <g><line x1={gl} x2={gr} y1={GY(vm)} y2={GY(vm)} stroke={K.mute} strokeDasharray="5 4" strokeWidth={1.4} /><T x={vm < vMax * 0.5 ? gr - 26 : gr} y={vm < vMax * 0.5 && GY(vm) < gb - 18 ? GY(vm) + 16 : GY(vm) - 5} a="end" s={13} c={K.mute}>FR/(B²L²)</T></g>}
        <path d={`M ${gl} ${gt - 8} V ${gb} H ${gr + 8}`} fill="none" stroke={K.mute} strokeWidth={1.5} />
        <polyline points={curve(TM)} fill="none" stroke={K.blue} strokeWidth={2.4} />
        <circle cx={GX(t)} cy={GY(v)} r={5.5} fill={K.blue} stroke="#fff" strokeWidth={2} />
        <T x={gl + 6} y={13} a="start" s={13}>v/(m·s⁻¹)</T><T x={gr + 8} y={gb - 6} a="end" s={13}>t/s</T>
        <T x={gr + 8} y={13} a="end" s={13} c={K.blue}>阴影面积 = x = {sg(x)} m</T>
      </Svg>
      <Readout>t = {sg(t)} s：v = {sg(v)} m/s，I = {sg(I)} A</Readout>
      <Note>F安 = B²L²v/R = {sg(Fa)} N，a = {sg(Math.abs(a))} m/s²{Math.abs(a) < 1e-9 ? '' : a < 0 ? '（向左）' : '（向右）'}</Note>
      <Note>{why}</Note>
      <Slider label="B" value={B} min={0.2} max={bMax} step={0.1} onChange={setB} show={q => `${sg(q)} T`} />
      <Slider label="恒力 F" value={F} min={0} max={fMax} step={fMax / 40} onChange={setF} show={q => `${sg(q)} N`} />
      <Slider label="时间" value={u} min={0} max={1} step={0.01} onChange={q => { setRun(false); setU(q); }} show={() => `${sg(t)} s`} />
      <Row><Btn on={run} onClick={play}>{run ? '暂停' : u >= 1 ? '重来' : '播放'}</Btn></Row>
    </Frame>
  );
}
