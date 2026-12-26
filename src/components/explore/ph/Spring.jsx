'use client';
// spring：mode "hooke" 拖钩码看伸长，同步画 F-x 图；"shm" 水平弹簧振子动画和 x-t 图。
// 参数：mode("hooke") k(100 N/m) m(1 kg) A(4 cm)
import { useCallback, useEffect, useRef, useState } from 'react';
import { K, num, clamp, fmt, round, Frame, Svg, Readout, Note, Slider, Btn, Handle, useDrag } from '../common';

const W = 340;
// 固定小数位（动画时数字不跳宽），负号用 −
const fx = (v, k = 1) => { const r = Math.abs(v) < 0.5 / 10 ** k ? 0 : v; return (r < 0 ? '−' : '') + Math.abs(r).toFixed(k); };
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
// 播放钟：0→T，rate = 每秒真实时间走多少；停在起点，卸载时取消
function useClock(T, rate = 1) {
  const [t, setT] = useState(0);
  const [on, setOn] = useState(false);
  const cur = useRef(0);
  useEffect(() => {
    if (!on) return undefined;
    let id, last = null;
    const f = now => {
      if (last != null) {
        cur.current = Math.min(T, cur.current + Math.min(0.05, (now - last) / 1000) * rate);
        setT(cur.current);
        if (cur.current >= T) { setOn(false); return; }
      }
      last = now; id = requestAnimationFrame(f);
    };
    id = requestAnimationFrame(f);
    return () => cancelAnimationFrame(id);
  }, [on, T, rate]);
  const seek = v => { setOn(false); cur.current = clamp(v, 0, T); setT(cur.current); };
  const toggle = () => {
    if (on) { setOn(false); return; }
    if (cur.current >= T * 0.9999) { cur.current = 0; setT(0); }
    setOn(true);
  };
  return { t: Math.min(t, T), T, on, seek, toggle };
}
function Play({ c, unit = 's', k = 1 }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
      <Btn on={c.on} onClick={c.toggle}>{c.on ? '暂停' : c.t >= c.T * 0.9999 ? '重来' : '播放'}</Btn>
      <div style={{ flex: 1, minWidth: 0 }}><Slider label="时间" value={c.t} min={0} max={c.T} step={c.T / 200} onChange={c.seek} show={v => `${fx(v, k)} ${unit}`} /></div>
    </div>
  );
}
const nice = (span, n) => { const r = span / n, e = 10 ** Math.floor(Math.log10(r)), m = r / e; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * e; };
// 坐标图：l r t b 是像素边界，横轴 [0, x1]，纵轴取整到刻度
function mkPlot(l, r, t, b, x1, lo, hi, n = 4) {
  if (hi - lo < 1e-6) hi = lo + 1;
  const st = nice(hi - lo, n);
  lo = Math.floor(lo / st + 1e-9) * st; hi = Math.ceil(hi / st - 1e-9) * st;
  return { l, r, t, b, x1, lo, hi, st, X: v => l + (v / x1) * (r - l), Y: v => b - ((v - lo) / (hi - lo)) * (b - t) };
}
function Grid({ P, xl, yl, n = 6 }) {
  const sx = nice(P.x1, n), xs = [], ys = [];
  for (let i = 1; i * sx <= P.x1 * 1.0001; i++) xs.push(i * sx);
  for (let i = Math.round(P.lo / P.st); i * P.st <= P.hi + P.st * 0.01; i++) ys.push(i * P.st);
  const zero = P.Y(clamp(0, P.lo, P.hi));
  return (
    <g>
      {xs.map(v => <line key={'x' + v} x1={P.X(v)} x2={P.X(v)} y1={P.t} y2={P.b} stroke={K.grid} />)}
      {ys.map(v => <line key={'y' + v} x1={P.l} x2={P.r} y1={P.Y(v)} y2={P.Y(v)} stroke={K.grid} />)}
      <line x1={P.l} x2={P.r + 6} y1={zero} y2={zero} stroke={K.mute} strokeWidth="1.5" />
      <line x1={P.l} x2={P.l} y1={P.t - 5} y2={P.b} stroke={K.mute} strokeWidth="1.5" />
      {xs.map(v => <text key={'tx' + v} x={P.X(v)} y={P.b + 15} fontSize="13" fill={K.mute} textAnchor="middle">{fmt(v, 3)}</text>)}
      {ys.map(v => <text key={'ty' + v} x={P.l - 6} y={P.Y(v) + 4.5} fontSize="13" fill={K.mute} textAnchor="end">{fmt(v, 3)}</text>)}
      <text x={P.r + 10} y={P.b + 15} fontSize="13" fill={K.ink}>{xl}</text>
      <text x={P.l + 6} y={P.t - 6} fontSize="13" fill={K.ink}>{yl}</text>
    </g>
  );
}
// 弹簧折线：沿 x 或 y 方向从 s 到 e
function coil(s, e, c, vert, n = 11, w = 9) {
  const q0 = 8, L = e - s - 2 * q0, pts = [[s, 0], [s + q0, 0]];
  for (let i = 0; i < n; i++) pts.push([s + q0 + (L * (i + 0.5)) / n, i % 2 ? -w : w]);
  pts.push([e - q0, 0], [e, 0]);
  return pts.map(([a, b]) => (vert ? `${c + b},${a}` : `${a},${c + b}`)).join(' ');
}

function Hooke({ k0 }) {
  const XM = 10; // 最大伸长 cm
  const [k, setK] = useState(k0);
  const [x, setX] = useState(4);
  const kMax = 2 * k0, step = nice(kMax, 40);
  const F = (k * x) / 100;
  const y0 = 92, px = 13, y = y0 + x * px; // 弹簧下端
  const svgRef = useRef(null);
  const drag = useDrag(svgRef, useCallback((id, s) => setX(clamp(Math.round(((s.y - 14 - y0) / px) * 2) / 2, 0, XM)), []));
  const P = mkPlot(190, 304, 40, 214, XM, 0, (kMax * XM) / 100, 5);
  return (
    <Frame>
      <Svg w={W} h={262} svgRef={svgRef}>
        <line x1={34} x2={122} y1={18} y2={18} stroke={K.ink} strokeWidth="3" />
        <polyline points={coil(18, y, 78, true)} fill="none" stroke={K.acc} strokeWidth="2" strokeLinejoin="round" />
        {/* 刻度尺：从原长处起，每格 1 cm */}
        {Array.from({ length: XM + 1 }, (_, i) => <line key={i} x1={112} x2={i % 5 ? 118 : 123} y1={y0 + i * px} y2={y0 + i * px} stroke={K.mute} />)}
        <line x1={112} x2={112} y1={y0} y2={y0 + XM * px} stroke={K.mute} />
        {[0, 5, 10].map(i => <text key={i} x={128} y={y0 + i * px + 4.5} fontSize="13" fill={K.mute}>{i}{i === 10 ? ' cm' : ''}</text>)}
        <line x1={26} x2={112} y1={y0} y2={y0} stroke={K.mute} strokeDasharray="4 4" />
        <Tx x={22} y={y0 - 7} a="start" c={K.mute} s={13}>原长</Tx>
        {x >= 1.5 && <><Arrow x1={40} y1={y0} x2={40} y2={y} color={K.warm} w={2} /><Tx x={31} y={(y0 + y) / 2 + 5} a="end" c={K.warm} b>x</Tx></>}
        <Grid P={P} xl="" yl="F/N" n={5} />
        <text x={P.r + 2} y={P.b + 32} fontSize="13" fill={K.ink} textAnchor="end">x/cm</text>
        <line x1={P.X(0)} y1={P.Y(0)} x2={P.X(XM)} y2={P.Y((k * XM) / 100)} stroke={K.acc} strokeWidth="2.4" />
        <path d={`M${P.X(x)} ${P.b}V${P.Y(F)}H${P.l}`} fill="none" stroke={K.mute} strokeDasharray="4 4" />
        <circle cx={P.X(x)} cy={P.Y(F)} r={5} fill={K.warm} />
        <Handle x={78} y={y + 14} r={10} color={K.acc} onPointerDown={drag('w')} />
      </Svg>
      <Readout>x = {fmt(x)} cm，F = {fmt(F)} N</Readout>
      <Note>F = kx = {fmt(k)} N/m × {fmt(x / 100, 3)} m；图线的斜率就是 k</Note>
      <Note>上下拖动弹簧下端</Note>
      <Slider label="k" value={k} min={Math.max(step, round(k0 / 4 / step, 0) * step)} max={kMax} step={step} onChange={setK} show={v => `${fmt(v)} N/m`} />
    </Frame>
  );
}

function Shm({ k, m0, A0 }) {
  const [m, setM] = useState(m0);
  const [A, setA] = useState(A0);
  const w = Math.sqrt(k / m), T1 = (2 * Math.PI) / w;
  const Tx0 = 2 * 2 * Math.PI * Math.sqrt(m0 / k); // 横轴固定为初始质量的 2 个周期
  const c = useClock(Tx0, Tx0 / 6), t = c.t; // 6 秒放完，快慢标在下面
  const AM = Math.max(A0 * 1.5, 1);
  const x = A * Math.cos(w * t), v = (-A * w * Math.sin(w * t)) / 100, a = -w * w * (x / 100);
  const cx = 186, s = 84 / AM, X = cx + x * s, gy = 74;
  const P = mkPlot(44, 302, 126, 226, Tx0, -AM, AM, 4);
  let d = ''; for (let i = 0; i <= 160; i++) { const z = (Tx0 * i) / 160; d += `${i ? 'L' : 'M'}${P.X(z).toFixed(1)} ${P.Y(A * Math.cos(w * z)).toFixed(1)}`; }
  const near0 = Math.abs(x) < 0.06 * A, end = Math.abs(x) > 0.995 * A;
  const aLen = (x / AM) * 40, rate = 6 / Tx0, big = v => fmt(v, Math.abs(v) < 0.1 ? 3 : 2);
  return (
    <Frame>
      <Svg w={W} h={248}>
        <path d={`M20 34V${gy}H332`} fill="none" stroke={K.ink} strokeWidth="2" />
        <polyline points={coil(20, X - 15, gy - 15, false, 13, 8)} fill="none" stroke={K.acc} strokeWidth="2" strokeLinejoin="round" />
        <rect x={X - 15} y={gy - 28} width={30} height={27} fill={K.soft} stroke={K.acc} strokeWidth="1.8" />
        <line x1={cx} x2={cx} y1={gy - 34} y2={gy + 6} stroke={K.mute} strokeDasharray="4 4" />
        <Tx x={cx} y={gy + 20} c={K.mute} s={13}>O</Tx>
        {[-1, 1].map(i => <g key={i}><line x1={cx + i * A * s} x2={cx + i * A * s} y1={gy} y2={gy + 6} stroke={K.mute} /><Tx x={cx + i * A * s} y={gy + 20} c={K.mute} s={13}>{i < 0 ? '−A' : 'A'}</Tx></g>)}
        {Math.abs(aLen) > 3 && <><Arrow x1={X} y1={gy - 38} x2={X - aLen} y2={gy - 38} color={K.warm} /><Tx x={X + Math.sign(x) * 9} y={gy - 33} c={K.warm} b s={14}>F</Tx></>}
        <Grid P={P} xl="t/s" yl="x/cm" n={5} />
        <path d={d} fill="none" stroke={K.acc} strokeWidth="2.4" />
        <line x1={P.X(t)} x2={P.X(t)} y1={P.t} y2={P.b} stroke={K.mute} strokeDasharray="4 4" />
        <circle cx={P.X(t)} cy={P.Y(x)} r={5} fill={K.acc} />
      </Svg>
      <Readout>T = 2π√(m/k) = {fmt(T1)} s</Readout>
      <Note>x = {fx(x)} cm，v = {fx(v, 2)} m/s，a = {fx(a, 2)} m/s²</Note>
      <Note>{near0 ? '平衡位置：回复力为 0，速度最大' : end ? '最大位移处：速度为 0，回复力最大' : '回复力 F = −kx，始终指向平衡位置 O'}</Note>
      <Play c={c} k={Tx0 < 3 ? 2 : 1} />
      <Slider label="A" value={A} min={round(AM / 8, 2)} max={AM} step={round(AM / 24, 3) || 0.1} onChange={setA} show={v => `${fmt(v)} cm`} />
      <Slider label="m" value={m} min={round(m0 / 4, 3) || m0 / 4} max={m0 * 4} step={m0 / 4} onChange={setM} show={v => `${big(v)} kg`} />
      {(rate > 1.5 || rate < 0.67) && <Note>动画{rate > 1 ? `放慢到 1/${fmt(rate, 0)}` : `加快到 ${fmt(1 / rate, 1)} 倍`}，时间刻度是真实的；周期和 A 无关</Note>}
    </Frame>
  );
}

export default function Spring({ p }) {
  const q = p || {};
  const k = clamp(num(q.k, 100), 0.1, 1e5);
  if (q.mode === 'shm') return <Shm k={k} m0={clamp(num(q.m, 1), 0.001, 1e3)} A0={clamp(Math.abs(num(q.A, 4)), 0.1, 200)} />;
  return <Hooke k0={k} />;
}
