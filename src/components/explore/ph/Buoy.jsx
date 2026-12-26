'use client';
// buoy：物块放入液体。rho(0.6) 物体密度、liq(1.0) 液体密度，单位 10³ kg/m³；V(100 cm³)。g 取 10。
// 稳定后的样子：漂浮（V排 = ρ物V/ρ液）、悬浮、沉底（底面给支持力）。
import { useState } from 'react';
import { K, num, clamp, fmt, round, Frame, Svg, Readout, Note, Slider } from '../common';

const W = 340, H = 220, L = 14, R = 214, FLOOR = 166, LV = 68, S = 56, CX = 104;

function VArrow({ x, y, len, c }) { // len > 0 向下
  if (Math.abs(len) < 1) return null;
  const u = Math.sign(len), hb = Math.min(10, Math.abs(len) * 0.6), e = y + len;
  return <g><line x1={x} x2={x} y1={y} y2={e - u * hb} stroke={c} strokeWidth={3.4} /><polygon points={`${x},${e} ${x - hb / 2},${e - u * hb} ${x + hb / 2},${e - u * hb}`} fill={c} /></g>;
}
const T = ({ x, y, c, a = 'start', children }) => <text x={x} y={y} fontSize="14" fontWeight="600" fill={c} textAnchor={a} style={{ paintOrder: 'stroke' }} stroke="#fff" strokeWidth={3} strokeLinejoin="round">{children}</text>;
const Sub = ({ s, b }) => <>{s}<tspan fontSize="11" dy="3">{b}</tspan><tspan dy="-3">{'\u200b'}</tspan></>;

export default function Buoy({ p }) {
  p = p || {};
  const V = clamp(num(p.V, 100), 1, 100000);
  const r0 = clamp(num(p.rho, 0.6), 0.05, 22), l0 = clamp(num(p.liq, 1), 0.5, 14);
  const rMax = Math.max(2.5, Math.ceil(r0 * 1.2)), lMax = Math.max(1.6, l0), lMin = Math.min(0.7, l0);
  const [rho, setRho] = useState(r0);
  const [liq, setLiq] = useState(l0);
  const d = rho - liq, st = Math.abs(d) < 0.004 ? 0 : d < 0 ? -1 : 1; // −1 漂浮，0 悬浮，1 沉底
  const f = st < 0 ? rho / liq : 1;
  const w = V * 0.01; // ρ=1 时的重力（N）：1000 × V×10⁻⁶ × 10
  const G = rho * w, F = f * liq * w, N = st > 0 ? G - F : 0, Vp = f * V;
  const dg = v => fmt(v, v < 0.1 ? 4 : v < 1 ? 3 : 2);
  const surf = LV - (S * S * f) / (R - L);
  const bot = st < 0 ? surf + f * S : st === 0 ? (surf + FLOOR) / 2 + S / 2 : FLOOR;
  const cy = bot - S / 2, k = Math.min(30, 76 / Math.max(rMax, lMax));
  const lg = k * rho, lf = k * f * liq, ln = k * (rho - liq);
  return (
    <Frame>
      <Svg w={W} h={H}>
        <rect x={L} y={surf} width={R - L} height={FLOOR - surf} fill={K.blueSoft} />
        <line x1={L} x2={R} y1={surf} y2={surf} stroke={K.blue} strokeWidth={1.6} />
        <line x1={L} x2={L + 40} y1={LV} y2={LV} stroke={K.mute} strokeDasharray="4 3" />
        <text x={L + 4} y={LV + 15} fontSize="13" fill={K.mute}>原水位</text>
        <rect x={CX - S / 2} y={bot - S} width={S} height={S} fill={K.warmSoft} fillOpacity={0.85} stroke={K.ink} strokeWidth={1.8} />
        <path d={`M ${L} 20 V ${FLOOR + 1.2} H ${R} V 20`} fill="none" stroke={K.ink} strokeWidth={2.4} />
        <VArrow x={CX} y={cy} len={lg} c={K.warm} />
        <VArrow x={CX} y={cy} len={-lf} c={K.blue} />
        <circle cx={CX} cy={cy} r={2} fill={K.ink} />
        <T x={CX + 7} y={cy + (lg < 40 ? Math.max(12, lg / 2 + 5) : Math.max(44, lg / 2 + 5))} c={K.warm}>G</T>
        <T x={CX - 8} y={cy + (lf < 40 ? 5 - lf / 2 : -34)} c={K.blue} a="end"><Sub s="F" b="浮" /></T>
        {st > 0 && <><VArrow x={CX + S / 2 - 5} y={FLOOR} len={-ln} c={K.acc} />{ln > 5 && <T x={CX + S / 2 + 6} y={FLOOR - ln / 2 + 5} c={K.acc}>N</T>}</>}
        <T x={228} y={64} c={K.warm}>G = {dg(G)} N</T>
        <T x={228} y={88} c={K.blue}><Sub s="F" b="浮" />{'\u00a0='} {dg(F)} N</T>
        {st > 0 && <T x={228} y={112} c={K.acc}>N = {dg(N)} N</T>}
        <T x={228} y={st > 0 ? 136 : 112} c={K.ink}><Sub s="V" b="排" />{'\u00a0='} {fmt(Vp, 1)}</T>
        <text x={228} y={st > 0 ? 154 : 130} fontSize="13" fill={K.mute}>cm³（共 {fmt(V, 1)}）</text>
      </Svg>
      <Readout>{st < 0 ? '漂浮：F' : st === 0 ? '悬浮：F' : '沉底：F'}<sub>浮</sub>{st > 0 ? ` = ${dg(F)} N < G` : ` = G = ${dg(G)} N`}</Readout>
      <Note>{st < 0 ? `物体密度比液体小，浸在液体里的部分占 ${fmt(f * 100, 0)}%` : st === 0 ? '密度相等，全部浸没，停在哪个深度都行' : `全部浸没，F浮 = ρ液gV；容器底托住剩下的 ${dg(N)} N`}</Note>
      <Slider label="物体密度" value={rho} min={Math.min(0.1, r0)} max={rMax} step={0.05} onChange={v => setRho(round(v, 2))} show={v => `${fmt(v)} g/cm³`} />
      <Slider label="液体密度" value={liq} min={lMin} max={lMax} step={0.05} onChange={v => setLiq(round(v, 2))} show={v => `${fmt(v)} g/cm³`} />
    </Frame>
  );
}
