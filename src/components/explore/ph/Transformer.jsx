'use client';
// transformer：理想变压器；mode "line" 远距离输电（发电功率一定，看升压后损耗怎么变）。
// 参数：n1(200) n2(100) U1(220 V) R(22 Ω 负载) mode "basic"/"line" Rl(5 Ω 输电线总电阻)
//       line 里发电功率取 U1²/R（默认 2200 W），n2:n1 是升压比（n2 ≤ n1 时从不升压开始）
import { useState } from 'react';
import { K, num, clamp, Frame, Svg, Readout, Note, Slider } from '../common';

const W = 340;
const sg = (v, n = 3) => { if (!Number.isFinite(v) || Math.abs(v) < 1e-9) return '0'; const s = Number(v.toPrecision(n)); return (s < 0 ? '−' : '') + String(Math.abs(s)); };
const pw = (v, n = 3) => (v >= 1e6 ? `${sg(v / 1e6, n)} MW` : v >= 1e4 ? `${sg(v / 1000, n)} kW` : `${sg(v, n)} W`);
const kv = v => (v >= 1e4 ? `${sg(v / 1000)} kV` : `${sg(v)} V`);
const T = ({ x, y, children, c = K.ink, a = 'middle', s = 14, b = 600 }) => (
  <text x={x} y={y} fontSize={s} fill={c} fontWeight={b} textAnchor={a} stroke="#fff" strokeWidth={3.5} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>{children}</text>
);
// 绕在竖直铁芯柱上的线圈：铁芯柱左右沿 x1、x2，n 匝均匀分布在 y0～y1；引线在 side 一侧
function Coil({ x1, x2, y0, y1, n, side, color }) {
  const g = (y1 - y0) / n, rise = Math.min(g * 0.45, 9), ya = i => y0 + g * (i + 0.5) - rise / 2, a = side < 0 ? x1 - 5 : x2 + 5, b = side < 0 ? x2 + 5 : x1 - 5, o = [];
  for (let i = 0; i < n; i++) o.push(<path key={i} d={`M ${a} ${ya(i)} L ${b} ${ya(i) + rise}`} stroke={color} strokeWidth={Math.min(3, g * 0.45)} strokeLinecap="round" />);
  return <g><path d={`M ${a} ${y0 + 2} V ${ya(0)} M ${a} ${ya(n - 1)} V ${y1 - 2}`} stroke={color} strokeWidth={1.8} />{o}</g>;
}

// 滑块步长：取 n1、n2 的公约数，这样能拖回起始的匝数
function stepOf(a, b, mx) { let g = a, h = b; while (h) [g, h] = [h, g % h]; for (let d = 1; d <= g; d++) if (g % d === 0 && g / d <= mx / 20) return g / d; return 1; }

function Basic({ p }) {
  const pos = (v, d, lo, hi) => { const t = num(v, d); return t > 0 && Number.isFinite(t) ? clamp(t, lo, hi) : d; };
  const a1 = Math.round(pos(p.n1, 200, 10, 1e5)), a2 = Math.round(pos(p.n2, 100, 10, 1e5)), U1 = pos(p.U1, 220, 0.1, 1e6), r0 = pos(p.R, 22, 0.1, 1e6);
  const [n1, setN1] = useState(a1);
  const [n2, setN2] = useState(a2);
  const [R, setR] = useState(r0);
  const mx = Math.max(a1, a2) * 2, st = stepOf(a1, a2, mx), U2 = (U1 * n2) / n1, I2 = U2 / R, P = U2 * I2, I1 = P / U1;
  const k = q => clamp(Math.round((q / mx) * 16), 1, 16), rM = Number((r0 * 4).toPrecision(2));
  const y0 = 52, y1 = 148;
  return (
    <>
      <Svg w={W} h={206}>
        <path d="M 112 26 H 228 V 174 H 112 Z M 140 50 V 150 H 200 V 50 Z" fillRule="evenodd" fill={K.line} stroke={K.mute} strokeWidth={1.4} />
        <Coil x1={112} x2={140} y0={y0} y1={y1} n={k(n1)} side={-1} color={K.acc} />
        <Coil x1={200} x2={228} y0={y0} y1={y1} n={k(n2)} side={1} color={K.warm} />
        <path d={`M 107 ${y0 + 2} H 44 V 86 M 44 114 V ${y1 - 2} H 107`} fill="none" stroke={K.acc} strokeWidth={1.8} />
        <circle cx={44} cy={100} r={14} fill="#fff" stroke={K.ink} strokeWidth={1.8} /><path d="M 35 100 q 4.5 -9 9 0 t 9 0" fill="none" stroke={K.ink} strokeWidth={1.8} />
        <path d={`M 233 ${y0 + 2} H 296 V 80 M 296 120 V ${y1 - 2} H 233`} fill="none" stroke={K.warm} strokeWidth={1.8} />
        <rect x={288} y={80} width={16} height={40} fill="#fff" stroke={K.ink} strokeWidth={1.8} />
        <T x={326} y={104} s={14}>R</T>
        <T x={126} y={19} c={K.acc}>n₁ = {n1}</T><T x={214} y={19} c={K.warm}>n₂ = {n2}</T>
        <T x={4} y={42} a="start" c={K.acc}>U₁ = {sg(U1)} V</T><T x={336} y={42} a="end" c={K.warm}>U₂ = {sg(U2)} V</T>
        <T x={4} y={172} a="start" c={K.acc}>I₁ = {sg(I1)} A</T><T x={336} y={172} a="end" c={K.warm}>I₂ = {sg(I2)} A</T>
        <T x={W / 2} y={198} s={14} c={K.mute}>理想变压器：输入功率 = 输出功率 = {pw(P)}</T>
      </Svg>
      <Readout>U₂ = {sg(U1)} × {n2}/{n1} = {sg(U2)} V</Readout>
      <Note>U₁/U₂ = n₁/n₂，只由匝数比决定，和负载无关</Note>
      <Note>I₂ = U₂/R，U₁I₁ = U₂I₂；R 变小，I₂、I₁ 都变大</Note>
      <Slider label="n₁" value={n1} min={st} max={mx} step={st} onChange={setN1} show={q => `${q} 匝`} />
      <Slider label="n₂" value={n2} min={st} max={mx} step={st} onChange={setN2} show={q => `${q} 匝`} />
      <Slider label="负载 R" value={R} min={rM / 40} max={rM} step={rM / 40} onChange={setR} show={q => `${sg(q)} Ω`} />
    </>
  );
}

const Tr = ({ x, l1, l2, big }) => ( // 小变压器：两组匝数不同的线圈夹着铁芯；big：哪一侧匝数多
  <g>
    <rect x={x - 4} y={48} width={8} height={56} fill={K.mute} />
    {[-1, 1].map(sd => { const m = big === sd ? 6 : 3, g = 48 / m; return Array.from({ length: m }, (_, i) => <path key={sd + '-' + i} d={`M ${x + sd * 7} ${52 + g * i} a ${g / 2.4} ${g / 2} 0 0 ${sd > 0 ? 1 : 0} 0 ${g}`} fill="none" stroke={sd < 0 ? K.acc : K.warm} strokeWidth={2} />); })}
    <T x={x} y={122} s={13} c={K.mute}>{l1}</T><T x={x} y={138} s={13}>{l2}</T>
  </g>
);

function Line({ p }) {
  const pos = (v, d, lo, hi) => { const t = num(v, d); return t > 0 && Number.isFinite(t) ? clamp(t, lo, hi) : d; };
  const U1 = pos(p.U1, 220, 1, 1e6), R = pos(p.R, 22, 0.1, 1e6), P = (U1 * U1) / R, a = pos(p.n1, 200, 1, 1e6), b = pos(p.n2, 100, 1, 1e6);
  const k0 = b > a ? clamp(Math.round(b / a), 1, 1000) : 1, kM = Math.max(20, k0 * 2), rl0 = pos(p.Rl, 5, 0.01, 1e5), rM = Number((rl0 * 4).toPrecision(2));
  const [k, setK] = useState(k0);
  const [rl, setRl] = useState(rl0);
  const U2 = U1 * k, I = P / U2, loss = I * I * rl, dU = I * rl, bad = loss >= P * 0.999, pct = (loss / P) * 100, U3 = U2 - dU, w = clamp(loss / P, 0, 1) * 300;
  return (
    <>
      <Svg w={W} h={196}>
        <path d="M 38 56 H 67 M 38 96 H 67 M 89 56 H 236 M 89 96 H 236 M 258 56 H 300 M 258 96 H 300" fill="none" stroke={K.ink} strokeWidth={1.6} />
        <path d="M 24 56 H 40 M 24 96 H 40 M 24 56 V 62 M 24 90 V 96" stroke={K.ink} strokeWidth={1.6} fill="none" />
        <circle cx={24} cy={76} r={14} fill="#fff" stroke={K.ink} strokeWidth={1.8} /><path d="M 15 76 q 4.5 -9 9 0 t 9 0" fill="none" stroke={K.ink} strokeWidth={1.8} />
        <Tr x={78} l1={k === 1 ? '不升压' : '升压'} l2={k === 1 ? '1 : 1' : `1 : ${k}`} big={k === 1 ? 0 : 1} /><Tr x={247} l1={bad || U3 < U1 ? '用户端' : '降压'} l2={bad ? '—' : U3 < U1 ? `只有 ${sg(U3)} V` : `${sg(U3 / U1)} : 1`} big={bad || U3 / U1 < 1.05 ? 0 : -1} />
        <rect x={138} y={49} width={50} height={14} fill={K.warmSoft} stroke={K.warm} strokeWidth={1.8} />
        <T x={163} y={42} c={K.warm}>输电线 {sg(rl)} Ω</T>
        <T x={163} y={84} c={K.ink}>I = {sg(I)} A</T>
        <path d="M 300 56 V 62 M 300 90 V 96" stroke={K.ink} strokeWidth={1.6} /><rect x={292} y={62} width={16} height={28} fill="#fff" stroke={K.ink} strokeWidth={1.8} />
        <T x={4} y={42} a="start" s={13}>{kv(U1)}</T><T x={312} y={42} s={13}>用户</T>
        <T x={163} y={19} s={15} c={K.acc} b={700}>输电电压 {kv(U2)}</T>
        <T x={20} y={164} a="start" s={13} c={K.bad}>线路损耗 {bad ? '超过发电功率' : `${pw(loss)}（${pct < 0.01 ? '<0.01' : sg(pct, 2)}%）`}</T>
        {!bad && <T x={320} y={164} a="end" s={13} c={K.acc}>用户 {pw(P - loss, 4)}</T>}
        <rect x={20} y={172} width={300} height={18} rx={4} fill={K.acc2} /><rect x={20} y={172} width={w} height={18} rx={4} fill={K.bad} />
      </Svg>
      <Readout>{bad ? '电压太低，这么大的功率送不出去' : `P损 = I²R线 = ${pw(loss)}`}</Readout>
      <Note>发电功率 {pw(P)} 一定，I = P/U = {sg(I)} A</Note>
      <Note>{bad ? '把输电电压升高，电流就会变小' : `线上损失电压 ${sg(dU)} V；电压升到 n 倍，损耗变为 1/n²`}</Note>
      <Slider label="升压倍数" value={k} min={1} max={kM} step={1} onChange={setK} show={q => `${q} 倍`} />
      <Slider label="线路电阻" value={rl} min={rM / 40} max={rM} step={rM / 40} onChange={setRl} show={q => `${sg(q)} Ω`} />
    </>
  );
}

export default function Transformer({ p = {} }) {
  p = p && typeof p === 'object' ? p : {};
  return <Frame>{p.mode === 'line' ? <Line p={p} /> : <Basic p={p} />}</Frame>;
}
