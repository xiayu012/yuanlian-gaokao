'use client';
// capacitor：平行板电容器。拖上极板改变板间距，改正对面积、插入电介质；接着电源 U 不变，断开电源 Q 不变。
// 参数（相对值）：S(1) d(2) er(1) on(true 接着电源)
import { useCallback, useRef, useState } from 'react';
import { K, num, clamp, fmt, Frame, Svg, Readout, Note, Row, Btn, Slider, Handle, useDrag } from '../common';

const W = 340, H = 206, CX = 122, BOT = 156, PD = 21, PS = 62; // d 每 1 画 21 像素，S 每 1 画 62 像素

export default function Capacitor({ p }) {
  const q = p && typeof p === 'object' ? p : {};
  const S0 = clamp(num(q.S, 1) || 1, 0.5, 2), d0 = clamp(num(q.d, 2) || 2, 1, 4), e0 = clamp(num(q.er, 1) || 1, 1, 10), on0 = !(q.on === false || q.on === 'false' || q.on === 0);
  const cap = (S, d, e) => (e * S) / d;
  const init = { S: S0, d: d0, er: e0, on: on0, Q: cap(S0, d0, e0) }; // 起始电压记作 1，Q = CU
  const [st, setSt] = useState(init);
  const svgRef = useRef(null);
  const { S, d, er, on } = st, C = cap(S, d, er), Q = on ? C : st.Q, U = Q / C, E = U / d;
  const onMove = useCallback((id, s) => setSt(o => ({ ...o, d: clamp(Math.round(((BOT - s.y) / PD) * 10) / 10, 1, 4) })), []);
  const drag = useDrag(svgRef, onMove);
  const sw = v => setSt(o => { const c = cap(o.S, o.d, o.er); return v === o.on ? o : { ...o, on: v, Q: c }; }); // 断开瞬间 Q 定在 CU；重新接通 U 回到电源电压
  const C0 = init.Q, rel = { C: C / C0, Q: Q / C0, U, E: E * d0 };
  const w = PS * S, L = CX - w / 2, R = CX + w / 2, top = BOT - d * PD;
  // 电荷个数正比于 Q，场线密度正比于 E（起始时板上 5 个电荷、场线间距 14）
  const nq = clamp(Math.round(5 * rel.Q), 1, Math.floor(w / 5)), gap = 14 / rel.E, nl = clamp(Math.round(w / gap), 1, 40);
  const r = clamp(w / nq / 2 - 0.6, 1.8, 4.6);
  const row = (name, v, y, sub) => {
    const same = Math.abs(v - 1) < 0.004, c = same ? K.mute : v > 1 ? K.warm : K.blue;
    return (
      <g key={name}>
        <text x={212} y={y} fontSize="17" fontWeight="700" fontStyle="italic" fill={K.ink}>{name}</text>
        <text x={234} y={y} fontSize="15" fontWeight="600" fill={c}>{same ? '不变' : `变为 ${fmt(v)} 倍`}</text>
        <text x={212} y={y + 18} fontSize="13" fill={K.mute}>{sub}</text>
      </g>
    );
  };
  const onlyD = !on && Math.abs(d - d0) > 0.01 && Math.abs(rel.E - 1) < 0.004;
  return (
    <Frame>
      <Svg w={W} h={H} svgRef={svgRef}>
        <g pointerEvents="none">
          {/* 电源回路 */}
          <path d={`M ${CX} ${top - 5} V 14 H 74 M 44 14 H 24 V 96 M 24 106 V 194 H ${CX} V ${BOT + 5}`} fill="none" stroke={K.ink} strokeWidth={1.8} />
          <line x1={11} x2={37} y1={96} y2={96} stroke={K.ink} strokeWidth={2} /><line x1={17} x2={31} y1={106} y2={106} stroke={K.ink} strokeWidth={4} />
          <text x={42} y={101} fontSize="14" fontWeight="600" fill={K.bad}>+</text>
          <circle cx={44} cy={14} r={3} fill={K.ink} /><circle cx={74} cy={14} r={3} fill={K.ink} />
          <line x1={44} y1={14} x2={on ? 74 : 72} y2={on ? 14 : 2} stroke={on ? K.acc : K.bad} strokeWidth={2.6} />
          {/* 电介质、场线、极板 */}
          {er > 1.001 && <rect x={L} y={top} width={w} height={BOT - top} fill={K.blueSoft} />}
          {Array.from({ length: nl }, (_, i) => { const x = L + ((i + 0.5) * w) / nl; return <g key={i}><line x1={x} x2={x} y1={top + 1} y2={BOT - 1} stroke={K.acc2} strokeWidth={1.2} /><path d={`M ${x - 3} ${(top + BOT) / 2 - 3} l 3 6 l 3 -6 Z`} fill={K.acc2} /></g>; })}
          <rect x={L} y={top - 5} width={w} height={5} fill={K.ink} /><rect x={L} y={BOT} width={w} height={5} fill={K.ink} />
          {Array.from({ length: nq }, (_, i) => {
            const x = L + ((i + 0.5) * w) / nq, a = r * 0.6;
            return <g key={i}><circle cx={x} cy={top - 11} r={r} fill={K.bad} /><circle cx={x} cy={BOT + 11} r={r} fill={K.blue} /><path d={`M ${x - a} ${top - 11} h ${2 * a} M ${x} ${top - 11 - a} v ${2 * a} M ${x - a} ${BOT + 11} h ${2 * a}`} stroke="#fff" strokeWidth={1.1} /></g>;
          })}
          {row('C', rel.C, 26, '电容 ∝ εᵣS/d')}
          {row('Q', rel.Q, 74, '电荷量 = CU')}
          {row('U', rel.U, 122, on ? '等于电源电压' : '电压 = Q/C')}
          {row('E', rel.E, 170, '场强 = U/d')}
        </g>
        <Handle x={R + 11} y={top - 2} r={5} onPointerDown={drag('d')} />
      </Svg>
      <Readout>{on ? '接着电源：U 不变' : '电源已断开：Q 不变'}</Readout>
      <Note>{onlyD ? '只改板间距时 E 也不变，因为 E 只由 Q/(εᵣS) 决定' : `拖上极板改变 d（现在 d = ${fmt(d)}），倍数都和起始状态比`}</Note>
      <Slider label="面积 S" value={S} min={0.5} max={2} step={0.1} onChange={v => setSt(o => ({ ...o, S: v }))} />
      <Slider label="介质 εᵣ" value={er} min={1} max={Math.max(3, e0)} step={0.1} onChange={v => setSt(o => ({ ...o, er: v }))} />
      <Row>
        <Btn on={on} onClick={() => sw(true)}>接通电源</Btn>
        <Btn on={!on} onClick={() => sw(false)}>断开电源</Btn>
        <Btn onClick={() => setSt(init)}>复原</Btn>
      </Row>
    </Frame>
  );
}
