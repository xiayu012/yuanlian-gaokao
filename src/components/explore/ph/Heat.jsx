'use client';
// heat：匀速加热的温度曲线 + 粒子。mode "melt" 冰熔化 / "amorph" 非晶体（松香）/ "boil" 水沸腾。
// 冰、水按 0.1 kg、每秒吸热 50 J、不计散热算：c冰 2.1、c水 4.2 kJ/(kg·℃)，熔化热 334、汽化热 2260 kJ/kg。非晶体的曲线是示意。
import { useEffect, useState } from 'react';
import { K, clamp, fmt, round, Frame, Svg, Readout, Note, Row, Btn, Slider } from '../common';

const W = 340, H = 184, BX = 8, BY = 14, BW = 134, BH = 136, GX = 190, GR = 332, GT = 24, GB = 150;
const PW = 3; // 每分钟吸热 kJ
const M1 = (0.1 * 2.1 * 40) / PW, M2 = M1 + (0.1 * 334) / PW, M3 = M2 + (0.1 * 4.2 * 40) / PW; // 2.8、13.9、19.5 min
const B1 = (0.1 * 4.2 * 20) / PW; // 2.8 min
const AM = (() => { const a = [0]; for (let i = 1; i <= 100; i++) { const u = (i - 0.5) / 100; a.push(a[i - 1] + 1 - 0.6 * Math.exp(-(((u - 0.5) / 0.2) ** 2))); } return a.map(v => v / a[100]); })();
const amorph = t => { const q = clamp(t / 10, 0, 1) * 100, i = Math.min(99, Math.floor(q)); return 20 + 80 * (AM[i] + (AM[i + 1] - AM[i]) * (q - i)); };
const CFG = {
  melt: { T: t => (t < M1 ? -40 + (40 * t) / M1 : t < M2 ? 0 : (40 * (t - M2)) / (M3 - M2)), end: M3, y: [-50, 48], yt: [-40, 0, 40], xt: [5, 10, 15] },
  boil: { T: t => (t < B1 ? 80 + (20 * t) / B1 : 100), end: 10, y: [74, 106], yt: [80, 90, 100], xt: [2, 4, 6, 8] },
  amorph: { T: amorph, end: 10, y: [8, 108], yt: [20, 60, 100], xt: [2, 4, 6, 8] },
};
const rnd = k => { const s = Math.sin(k * 91.7 + 12.3) * 43758.5453; return s - Math.floor(s); };
const smooth = v => { const c = clamp(v, 0, 1); return c * c * (3 - 2 * c); };
const COLS = 7, ROWS = 6, SP = 17.5;
const PT = Array.from({ length: COLS * ROWS }, (_, i) => {
  const c = i % COLS, r = Math.floor(i / COLS); // r = 0 在最下面
  return {
    sx: BX + BW / 2 + (c - (COLS - 1) / 2) * SP, sy: BY + BH - 11 - r * SP,
    lx: clamp(BX + BW / 2 + (c - (COLS - 1) / 2 + (r % 2 ? 0.28 : -0.28)) * SP + (rnd(i) - 0.5) * 10, BX + 9, BX + BW - 9), ly: Math.min(BY + BH - 9, BY + BH - 11 - r * SP + (rnd(i + 50) - 0.5) * 10),
    a: rnd(i + 100) * 6.283, b: rnd(i + 150) * 6.283, w: 7 + 4 * rnd(i + 200), rank: (r + 0.9 * rnd(i + 250)) / ROWS,
  };
});

function Particles({ mode, t, T }) {
  const f = mode === 'melt' ? clamp((t - M1) / (M2 - M1), 0, 1) : smooth((T - 40) / 50);
  const hot = mode === 'melt' ? (T + 40) / 80 : (T - 20) / 80;
  return PT.map((q, i) => {
    const m = mode === 'melt' ? smooth((f * 1.18 - q.rank) / 0.18) : 1; // 1 = 已经离开规则位置
    const vib = mode === 'melt' ? 0.8 + 1.8 * hot : 0.6 + 1.8 * f, flow = mode === 'melt' ? 5 * m : 5 * f;
    const x = q.sx + (q.lx - q.sx) * m + vib * Math.sin(q.w * t + q.a) + flow * Math.sin(1.7 * t + q.b);
    const y = q.sy + (q.ly - q.sy) * m + vib * Math.cos(q.w * 1.13 * t + q.b) + flow * 0.7 * Math.cos(1.3 * t + q.a);
    return <circle key={i} cx={clamp(x, BX + 7, BX + BW - 7)} cy={clamp(y, BY + 8, BY + BH - 7)} r={5.6} fill={mode === 'melt' && m < 0.5 ? K.acc : mode === 'melt' ? K.blue : K.acc} opacity={0.85} />;
  });
}
function Boil({ t }) {
  const on = t >= B1, gone = on ? ((t - B1) * PW) / (0.1 * 2260) : 0; // 已经汽化的比例
  const depth = 92 * (1 - gone), top = BY + BH - depth, floor = BY + BH;
  const out = [];
  for (let i = 0; i < 70; i++) {
    const x = BX + 7 + rnd(i) * (BW - 14) + 2 * Math.sin(8 * t + i), y = top + 6 + rnd(i + 300) * (depth - 12) + 2 * Math.cos(7 * t + 2 * i);
    out.push(<circle key={'w' + i} cx={x} cy={y} r={2.4} fill={K.blue} opacity={0.75} />);
  }
  const near = clamp((t - 0.8) / (B1 - 0.8), 0, 1), nb = on ? 9 : Math.round(5 * near);
  for (let i = 0; i < nb; i++) {
    const u = (t * (on ? 1.6 : 0.9) + rnd(i + 20)) % 1, y = floor - 8 - u * (depth - 14);
    // 沸腾前：气泡上升中变小；沸腾时：上升中变大
    const r = on ? 4 + 7 * u : 4.5 * (1 - u);
    if (r < 0.8) continue;
    const x = BX + 16 + ((i + 0.5) / (on ? 9 : 5)) * (BW - 32);
    out.push(<g key={'b' + i}><circle cx={x} cy={y} r={r} fill="#fff" stroke={K.blue} strokeWidth={1.4} />{on && r > 5 && <circle cx={x + r * 0.3} cy={y - r * 0.2} r={2} fill={K.warm} />}</g>);
  }
  const vn = on ? Math.min(12, 5 + Math.floor((t - B1) * 2)) : 0;
  for (let i = 0; i < vn; i++) {
    const u = (t * 0.8 + rnd(i + 400)) % 1;
    out.push(<circle key={'v' + i} cx={BX + 10 + rnd(i + 500) * (BW - 20) + 6 * Math.sin(3 * t + i)} cy={top - 5 - u * (top - BY + 4)} r={2.4} fill={K.warm} opacity={1 - 0.7 * u} />);
  }
  return <g><rect x={BX} y={top} width={BW} height={depth} fill={K.blueSoft} />{out}</g>;
}

export default function Heat({ p }) {
  p = p || {};
  const mode = CFG[p.mode] ? p.mode : 'melt', c = CFG[mode];
  const [t, setT] = useState(0);
  const [play, setPlay] = useState(false);
  const run = play && t < c.end;
  useEffect(() => {
    if (!run) return undefined;
    let id, last;
    const loop = s => { if (last != null) { const dt = Math.min(0.05, (s - last) / 1000); setT(v => Math.min(c.end, v + (dt * c.end) / 12)); } last = s; id = requestAnimationFrame(loop); };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [run, c]);

  const T = c.T(t);
  const X = v => GX + ((GR - GX) * v) / (c.end * 1.03), Y = v => GB - ((GB - GT) * (v - c.y[0])) / (c.y[1] - c.y[0]);
  const line = to => { const keys = (mode === 'melt' ? [0, M1, M2, M3] : mode === 'boil' ? [0, B1, 10] : Array.from({ length: 51 }, (_, i) => i / 5)).filter(v => v < to); keys.push(to); return keys.map((v, i) => `${i ? 'L' : 'M'}${X(v).toFixed(1)} ${Y(c.T(v)).toFixed(1)}`).join(''); };
  let state, note;
  if (mode === 'melt') {
    if (t < M1 - 1e-6) { state = '冰，升温'; note = '粒子排得整齐，在原位振动，越热振得越厉害'; }
    else if (t < M2 - 1e-6) { state = '冰水共存，吸热不升温'; note = '热量用来拆开整齐的排列，平均动能不变，势能增大'; }
    else { state = '水，升温'; note = '排列已经打乱，粒子可以流动；水比冰升温慢'; }
  } else if (mode === 'boil') {
    if (t < B1 - 1e-6) { state = '升温，还没沸腾'; note = '气泡上升时越来越小，到不了水面就没了'; }
    else { state = '沸腾，吸热不升温'; note = '气泡上升时越来越大，到水面破开'; }
  } else if (T < 42) { state = '硬的'; note = '粒子本来就排得没有规则'; }
  else if (T < 80) { state = '慢慢变软'; note = '没有固定的熔点，边吸热边升温'; }
  else { state = '变成液体'; note = '全程温度一直在升，没有水平的一段'; }

  const L = (x, y, s, a = 'middle') => <text x={x} y={y} fontSize="13" fill={K.ink} textAnchor={a}>{s}</text>;
  return (
    <Frame>
      <Svg w={W} h={H}>
        {mode === 'boil' ? <Boil t={t} /> : <Particles mode={mode} t={t} T={T} />}
        <path d={`M ${BX} ${BY} V ${BY + BH} H ${BX + BW} V ${BY}`} fill="none" stroke={K.ink} strokeWidth={2} />
        {[-36, 0, 36].map(d => <path key={d} d={`M ${BX + BW / 2 + d} 164 v -9 m -4 4 l 4 -4 l 4 4`} fill="none" stroke={K.warm} strokeWidth={2} />)}
        <text x={BX + BW / 2} y={179} fontSize="13" fill={K.warm} textAnchor="middle">匀速加热</text>

        {c.yt.map(v => <g key={v}><line x1={GX} x2={GR} y1={Y(v)} y2={Y(v)} stroke={K.grid} /><text x={GX - 9} y={Y(v) + 5} fontSize="13" fill={K.mute} textAnchor="end">{fmt(v)}</text></g>)}
        {c.xt.map(v => <text key={v} x={X(v)} y={GB + 16} fontSize="13" fill={K.mute} textAnchor="middle">{v}</text>)}
        <path d={`M ${GX} ${GT - 8} V ${GB} H ${GR + 4}`} fill="none" stroke={K.mute} strokeWidth={1.5} />
        <text x={GX + 6} y={GT - 8} fontSize="13" fill={K.ink}>温度 / ℃</text>
        <text x={GR + 4} y={GB + 32} fontSize="13" fill={K.ink} textAnchor="end">时间 / min</text>
        <path d={line(c.end)} fill="none" stroke={K.line} strokeWidth={3} />
        <path d={line(t)} fill="none" stroke={K.acc} strokeWidth={3} />
        {mode === 'melt' && <>{L(X((M1 + M2) / 2), Y(0) + 19, '固液共存')}{L(X(M1) + 4, Y(-32), '固态', 'start')}{L(X(16.2) - 6, Y(24), '液态', 'end')}</>}
        {mode === 'boil' && <>{L(X(6.4), Y(100) + 20, '沸腾')}{L(X(1.7) + 9, Y(86), '升温', 'start')}</>}
        {mode === 'amorph' && <>{L(GR, Y(28), '没有水平的一段', 'end')}</>}
        <circle cx={X(t)} cy={Y(T)} r={5.5} fill={K.warm} stroke="#fff" strokeWidth={1.5} />
      </Svg>
      <Readout>{fmt(round(T, 0), 0)} ℃：{state}</Readout>
      <Note>{note}</Note>
      <Slider label="时间" value={t} min={0} max={round(c.end, 1)} step={0.1} onChange={v => { setPlay(false); setT(Math.min(v, c.end)); }} show={v => `${fmt(v, 1)} min`} />
      <Row><Btn on={run} onClick={() => { if (run) setPlay(false); else { if (t >= c.end - 0.05) setT(0); setPlay(true); } }}>{run ? '暂停' : t >= c.end - 0.05 ? '重来' : '播放'}</Btn></Row>
    </Frame>
  );
}
