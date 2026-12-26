'use client';
// lever：mode "lever" 杠杆平衡，F1(2 N) L1(3) L2(2)，算出平衡要的 F₂；"pulley" 滑轮组，n(2) 段绳子托着物体，物重 G 可用 G 或 F1 给（默认 12 N）。
// 滑轮组不计滑轮重、绳重和摩擦：F = G/n，s = nh。
import { useCallback, useRef, useState } from 'react';
import { K, num, clamp, fmt, round, Frame, Svg, Readout, Note, Row, Btn, Slider, Handle, useDrag } from '../common';

const W = 340;
function VArrow({ x, y, len, c, w = 3.4 }) { // len > 0 向下
  if (Math.abs(len) < 1) return null;
  const u = Math.sign(len), hb = Math.min(10, Math.abs(len) * 0.6), e = y + len;
  return <g><line x1={x} x2={x} y1={y} y2={e - u * hb} stroke={c} strokeWidth={w} /><polygon points={`${x},${e} ${x - hb / 2},${e - u * hb} ${x + hb / 2},${e - u * hb}`} fill={c} /></g>;
}
const T = ({ x, y, c, a = 'middle', children }) => <text x={x} y={y} fontSize="14" fontWeight="600" fill={c} textAnchor={a}>{children}</text>;

const O = 170, BY = 96, ARM = 140;
function Bar({ p }) {
  const l1 = clamp(num(p.L1, 3), 0.01, 1e5), l2 = clamp(num(p.L2, 2), 0.01, 1e5), f0 = clamp(num(p.F1, 2), 0.1, 1e6);
  const m = Math.max(l1, l2);
  const LM = m <= 6 && m >= 1 ? 6 : 6 * 10 ** Math.ceil(Math.log10(m / 6)) / (m / 6 <= 0.5 * 10 ** Math.ceil(Math.log10(m / 6)) ? 2 : 1); // 6、30、60、300…
  const st = LM / 12, u = ARM / LM, FM = Math.max(6, f0 * 2), fs = FM <= 6 ? 0.5 : FM / 20;
  const [F1, setF1] = useState(f0);
  const lo = clamp(Math.min(l1, l2), st, LM / 6); // 一般不小于一大格，免得箭头压到支点
  const [L, setL] = useState([clamp(l1, st, LM), clamp(l2, st, LM)]);
  const svg = useRef(null);
  const onMove = useCallback((id, q) => setL(v => { const n = [...v]; n[id] = round(clamp(Math.round(((id ? 1 : -1) * (q.x - O)) / u / st) * st, lo, LM), 6); return n; }), [u, st, LM, lo]);
  const drag = useDrag(svg, onMove);
  const F2 = (F1 * L[0]) / L[1], k = Math.min(18, 80 / Math.max(F1, F2));
  const xa = O - L[0] * u, xb = O + L[1] * u, y0 = BY + 4;
  const same = Math.abs(L[0] - L[1]) < 1e-9;
  const ta = clamp(Math.min(xa, O - 38), 44, 296), tb = clamp(Math.max(xb, O + 38), 44, 296);
  const eq = Math.abs(round(F2, 2) - F2) < 1e-6 ? '=' : '≈';
  return (
    <Frame>
      <Svg w={W} h={210} svgRef={svg}>
        <polygon points={`${O},${BY + 4} ${O - 15},${BY + 32} ${O + 15},${BY + 32}`} fill={K.soft} stroke={K.ink} strokeWidth={1.8} />
        <rect x={O - ARM - 12} y={BY - 4} width={2 * ARM + 24} height={8} rx={2} fill={K.line} stroke={K.ink} strokeWidth={1.4} />
        {Array.from({ length: 13 }, (_, i) => i - 6).map(i => <line key={i} x1={O + (i * ARM) / 6} x2={O + (i * ARM) / 6} y1={BY - 4} y2={BY + 4} stroke={K.ink} strokeWidth={i ? 1 : 2} />)}
        {[[xa, K.acc], [xb, K.blue]].map(([x, c], i) => (
          <path key={i} d={`M ${O + (i ? 2 : -2)} 58 H ${x} M ${x} 52 V 80`} stroke={c} strokeWidth={1.6} fill="none" />
        ))}
        <line x1={O} x2={O} y1={50} y2={BY - 4} stroke={K.mute} strokeDasharray="3 3" />
        <T x={clamp((O + xa) / 2, 60, O - 34)} y={44} c={K.acc}>L₁ = {fmt(L[0])}</T>
        <T x={clamp((O + xb) / 2, O + 34, 280)} y={44} c={K.blue}>L₂ = {fmt(L[1])}</T>
        <VArrow x={xa} y={y0} len={k * F1} c={K.acc} />
        <VArrow x={xb} y={y0} len={k * F2} c={K.blue} />
        <T x={ta} y={y0 + Math.max(k * F1, 30) + 17} c={K.acc}>F₁ = {fmt(F1)} N</T>
        <T x={tb} y={y0 + Math.max(k * F2, 30) + 17} c={K.blue}>F₂ {eq} {fmt(F2)} N</T>
        <Handle x={xa} y={BY} r={6} color={K.acc} onPointerDown={drag(0)} />
        <Handle x={xb} y={BY} r={6} color={K.blue} onPointerDown={drag(1)} />
      </Svg>
      <Readout>{fmt(F1)} × {fmt(L[0])} {eq} {fmt(F2)} × {fmt(L[1])}</Readout>
      <Note>F₁L₁ = F₂L₂，F₂ 要 {fmt(F2)} N 才平衡</Note>
      <Note>{same ? '力臂相等，两边的力也相等' : L[0] > L[1] ? 'L₁ 长：F₁ 比 F₂ 小，省力，但要多移动距离' : 'L₁ 短：F₁ 比 F₂ 大，费力，但少移动距离'}</Note>
      <Slider label="F₁" value={F1} min={fs} max={FM} step={fs} onChange={v => setF1(round(v, 4))} show={v => `${fmt(v)} N`} />
      <Note>拖两个圆点改变力臂</Note>
    </Frame>
  );
}

const D = 27, RR = D / 2, FY = 46, MY = 122, CM = 0.6;
function Pulley({ p }) {
  const g0 = clamp(num(p.G, num(p.F1, 12)), 0.1, 1e7), GM = Math.max(20, g0 * 1.5), gs = GM <= 20 ? 1 : GM / 30;
  const [n, setN] = useState(clamp(Math.round(num(p.n, 2)), 1, 5));
  const [G, setG] = useState(g0);
  const [h, setH] = useState(0); // cm，1 cm 画 CM 像素
  const F = G / n, s = n * h, odd = n % 2 === 1, up = odd && n > 1; // 绳端向上拉
  const strands = up ? n : n + 1, x0 = 112 - ((strands - 1) * D) / 2, X = i => x0 + i * D;
  const hp = h * CM, my = MY - hp, k = 48 / GM;
  // 滑轮：[左边绳子序号, 'f' 定 / 'm' 动]
  const wh = []; for (let i = 0; i + 1 < strands; i++) wh.push([i, (i % 2 === 0) === odd ? 'f' : 'm']);
  const fixed = wh.filter(q => q[1] === 'f'), mov = wh.filter(q => q[1] === 'm');
  const e = strands - 1, xe = X(e), e0 = up ? 70 : FY + 26, ye = up ? e0 - s * CM : e0 + s * CM;
  const lx = (X(0) + X(n - 1)) / 2, hook = n === 1 ? my : my + RR + 7, box = hook + (n === 1 ? 0 : 9);
  // 每段绳子的两端
  const seg = i => {
    if (i === e) return up ? [ye, my] : [FY, ye];
    if (i === 0) return odd ? [FY, n === 1 ? my : hook] : [16, my];
    return [FY, my];
  };
  const arc = (i, t) => (t === 'f' ? `M ${X(i)} ${FY} A ${RR} ${RR} 0 0 1 ${X(i + 1)} ${FY}` : `M ${X(i)} ${my} A ${RR} ${RR} 0 0 0 ${X(i + 1)} ${my}`);
  const cl = Math.min(X(0) - (odd ? 0 : 8), X(fixed[0][0])) - 4, cr = X(fixed[fixed.length - 1][0] + 1) + 4;
  return (
    <Frame>
      <Svg w={W} h={214}>
        <line x1={cl} x2={cr} y1={16} y2={16} stroke={K.ink} strokeWidth={3} />
        {fixed.map(([i]) => <g key={'f' + i}><line x1={X(i) + RR} x2={X(i) + RR} y1={16} y2={FY} stroke={K.ink} strokeWidth={2} /><circle cx={X(i) + RR} cy={FY} r={RR - 1.5} fill="#fff" stroke={K.ink} strokeWidth={1.8} /><circle cx={X(i) + RR} cy={FY} r={2.5} fill={K.ink} /></g>)}
        {mov.map(([i]) => <g key={'m' + i}><line x1={X(i) + RR} x2={X(i) + RR} y1={my} y2={hook} stroke={K.ink} strokeWidth={2} /><circle cx={X(i) + RR} cy={my} r={RR - 1.5} fill={K.soft} stroke={K.ink} strokeWidth={1.8} /><circle cx={X(i) + RR} cy={my} r={2.5} fill={K.ink} /></g>)}
        {n > 1 && <g><line x1={Math.min(X(0), lx) - (odd ? 3 : 0)} x2={X(n - 1)} y1={hook} y2={hook} stroke={K.ink} strokeWidth={3} /><line x1={lx} x2={lx} y1={hook} y2={box} stroke={K.ink} strokeWidth={2} /></g>}
        {wh.map(([i, t]) => <path key={'a' + i} d={arc(i, t)} fill="none" stroke={K.acc} strokeWidth={2.4} />)}
        {Array.from({ length: strands }, (_, i) => { const [a, b] = seg(i); return <line key={'s' + i} x1={X(i)} x2={X(i)} y1={a} y2={b} stroke={K.acc} strokeWidth={2.4} />; })}
        {Array.from({ length: n }, (_, i) => <g key={'n' + i}><rect x={X(i) - 7} y={77} width={14} height={17} fill="#fff" /><text x={X(i)} y={90} fontSize="14" fontWeight="700" fill={K.acc} textAnchor="middle">{i + 1}</text></g>)}
        <rect x={lx - 20} y={box} width={40} height={24} fill={K.warmSoft} stroke={K.ink} strokeWidth={1.8} />
        <VArrow x={lx} y={box + 12} len={k * G} c={K.warm} />
        <T x={lx + 26} y={box + 18} c={K.warm} a="start">G</T>
        <circle cx={xe} cy={ye} r={3.5} fill={K.blue} />
        <VArrow x={xe} y={ye} len={(up ? -1 : 1) * k * F} c={K.blue} />
        <T x={xe + 9} y={up ? Math.max(13, ye - (k * F) / 2 + 2) : ye + (k * F) / 2 + 8} c={K.blue} a="start">F</T>
        {h > 2 && <path d={`M ${lx - 34} ${box + 24 + hp} V ${box + 24} M ${lx - 40} ${box + 24 + hp} h 12 M ${lx - 40} ${box + 24} h 12`} stroke={K.mute} strokeWidth={1.5} fill="none" />}
        {h >= 6 && <T x={lx - 42} y={box + 24 + hp / 2 + 5} c={K.mute} a="end">h</T>}
        <T x={228} y={66} c={K.warm} a="start">G = {fmt(G)} N</T>
        <T x={228} y={90} c={K.blue} a="start">F = {fmt(F)} N</T>
        <T x={228} y={122} c={K.ink} a="start">h = {fmt(h)} cm</T>
        <T x={228} y={146} c={K.ink} a="start">s = {fmt(s)} cm</T>
      </Svg>
      <Readout>{n} 段绳托着：F = {n === 1 ? 'G' : `G/${n}`} {Math.abs(round(F, 2) - F) < 1e-6 ? '=' : '≈'} {fmt(F)} N</Readout>
      <Note>{n === 1 ? '定滑轮不省力，只改变方向' : `绳端走的路是物体的 ${n} 倍`}；不计滑轮重和摩擦</Note>
      <Row>{[1, 2, 3, 4, 5].map(i => <Btn key={i} on={n === i} onClick={() => setN(i)}>{i} 段</Btn>)}</Row>
      <Slider label="物重 G" value={G} min={gs} max={GM} step={gs} onChange={v => setG(round(v, 4))} show={v => `${fmt(v)} N`} />
      <Slider label="升高 h" value={h} min={0} max={20} step={1} onChange={setH} show={v => `${fmt(v)} cm`} />
    </Frame>
  );
}

export default function Lever({ p }) {
  p = p || {};
  return p.mode === 'pulley' ? <Pulley p={p} /> : <Bar p={p} />;
}
