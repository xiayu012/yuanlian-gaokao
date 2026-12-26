'use client';
// pressure：mode "solid" 压力 F(10 N) 和受力面积 S(4 cm²)；"liquid" 液体压强，rho(1.0 ×10³ kg/m³)、深度 h(20 cm)。g 取 10。
import { useCallback, useRef, useState } from 'react';
import { K, num, clamp, fmt, round, Frame, Svg, Readout, Note, Slider, Handle, useDrag } from '../common';

const W = 340;
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
function pa(v) { // 压强显示：大于 10⁵ 用科学记数
  if (v >= 1e5) { const e = Math.floor(Math.log10(v) + 1e-9); return `${fmt(v / 10 ** e)}×10${String(e).split('').map(c => SUP[+c]).join('')} Pa`; }
  return `${v >= 10 ? fmt(v, 0) : fmt(v)} Pa`;
}
function nice(v) { const e = 10 ** Math.floor(Math.log10(v)), m = v / e; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * e; }
function Arrow({ x1, y1, x2, y2, c, w = 3 }) {
  const L = Math.hypot(x2 - x1, y2 - y1); if (L < 3) return null;
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L, hb = Math.min(10, L * 0.6), bx = x2 - ux * hb, by = y2 - uy * hb, hw = hb * 0.5;
  return <g><line x1={x1} y1={y1} x2={bx} y2={by} stroke={c} strokeWidth={w} /><polygon points={`${x2},${y2} ${bx - uy * hw},${by + ux * hw} ${bx + uy * hw},${by - ux * hw}`} fill={c} /></g>;
}

function Solid({ p }) {
  const F0 = clamp(num(p.F, 10), 0.01, 1e7), S0 = clamp(num(p.S, 4), 0.001, 1e7);
  const [a, setA] = useState(1); // F 是初始的几倍
  const [b, setB] = useState(1);
  const F = F0 * a, S = S0 * b, P = F / (S * 1e-4), q = a / b;
  const top = 96, dent = 46 * (1 - Math.exp(-q / 2.2)), w = 78 * b, x0 = 170 - w / 2, x1 = 170 + w / 2, y = top + dent, len = 26 * a;
  const slope = 12 + dent * 0.45;
  return (
    <Frame>
      <Svg w={W} h={218}>
        <path d={`M 12 212 V ${top} H ${x0 - slope} Q ${x0 - 3} ${top} ${x0} ${y} H ${x1} Q ${x1 + 3} ${top} ${x1 + slope} ${top} H 328 V 212 Z`} fill={K.soft} stroke={K.acc2} strokeWidth={2} />
        <text x={24} y={204} fontSize="13" fill={K.acc}>海绵</text>
        <rect x={x0} y={y - 62} width={w} height={62} fill={K.warmSoft} stroke={K.ink} strokeWidth={1.8} />
        <line x1={x0} x2={x1} y1={y} y2={y} stroke={K.blue} strokeWidth={4} />
        <text x={170} y={y - 72} fontSize="14" fontWeight="600" fill={K.blue} textAnchor="middle">S = {fmt(S)} cm²</text>
        <Arrow x1={170} y1={y} x2={170} y2={y + len} c={K.warm} w={3.4} />
        <text x={180} y={y + Math.max(16, len)} fontSize="14" fontWeight="600" fill={K.warm}>F = {fmt(F)} N</text>
      </Svg>
      <Readout>p = F/S = {pa(P)}</Readout>
      <Note>{fmt(F)} N ÷ {fmt(S)}×10⁻⁴ m²</Note>
      <Note>{Math.abs(q - 1) < 0.01 && Math.abs(a - 1) < 0.01 ? '改一个量，另一个不动，看海绵陷得多深' : q > 1.01 ? `压强是原来的 ${fmt(q)} 倍，陷得更深` : q < 0.99 ? `压强是原来的 ${fmt(q)} 倍，陷得更浅` : '压力和面积同倍变化，压强不变'}</Note>
      <Slider label="压力 F" value={a} min={0.25} max={2.5} step={0.05} onChange={setA} show={() => `${fmt(F)} N`} />
      <Slider label="面积 S" value={b} min={0.25} max={2.5} step={0.05} onChange={setB} show={() => `${fmt(S)} cm²`} />
    </Frame>
  );
}

const SY = 38, DY = 136, CL = 14, CR = 170, FL = 216, GX = 208, GR = 330; // 液面、最大深度的像素、容器、图
function Liquid({ p }) {
  const r0 = clamp(num(p.rho, 1), 0.1, 14), h0 = clamp(num(p.h, 20), 0.1, 1e6);
  const hM = h0 <= 40 && h0 >= 4 ? 40 : nice(h0 * 2) >= h0 ? nice(h0 * 2) : h0 * 2;
  const rM = Math.max(1.5, r0), stp = hM / 80;
  const [rho, setRho] = useState(r0);
  const [q, setQ] = useState({ x: 104, h: h0 });
  const svg = useRef(null);
  const onMove = useCallback((id, s) => setQ({ x: clamp(s.x, 82, 126), h: clamp(Math.round(((s.y - SY) / DY) * 40) / 40, 0.025, 1) * hM }), [hM]);
  const drag = useDrag(svg, onMove);
  const P = 100 * rho * q.h, PM = 100 * rM * hM; // Pa：ρ×10³×10×h×10⁻²
  const y = SY + (DY * q.h) / hM, X = v => GX + ((GR - GX) * v) / PM, len = (32 * P) / PM, o = 11;
  const kpa = PM >= 1000, dv = kpa ? 1000 : 1, hd = hM >= 400 ? 100 : 1, hu = hd > 1 ? 'm' : 'cm', tk = nice(PM / 2.4), ht = nice(hM / 4);
  const pts = []; for (let v = tk; v <= PM * 1.001; v += tk) pts.push(v);
  const hts = []; for (let v = ht; v <= hM * 1.001; v += ht) hts.push(v);
  return (
    <Frame>
      <Svg w={W} h={222} svgRef={svg}>
        <rect x={CL} y={SY} width={CR - CL} height={FL - SY} fill={K.blueSoft} />
        <line x1={CL} x2={CR} y1={SY} y2={SY} stroke={K.blue} strokeWidth={1.8} />
        <path d={`M ${CL} 18 V ${FL} H ${CR} V 18`} fill="none" stroke={K.ink} strokeWidth={2.4} />
        <path d={`M 28 ${SY} V ${y} M 22 ${y} H 34`} stroke={K.ink} strokeWidth={1.3} fill="none" />
        {y - SY > 18 && <text x={34} y={(SY + y) / 2 + 5} fontSize="14" fontStyle="italic" fill={K.ink}>h</text>}
        <path d={`M ${q.x} ${y} H ${CR} M ${GX} ${y} H ${X(P)}`} stroke={K.warm} strokeWidth={1.2} strokeDasharray="4 4" />
        <line x1={X(P)} x2={X(P)} y1={SY} y2={y} stroke={K.warm} strokeWidth={1.2} strokeDasharray="4 4" />
        {[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => <Arrow key={a + ',' + b} x1={q.x + a * o} y1={y + b * o} x2={q.x + a * (o + len)} y2={y + b * (o + len)} c={K.warm} />)}

        {hts.map(v => <g key={v}><line x1={GX} x2={GR} y1={SY + (DY * v) / hM} y2={SY + (DY * v) / hM} stroke={K.grid} /><text x={GX - 5} y={SY + (DY * v) / hM + 5} fontSize="13" fill={K.mute} textAnchor="end">{fmt(v / hd)}</text></g>)}
        {pts.map(v => <g key={v}><line x1={X(v)} x2={X(v)} y1={SY} y2={SY + DY} stroke={K.grid} /><text x={X(v)} y={SY - 6} fontSize="13" fill={K.mute} textAnchor="middle">{fmt(v / dv)}</text></g>)}
        <path d={`M ${GX} ${SY + DY + 8} V ${SY} H ${GR + 4}`} fill="none" stroke={K.mute} strokeWidth={1.5} />
        <text x={GX - 4} y={14} fontSize="13" fill={K.ink}><tspan fontStyle="italic">p</tspan> / {kpa ? '10³ Pa' : 'Pa'}</text>
        <text x={GX - 4} y={SY + DY + 24} fontSize="13" fill={K.ink}>深度 <tspan fontStyle="italic">h</tspan> / {hu}</text>
        <line x1={GX} y1={SY} x2={X(100 * rho * hM)} y2={SY + DY} stroke={K.acc} strokeWidth={2.6} />
        <circle cx={X(P)} cy={y} r={5} fill={K.warm} stroke="#fff" strokeWidth={1.5} />
        <Handle x={q.x} y={y} r={5} color={K.warm} onPointerDown={drag('q')} />
      </Svg>
      <Readout>p = ρgh = {pa(P)}</Readout>
      <Note>同一深度，向各个方向的压强相等；左右移动也不变</Note>
      <Slider label="深度 h" value={q.h} min={stp} max={hM} step={stp} onChange={v => setQ(o2 => ({ ...o2, h: v }))} show={v => `${fmt(v / hd)} ${hu}`} />
      <Slider label="密度 ρ" value={rho} min={Math.min(0.7, r0)} max={rM} step={0.05} onChange={v => setRho(round(v, 2))} show={v => `${fmt(v)} g/cm³`} />
    </Frame>
  );
}

export default function Pressure({ p }) {
  p = p || {};
  return p.mode === 'liquid' ? <Liquid p={p} /> : <Solid p={p} />;
}
