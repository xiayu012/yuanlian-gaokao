'use client';
// slit：双缝干涉。改波长、缝距、缝到屏的距离，看条纹间距；拖屏上的点 P，看光程差是波长的几倍。
// 参数：d(0.2 mm) L(1 m) lam(600 nm)
import { useCallback, useId, useRef, useState } from 'react';
import { K, num, clamp, fmt, round, Frame, Svg, Readout, Note, Slider, Handle, useDrag } from '../common';

const W = 340, H = 212, CX = 170, MM = 10, SY = 116, SH = 34; // 屏上 1 mm = 10 像素
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
// 波长 → 大致的颜色（在 K 的蓝、绿、橙、红之间过渡）
const STOPS = [[450, K.blue], [540, K.acc2], [600, K.warm], [660, K.bad]];
function color(nm) {
  if (nm <= 450) return K.blue;
  for (let i = 1; i < STOPS.length; i++) if (nm <= STOPS[i][0]) {
    const [a, ca] = STOPS[i - 1], [b, cb] = STOPS[i], k = (nm - a) / (b - a), A = hex(ca), B = hex(cb);
    return `rgb(${A.map((v, j) => Math.round(v + (B[j] - v) * k)).join(',')})`;
  }
  return K.bad;
}

export default function Slit({ p }) {
  const q = p && typeof p === 'object' ? p : {};
  const [d, setD] = useState(clamp(num(q.d, 0.2) || 0.2, 0.05, 2));
  const [L, setL] = useState(clamp(num(q.L, 1) || 1, 0.2, 5));
  const [lam, setLam] = useState(clamp(num(q.lam, 600) || 600, 380, 760));
  const dx = (L * lam * 1e-3) / d; // mm：λ(nm)·L(m)/d(mm) ×10⁻³
  const [x, setX] = useState(() => clamp(dx, -15.5, 15.5)); // P 点位置 mm，起始放在第 1 条亮纹
  const svgRef = useRef(null), id = 'sl' + useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const onMove = useCallback((_, s) => {
    let v = (s.x - CX) / MM; const h = Math.round((v / dx) * 2) / 2;
    if (Math.abs(v - h * dx) * MM < 4) v = h * dx; // 靠近亮纹、暗纹中心就吸过去
    setX(clamp(v, -15.5, 15.5));
  }, [dx]);
  const drag = useDrag(svgRef, onMove);
  const Px = dx * MM, col = color(lam), px = CX + x * MM;
  const k = x / dx, h = Math.round(k * 2) / 2, exact = Math.abs(k - h) < 0.03, bright = exact && Number.isInteger(h), kk = Math.abs(exact ? h : k);
  const py = 82 - 60 * clamp((L - 0.2) / 2.3, 0, 1), g = clamp(16 + 40 * Math.sqrt(d / 0.5), 16, 66) / 2; // 双缝的位置和缝距（示意）
  const what = bright ? (h === 0 ? '中央亮纹' : `第 ${Math.abs(h)} 级亮纹`) : exact ? `第 ${Math.abs(h) + 0.5} 条暗纹` : '明暗之间';
  const n1 = Px * 2 < 150 ? -2 : -1; // 标出相邻两条亮纹
  const sl = { dMax: Math.max(0.5, d), dMin: Math.min(0.1, d), LMax: Math.max(2, L), LMin: Math.min(0.5, L) };
  return (
    <Frame>
      <Svg w={W} h={H} svgRef={svgRef}>
        <defs>
          <linearGradient id={id} gradientUnits="userSpaceOnUse" x1={CX} x2={CX + Px} y1={0} y2={0} spreadMethod="repeat">
            {Array.from({ length: 13 }, (_, i) => <stop key={i} offset={i / 12} stopColor={col} stopOpacity={round(Math.cos((Math.PI * i) / 12) ** 2, 3)} />)}
          </linearGradient>
        </defs>
        <g pointerEvents="none">
          {/* 双缝板 */}
          <line x1={90} x2={CX - g - 3} y1={py} y2={py} stroke={K.ink} strokeWidth={4} /><line x1={CX - g + 3} x2={CX + g - 3} y1={py} y2={py} stroke={K.ink} strokeWidth={4} /><line x1={CX + g + 3} x2={250} y1={py} y2={py} stroke={K.ink} strokeWidth={4} />
          {[-1, 1].map(s => <line key={s} x1={CX + s * g} y1={py} x2={px} y2={SY} stroke={col} strokeWidth={2} />)}
          <text x={256} y={py + 5} fontSize="13" fill={K.mute}>双缝，间距 d</text>
          <text x={6} y={SY - 15} fontSize="13" fill={K.mute}>光屏</text>
          {/* 条纹 */}
          <rect x={8} y={SY} width={W - 16} height={SH} fill={K.ink} />
          <rect x={8} y={SY} width={W - 16} height={SH} fill={`url(#${id})`} />
          {/* 刻度尺（mm） */}
          {Array.from({ length: 33 }, (_, i) => i - 16).map(i => <line key={i} x1={CX + i * MM} x2={CX + i * MM} y1={SY + SH} y2={SY + SH + (i % 5 ? 4 : 8)} stroke={K.mute} />)}
          {[-15, -10, -5, 0, 5, 10].map(i => <text key={i} x={CX + i * MM} y={SY + SH + 21} fontSize="13" fill={K.mute} textAnchor="middle">{fmt(i)}</text>)}
          <text x={334} y={SY + SH + 21} fontSize="13" fill={K.mute} textAnchor="end">x/mm</text>
          {Px >= 9 && CX + n1 * Px > 6 && (
            <g>
              <path d={`M ${CX + n1 * Px} ${SY - 8} v 7 M ${CX + (n1 + 1) * Px} ${SY - 8} v 7 M ${CX + n1 * Px} ${SY - 4} H ${CX + (n1 + 1) * Px}`} stroke={K.ink} strokeWidth={1.5} fill="none" />
              <text x={CX + (n1 + 0.5) * Px} y={SY - 13} fontSize="14" fontWeight="600" fill={K.ink} textAnchor="middle" style={{ paintOrder: 'stroke' }} stroke="#fff" strokeWidth={4}>Δx</text>
            </g>
          )}
          <line x1={px} x2={px} y1={SY - 3} y2={SY + SH + 26} stroke="#fff" strokeWidth={3} opacity={0.7} />
          <line x1={px} x2={px} y1={SY - 3} y2={SY + SH + 36} stroke={K.ink} strokeWidth={1.4} />
        </g>
        <Handle x={px} y={SY + SH + 42} color={K.ink} r={5} onPointerDown={drag('p')} />
        <text x={px + (px > 300 ? -14 : 14)} y={SY + SH + 48} fontSize="14" fontWeight="600" fill={K.ink} textAnchor={px > 300 ? 'end' : 'start'} pointerEvents="none">P</text>
      </Svg>
      <Readout>{`Δx = Lλ/d = ${fmt(dx)} mm`}</Readout>
      <Note>{`P 点：光程差 = ${fmt(kk)}λ，${what}`}</Note>
      <Slider label="波长 λ" value={lam} min={380} max={760} step={10} onChange={setLam} show={v => `${fmt(v)} nm`} />
      <Slider label="缝距 d" value={d} min={sl.dMin} max={sl.dMax} step={0.01} onChange={setD} show={v => `${fmt(v)} mm`} />
      <Slider label="缝屏 L" value={L} min={sl.LMin} max={sl.LMax} step={0.1} onChange={setL} show={v => `${fmt(v)} m`} />
    </Frame>
  );
}
