'use client';
// decay：半衰期。N0(400) 个原子核，T(1) 半衰期。每个核的衰变时刻按指数分布随机取，数出来的个数围绕理论曲线起伏。
import { useEffect, useMemo, useRef, useState } from 'react';
import { K, num, clamp, fmt, round, Frame, Svg, Readout, Note, Row, Btn, Slider } from '../common';

const W = 340, H = 186, SZ = 142, GX = 194, GR = 334, GT = 26, GB = 150, M = 5; // 画 5 个半衰期
const X = u => GX + ((GR - GX) * u) / (M + 0.2);
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export default function Decay({ p }) {
  p = p || {};
  const N = clamp(Math.round(num(p.N0, 400)), 4, 900), T = clamp(num(p.T, 1), 1e-6, 1e12);
  const [u, setU] = useState(0); // 过了几个半衰期
  const [play, setPlay] = useState(false);
  const [seed, setSeed] = useState(7);
  const td = useMemo(() => { const r = rng(seed * 7919); return Array.from({ length: N }, () => -Math.log2(1 - r())); }, [N, seed]);
  const run = play && u < M;
  useEffect(() => {
    if (!run) return undefined;
    let id, last;
    const loop = t => { if (last != null) { const dt = Math.min(0.05, (t - last) / 1000); setU(v => Math.min(M, v + dt * 0.5)); } last = t; id = requestAnimationFrame(loop); };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [run]);

  const left = v => td.reduce((c, t) => c + (t > v ? 1 : 0), 0);
  const Y = n => GB - ((GB - GT) * n) / N;
  const cols = Math.ceil(Math.sqrt(N)), cell = SZ / cols, gap = Math.min(2, cell * 0.2);
  const theory = Array.from({ length: 61 }, (_, i) => `${i ? 'L' : 'M'}${X((M * i) / 60).toFixed(1)} ${Y(N * 2 ** (-(M * i) / 60)).toFixed(1)}`).join('');
  const n = left(u), th = N * 2 ** -u, k = round(u, 2);
  const real = useMemo(() => { const s = []; for (let i = 0; i <= 100; i++) { const v = (M * i) / 100; s.push([v, td.reduce((c, t) => c + (t > v ? 1 : 0), 0)]); } return s; }, [td]);
  const seen = real.filter(q => q[0] < u); seen.push([u, n]);
  const tick = v => (v % 1 === 0 ? String(v) : fmt(v, 1));
  const whole = Math.abs(u - Math.round(u)) < 1e-9 && u > 0;
  return (
    <Frame>
      <Svg w={W} h={H}>
        {td.map((t, i) => <rect key={i} x={6 + (i % cols) * cell + gap / 2} y={GT - 14 + Math.floor(i / cols) * cell + gap / 2} width={cell - gap} height={cell - gap} rx={Math.min(1.5, cell / 5)} fill={t > u ? K.acc : K.line} />)}
        <rect x={6} y={170} width={11} height={11} rx={2} fill={K.acc} /><text x={21} y={180} fontSize="13" fill={K.ink}>未衰变</text>
        <rect x={80} y={170} width={11} height={11} rx={2} fill={K.line} /><text x={95} y={180} fontSize="13" fill={K.ink}>已衰变</text>

        {[1, 0.5, 0.25].map(f => <g key={f}><line x1={GX} x2={f === 1 ? GX + 4 : X(Math.log2(1 / f))} y1={Y(N * f)} y2={Y(N * f)} stroke={K.mute} strokeDasharray="3 3" /><text x={GX - 9} y={Y(N * f) + 5} fontSize="13" fill={K.mute} textAnchor="end">{tick(N * f)}</text></g>)}
        {[1, 2].map(v => <line key={v} x1={X(v)} x2={X(v)} y1={Y(N * 2 ** -v)} y2={GB} stroke={K.mute} strokeDasharray="3 3" />)}
        <path d={`M ${GX} ${GT - 12} V ${GB} H ${GR + 4}`} fill="none" stroke={K.mute} strokeWidth={1.5} />
        {[1, 2, 3, 4, 5].map(v => <text key={v} x={X(v)} y={GB + 16} fontSize="13" fill={K.mute} textAnchor="middle">{v === 1 ? '' : v}T</text>)}
        <text x={GX + 7} y={GT - 6} fontSize="14" fontStyle="italic" fill={K.ink}>N</text>
        <text x={GR + 2} y={GB - 14} fontSize="14" fontStyle="italic" fill={K.ink} textAnchor="end">t</text>
        <path d={theory} fill="none" stroke={K.mute} strokeWidth={1.8} strokeDasharray="6 4" />
        <path d={seen.map((q, i) => `${i ? 'L' : 'M'}${X(q[0]).toFixed(1)} ${Y(q[1]).toFixed(1)}`).join('')} fill="none" stroke={K.acc} strokeWidth={2.6} />
        <circle cx={X(u)} cy={Y(n)} r={5.5} fill={K.warm} stroke="#fff" strokeWidth={1.5} />
        <text x={GR} y={GT + 12} fontSize="13" fill={K.mute} textAnchor="end">虚线：理论值</text>
        <text x={GR} y={GT + 30} fontSize="13" fill={K.acc} textAnchor="end">实线：数出来的</text>
      </Svg>
      <Readout>{u === 0 ? `开始：${N} 个` : `t = ${k === 1 ? '' : fmt(k)}T${T !== 1 ? ` = ${fmt(k * T)}` : ''}：还剩 ${n} 个`}</Readout>
      <Note>理论值 N = N₀×(1/2)<sup>{fmt(k)}</sup> {whole || u === 0 ? '=' : '≈'} {fmt(th, 1)}</Note>
      <Note>哪个核先衰变是随机的，大量的核合起来才有规律</Note>
      <Slider label="时间 t" value={u} min={0} max={M} step={0.05} onChange={v => { setPlay(false); setU(round(v, 2)); }} show={v => `${fmt(v)}T`} />
      <Row>
        <Btn on={run} onClick={() => { if (run) setPlay(false); else { if (u >= M) setU(0); setPlay(true); } }}>{run ? '暂停' : u >= M ? '重来' : '播放'}</Btn>
        <Btn onClick={() => { setPlay(false); setU(0); setSeed(s => s + 1); }}>换一批</Btn>
      </Row>
    </Frame>
  );
}
