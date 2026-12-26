'use client';
// refract：光射到两种介质的界面。拖入射光线改变入射角，看反射角、折射角；从光密射向光疏超过临界角就全反射。
// 参数：n1(1，上方) n2(1.5，下方) deg(40，入射角) mode("refract"；"reflect" 只看反射)
import { useCallback, useRef, useState } from 'react';
import { K, num, clamp, fmt, Frame, Svg, Readout, Note, Row, Btn, Slider, Handle, useDrag } from '../common';

const W = 340, CX = 170, rad = d => (d * Math.PI) / 180, deg = r => (r * 180) / Math.PI;
const halo = { paintOrder: 'stroke', stroke: '#fff', strokeWidth: 4, strokeLinejoin: 'round' };
const medium = n => (n < 1.005 ? '空气' : Math.abs(n - 1.33) < 0.006 ? '水' : Math.abs(n - 1.5) < 0.006 ? '玻璃' : '介质');

// 光线：a→b，中段画箭头
function Ray({ a, b, color = K.warm, w = 3, op = 1, at = 0.55 }) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, x = a[0] + dx * at, y = a[1] + dy * at;
  return (
    <g opacity={op}>
      <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={color} strokeWidth={w} strokeLinecap="round" />
      <polygon points={`${x + ux * 8},${y + uy * 8} ${x - ux * 5 - uy * 6},${y - uy * 5 + ux * 6} ${x - ux * 5 + uy * 6},${y - uy * 5 - ux * 6}`} fill={color} />
    </g>
  );
}
// 从法线量到光线的角。up：法线朝上（1）或朝下（−1）；side：光线在左（−1）或右（1）
function Ang({ cy, r, th, up, side, name, color }) {
  if (th < 0.5) return null;
  const x = CX + side * r * Math.sin(rad(th)), y = cy - up * r * Math.cos(rad(th)), m = th < 30 ? th + 21 : th / 2, R = r + 15;
  return (
    <g>
      <path d={`M ${CX} ${cy - up * r} A ${r} ${r} 0 0 ${side * up > 0 ? 1 : 0} ${x} ${y}`} fill="none" stroke={color} strokeWidth={1.8} />
      <text x={CX + side * R * Math.sin(rad(m))} y={cy - up * R * Math.cos(rad(m)) + 5} fontSize="14" fontWeight="600" fill={color} textAnchor="middle" style={halo}>{name}</text>
    </g>
  );
}

export default function Refract({ p }) {
  const q = p && typeof p === 'object' ? p : {};
  const only = q.mode === 'reflect';
  const [th, setTh] = useState(clamp(Math.round(num(q.deg, 40)), 0, only ? 85 : 89));
  const [n, setN] = useState([clamp(num(q.n1, 1), 1, 4), clamp(num(q.n2, 1.5), 1, 4)]);
  const svgRef = useRef(null);
  const H = only ? 210 : 208, cy = only ? 178 : 104, R = only ? 140 : 90, max = only ? 85 : 89;
  const onMove = useCallback((id, s) => setTh(clamp(Math.round(deg(Math.atan2(Math.abs(s.x - CX) * ((s.x - CX) * (id === 'i' ? -1 : 1) > 0 ? 1 : 0), Math.max(1, cy - s.y)))), 0, max)), [cy, max]);
  const drag = useDrag(svgRef, onMove);
  const [n1, n2] = n, a = rad(th);
  const I = [CX - R * Math.sin(a), cy - R * Math.cos(a)], O = [CX, cy], F = [CX + R * Math.sin(a), cy - R * Math.cos(a)];

  if (only) {
    return (
      <Frame>
        <Svg w={W} h={H} svgRef={svgRef}>
          <line x1={14} x2={326} y1={cy} y2={cy} stroke={K.ink} strokeWidth={3} />
          {Array.from({ length: 24 }, (_, i) => <line key={i} x1={20 + i * 13} x2={14 + i * 13} y1={cy + 2} y2={cy + 11} stroke={K.mute} strokeWidth={1.2} />)}
          <line x1={CX} x2={CX} y1={18} y2={cy} stroke={K.mute} strokeWidth={1.5} strokeDasharray="6 4" />
          <text x={CX} y={13} fontSize="13" fill={K.mute} textAnchor="middle">法线</text>
          <text x={326} y={cy + 26} fontSize="13" fill={K.mute} textAnchor="end">镜面</text>
          <path d={`M ${CX + 9} ${cy} v -9 h -9`} fill="none" stroke={K.mute} strokeWidth={1.2} />
          <Ray a={I} b={O} color={K.warm} /><Ray a={O} b={F} color={K.blue} />
          <Ang cy={cy} r={46} th={th} up={1} side={-1} name="i" color={K.warm} />
          <Ang cy={cy} r={46} th={th} up={1} side={1} name="r" color={K.blue} />
          <Handle x={I[0]} y={I[1]} color={K.warm} r={6} onPointerDown={drag('i')} />
        </Svg>
        <Readout>{`入射角 i = ${th}°，反射角 r = ${th}°`}</Readout>
        <Note>{th === 0 ? '垂直入射，光沿原路返回' : `角从法线量起；入射光线与镜面的夹角是 ${90 - th}°`}</Note>
        <Slider label="入射角" value={th} min={0} max={max} onChange={setTh} show={v => `${v}°`} />
      </Frame>
    );
  }

  const s2 = (n1 * Math.sin(a)) / n2, dense = n1 > n2 + 1e-9, C = dense ? deg(Math.asin(n2 / n1)) : null;
  const tir = s2 >= 1 - 1e-9, b = tir ? Math.PI / 2 : Math.asin(s2), th2 = deg(b);
  // 反射光占的能量（菲涅耳公式，自然光），决定两条光线画多浓
  const c1 = Math.cos(a), c2 = Math.cos(b);
  const Rf = tir ? 1 : clamp((((n1 * c1 - n2 * c2) / (n1 * c1 + n2 * c2)) ** 2 + ((n1 * c2 - n2 * c1) / (n1 * c2 + n2 * c1)) ** 2) / 2, 0, 1);
  const T = [CX + R * Math.sin(b), cy + R * Math.cos(b)];
  const sameN = Math.abs(n1 - n2) < 1e-9;
  const shade = v => clamp((v - 1) * 0.9, 0, 0.9);
  const lab = (v, i) => `${medium(v)} n${i ? '₂' : '₁'} = ${fmt(v)}`;
  return (
    <Frame>
      <Svg w={W} h={H} svgRef={svgRef}>
        <rect x={0} y={0} width={W} height={cy} fill={K.blueSoft} opacity={shade(n1)} />
        <rect x={0} y={cy} width={W} height={H - cy} fill={K.blueSoft} opacity={shade(n2)} />
        <line x1={0} x2={W} y1={cy} y2={cy} stroke={K.ink} strokeWidth={1.8} />
        <line x1={CX} x2={CX} y1={4} y2={H - 4} stroke={K.mute} strokeWidth={1.4} strokeDasharray="6 4" />
        {!sameN && <Ray a={O} b={F} color={K.blue} op={0.25 + 0.75 * Math.sqrt(Rf)} w={1.6 + 1.6 * Math.sqrt(Rf)} />}
        {!tir && <Ray a={O} b={T} color={K.acc} op={0.3 + 0.7 * Math.sqrt(1 - Rf)} w={1.4 + 1.8 * Math.sqrt(1 - Rf)} at={0.65} />}
        <Ray a={I} b={O} color={K.warm} w={3.2} at={0.5} />
        <Ang cy={cy} r={32} th={th} up={1} side={-1} name="θ₁" color={K.warm} />
        {!sameN && <Ang cy={cy} r={32} th={th} up={1} side={1} name="θ₁′" color={K.blue} />}
        {!tir && <Ang cy={cy} r={32} th={th2} up={-1} side={1} name="θ₂" color={K.acc} />}
        <text x={6} y={16} fontSize="13" fill={K.ink}>{lab(n1, 0)}</text>
        <text x={6} y={H - 8} fontSize="13" fill={K.ink}>{lab(n2, 1)}</text>
        {C != null && <text x={W - 6} y={H - 8} fontSize="13" fill={K.ink} textAnchor="end">临界角 C = {fmt(C, 1)}°</text>}
        <Handle x={I[0]} y={I[1]} color={K.warm} r={5} onPointerDown={drag('i')} />
      </Svg>
      <Readout>{tir ? `θ₁ = ${th}° ≥ C，发生全反射` : `θ₁ = ${th}°，θ₂ = ${fmt(th2, 1)}°`}</Readout>
      <Note>{tir ? '没有折射光，光全部反射回原介质' : th === 0 ? '垂直入射，传播方向不变' : `n₁ sinθ₁ = n₂ sinθ₂ = ${fmt(n1 * Math.sin(a), 3)}，${sameN ? '不偏折' : dense ? '折射光偏离法线' : '折射光靠近法线'}`}</Note>
      <Slider label="入射角" value={th} min={0} max={max} onChange={setTh} show={v => `${v}°`} />
      <Slider label="n₂" value={n2} min={1} max={Math.max(2.5, n2)} step={0.01} onChange={v => setN([n1, v])} />
      <Row><Btn onClick={() => setN([n2, n1])}>上下介质互换</Btn></Row>
    </Frame>
  );
}
