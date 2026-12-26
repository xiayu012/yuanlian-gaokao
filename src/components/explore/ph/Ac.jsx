'use client';
// ac：线圈在匀强磁场中匀速转动，从中性面开始计时，e = Em·sin ωt，Φ = Φm·cos ωt。
// 参数：Em(10 V) T(0.02 s) show 可含 "flux"（画 Φ-t 图，默认有）"eff"（画有效值）
import { useEffect, useMemo, useState } from 'react';
import { K, num, clamp, Frame, Svg, Readout, Note, Row, Btn, Slider } from '../common';

const W = 340, H = 322;
const arr = v => (Array.isArray(v) ? v : typeof v === 'string' ? [v] : []);
const sg = (v, n = 3) => { if (!Number.isFinite(v) || Math.abs(v) < 1e-9) return '0'; const s = Number(v.toPrecision(n)); return (s < 0 ? '−' : '') + String(Math.abs(s)); };
const T = ({ x, y, children, c = K.ink, a = 'middle', s = 14, b = 600 }) => (
  <text x={x} y={y} fontSize={s} fill={c} fontWeight={b} textAnchor={a} stroke="#fff" strokeWidth={3.5} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>{children}</text>
);
const NP = 24; // 每周期分 24 格（15° 一格），滑块正好落在特殊位置
const FR = ['0', 'T/4', 'T/2', '3T/4', 'T', '5T/4', '3T/2', '7T/4', '2T'];

export default function Ac({ p = {} }) {
  p = p && typeof p === 'object' ? p : {};
  const show = useMemo(() => (p.show === undefined || p.show === null ? ['flux'] : arr(p.show)), [p.show]);
  const pos = (v, d) => { const t = num(v, d); return t > 0 && Number.isFinite(t) ? clamp(t, 1e-4, 1e6) : d; };
  const Em = pos(p.Em, 10), TT = pos(p.T, 0.02);
  const [n, setN] = useState(0); // 转过的圈数 0～2
  const [run, setRun] = useState(false);
  useEffect(() => {
    if (!run) return undefined;
    let id, last = null;
    const step = ts => { if (last != null) { const dt = Math.min(0.05, (ts - last) / 1000); setN(q => Math.min(2, q + dt / 4)); } last = ts; id = requestAnimationFrame(step); };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [run]);
  useEffect(() => { if (run && n >= 2) setRun(false); }, [run, n]);
  const play = () => { if (run) { setRun(false); return; } if (n >= 2) setN(0); setRun(true); };

  const th = 2 * Math.PI * n, sn = Math.abs(Math.sin(th)) < 1e-9 ? 0 : Math.sin(th), cs = Math.abs(Math.cos(th)) < 1e-9 ? 0 : Math.cos(th), e = Em * sn;
  // 端面图：线圈看成一条线，a 边开始在上，逆时针转；磁场向右
  const C = [170, 80], R = 48, ax = C[0] - R * sn, ay = C[1] - R * cs, bx = C[0] + R * sn, by = C[1] + R * cs;
  const vx = -cs, vy = -sn; // a 边速度方向（数学坐标，y 向上）
  const wireEnd = (x, y, out, name) => ( // out：电流向外 ⊙；0 表示没有电流
    <g><circle cx={x} cy={y} r={9} fill={sn === 0 ? '#fff' : K.warmSoft} stroke={K.warm} strokeWidth={2} />
      {out > 0 && <circle cx={x} cy={y} r={3} fill={K.warm} />}{out < 0 && <path d={`M ${x - 4} ${y - 4} l 8 8 M ${x + 4} ${y - 4} l -8 8`} stroke={K.warm} strokeWidth={2} />}
      <T x={C[0] + (x - C[0]) * 1.4} y={C[1] + (y - C[1]) * 1.42 + 5} s={14}>{name}</T></g>
  );
  // 波形图
  const gl = 36, gr = 322, gm = 234, A = 52, GX = q => gl + (q / 2) * (gr - gl), pts = f => { const o = []; for (let i = 0; i <= 96; i++) o.push(`${GX(i / 48).toFixed(1)},${(gm - A * f(2 * Math.PI * (i / 48))).toFixed(1)}`); return o.join(' '); };
  const eff = show.includes('eff'), flux = show.includes('flux') && !p?.basic, Ee = Em / Math.SQRT2;
  const q4 = n * 4, on4 = Math.abs(q4 - Math.round(q4)) < 1e-6;
  const why = sn === 0 ? '中性面：Φ 最大，变化率为 0，e = 0，电流换向'
    : cs === 0 ? '线圈平面和磁感线平行：Φ = 0，变化最快，|e| 最大' : sn * cs > 0 ? '离开中性面：|Φ| 减小，变化越来越快，|e| 增大' : '转向中性面：|Φ| 增大，变化越来越慢，|e| 减小';
  return (
    <Frame>
      <Svg w={W} h={H}>
        {[-44, -22, 0, 22, 44].map(d => <g key={d}><line x1={52} x2={288} y1={C[1] + d} y2={C[1] + d} stroke={K.line} strokeWidth={1.6} /><polygon points={`${84},${C[1] + d} 75,${C[1] + d - 4} 75,${C[1] + d + 4}`} fill={K.mute} /></g>)}
        <rect x={14} y={C[1] - 56} width={38} height={112} fill={K.bad} /><rect x={288} y={C[1] - 56} width={38} height={112} fill={K.blue} />
        <text x={33} y={C[1] + 7} fontSize="20" fontWeight="700" fill="#fff" textAnchor="middle">N</text><text x={307} y={C[1] + 7} fontSize="20" fontWeight="700" fill="#fff" textAnchor="middle">S</text>
        <line x1={C[0]} x2={C[0]} y1={C[1] - 64} y2={C[1] + 64} stroke={K.mute} strokeDasharray="4 4" strokeWidth={1.2} />
        <T x={326} y={152} a="end" s={13} c={K.mute} b={400}>{p?.basic ? '' : '虚线：中性面'}</T>
        <line x1={ax} y1={ay} x2={bx} y2={by} stroke={K.ink} strokeWidth={3} />
        <circle cx={C[0]} cy={C[1]} r={3.5} fill={K.ink} />
        <line x1={ax} y1={ay} x2={ax + vx * 34} y2={ay - vy * 34} stroke={K.acc} strokeWidth={2.4} /><polygon transform={`translate(${ax + vx * 38} ${ay - vy * 38}) rotate(${(-Math.atan2(vy, vx) * 180) / Math.PI})`} points="4,0 -8,-5 -8,5" fill={K.acc} />
        <T x={ax + vx * 50} y={ay - vy * 50 + 5} c={K.acc}>v</T>
        {wireEnd(ax, ay, Math.sign(sn), 'a')}{wireEnd(bx, by, -Math.sign(sn), 'b')}

        {[1, 2, 3, 4].map(i => <g key={i}><line x1={GX(i / 2)} x2={GX(i / 2)} y1={gm - A} y2={gm + A} stroke={K.grid} strokeWidth={1.2} /></g>)}
        {[A, -A].map(d => <line key={d} x1={gl} x2={gr} y1={gm - d} y2={gm - d} stroke={K.grid} strokeWidth={1.2} />)}
        {eff && <g><line x1={gl} x2={gr} y1={gm - A / Math.SQRT2} y2={gm - A / Math.SQRT2} stroke={K.acc} strokeDasharray="6 4" strokeWidth={1.6} /></g>}
        <path d={`M ${gl} ${gm - A - 12} V ${gm + A + 8} M ${gl} ${gm} H ${gr + 10}`} fill="none" stroke={K.mute} strokeWidth={1.5} />
        {flux && <polyline points={pts(Math.cos)} fill="none" stroke={K.blue} strokeWidth={1.8} strokeDasharray="6 4" />}
        <polyline points={pts(Math.sin)} fill="none" stroke={K.warm} strokeWidth={2.6} />
        <line x1={GX(n)} x2={GX(n)} y1={gm - A - 4} y2={gm + A + 4} stroke={K.ink} strokeWidth={1} strokeDasharray="3 3" />
        {flux && <circle cx={GX(n)} cy={gm - A * cs} r={5} fill={K.blue} stroke="#fff" strokeWidth={2} />}
        <circle cx={GX(n)} cy={gm - A * sn} r={6} fill={K.warm} stroke="#fff" strokeWidth={2} />
        {[1, 2, 3, 4].map(i => <T key={i} x={GX(i / 2)} y={gm + A + 16} s={13} c={K.mute} b={400}>{FR[i * 2]}</T>)}
        <T x={gl - 5} y={gm - A + 5} a="end" s={13} c={K.mute} b={400}>{p?.basic ? sg(Em) : 'Em'}</T><T x={gl - 5} y={gm + A + 5} a="end" s={13} c={K.mute} b={400}>{p?.basic ? '−' + sg(Em) : '−Em'}</T><T x={gl - 6} y={gm + 5} a="end" s={13} c={K.mute} b={400}>0</T>
        <T x={gl + 6} y={168} a="start" s={13} c={K.warm}>{p?.basic ? '电压' : 'e（实线）'}</T>{flux && <T x={gl + 76} y={168} a="start" s={13} c={K.blue}>Φ（虚线）</T>}
        {eff && <T x={gr + 8} y={168} a="end" s={13} c={K.acc}>有效值 {sg(Ee)} V</T>}
        <T x={W - 4} y={gm - 7} a="end" s={13} c={K.mute}>t</T>
        <T x={W / 2} y={318} s={13} c={K.mute} b={400}>{p?.basic ? `每 ${sg(TT)} s 转一圈，频率 ${sg(1 / TT)} Hz` : `Em = ${sg(Em)} V，T = ${sg(TT)} s，f = ${sg(1 / TT)} Hz`}</T>
      </Svg>
      <Readout>t = {on4 && Math.round(q4) > 0 ? `${FR[Math.round(q4)]} = ` : ''}{sg(n * TT)} s，{p?.basic ? '电压' : 'e ='} {sg(e)} V</Readout>
      {p?.basic ? <Note>{sn === 0 ? '导线顺着磁感线动，不切割，电压为 0' : cs === 0 ? '导线垂直切割磁感线，电压最大' : '每转半圈，电压的方向变一次'}</Note> : <Note>{why}</Note>}
      {eff && <Note>有效值 E = Em/√2 = {sg(Ee)} V（按发热效果等效）</Note>}
      <Slider label="时间" value={n} min={0} max={2} step={1 / NP} onChange={q => { setRun(false); setN(Math.round(q * NP) / NP); }} show={() => `转过 ${Math.round(n * 360)}°`} />
      <Row><Btn on={run} onClick={play}>{run ? '暂停' : n >= 2 ? '重来' : '播放'}</Btn></Row>
    </Frame>
  );
}
