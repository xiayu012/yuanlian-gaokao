'use client';
// photo：光电效应。W0(2.3 eV) 逸出功，nu(6，×10¹⁴ Hz) 频率，I(1) 光强（相对值）。
// Ek = hν − W0，eUc = Ek。每秒光子数 ∝ 光强/ν，所以饱和电流 ∝ 光强/ν。电子在 K、A 之间按匀强电场运动。
import { useCallback, useEffect, useRef, useState } from 'react';
import { K, num, clamp, fmt, round, Frame, Svg, Readout, Note, Row, Btn, Slider, Handle, useDrag } from '../common';

const W = 340, H = 172, HP = 0.4136; // h，单位 eV/(10¹⁴ Hz)
const PK = 18, PA = 134, PY = 84;    // 阴极、阳极、光斑高度
const U0 = -3.2, U1 = 3.6, GX = 172, GR = 334, GT = 26, GB = 130, IM = 2.2;
const X = u => GX + ((GR - GX) * (u - U0)) / (U1 - U0), Y = i => GB - ((GB - GT) * i) / IM;
const rnd = k => { const s = Math.sin(k * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };
const cur = (u, uc, is) => (uc <= 0 || u <= -uc ? 0 : is * (1 - Math.exp(-(((u + uc) / (0.6 + 0.9 * uc)) ** 1.5))));
const path = (uc, is) => Array.from({ length: 101 }, (_, i) => { const u = U0 + ((U1 - U0) * i) / 100; return `${i ? 'L' : 'M'}${X(u).toFixed(1)} ${Y(cur(u, uc, is)).toFixed(1)}`; }).join('');

// 光子：沿光路的一小段波，波长 ∝ 1/ν
const S0 = [104, 4], D = Math.hypot(PK + 4 - S0[0], PY - S0[1]), UX = (PK + 4 - S0[0]) / D, UY = (PY - S0[1]) / D;
function packet(s, lam) {
  let d = '';
  for (let i = 0; i <= 24; i++) { const q = (i / 24) * 18, a = 4 * Math.sin((2 * Math.PI * q) / lam) * Math.sin((Math.PI * i) / 24), t = s + q; d += `${i ? 'L' : 'M'}${(S0[0] + UX * t - UY * a).toFixed(1)} ${(S0[1] + UY * t + UX * a).toFixed(1)}`; }
  return d;
}

export default function Photo({ p }) {
  p = p || {};
  const W0 = clamp(num(p.W0, 2.3), 1.3, 7), nc = W0 / HP;
  const n0 = round(clamp(num(p.nu, 6), 2.5, nc + 7), 2), i0 = clamp(num(p.I, 1), 0.2, 2);
  const lo = Math.min(n0, Math.max(2.5, Math.floor(nc - 2.5))), hi = Math.max(n0, Math.floor(nc + 6.5));
  const [nu, setNu] = useState(n0);
  const [I, setI] = useState(i0);
  const [U, setU] = useState(1);
  const [run, setRun] = useState(false);
  const [ph, setPh] = useState(200.4); // 已经到达的光子数（相位）
  const svg = useRef(null);
  const onMove = useCallback((id, q) => setU(clamp(Math.round((U0 + ((q.x - GX) * (U1 - U0)) / (GR - GX)) * 10) / 10, -3.2, 3.6)), []);
  const drag = useDrag(svg, onMove);

  const E = HP * nu, Ek = E - W0, ok = Ek > 1e-6, sat = v => (HP * v > W0 + 1e-6 ? 1 : 0);
  const flux = (I * nc) / nu, rate = 7 * flux, is = sat(nu) * flux, isR = sat(n0) * ((i0 * nc) / n0), ucR = HP * n0 - W0;
  const step = useRef(null);
  step.current = dt => setPh(a => a + dt * 0.7 * rate);
  useEffect(() => {
    if (!run) return undefined;
    let id, last;
    const loop = t => { if (last != null) step.current(Math.min(0.05, (t - last) / 1000)); last = t; id = requestAnimationFrame(loop); };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [run]);

  // 电子：以极板间距为 1、能量用 eV；x'' = U
  const el = [];
  if (ok) for (let j = 0; j < 60; j++) {
    const k = Math.floor(ph) - j, age = (ph - k) / rate;
    const e = Ek * (0.35 + 0.65 * rnd(k)), v = Math.sqrt(2 * e), th = (rnd(k + 0.5) - 0.5) * 1.9;
    const vx = v * Math.cos(th), x = vx * age + (U * age * age) / 2, y = v * Math.sin(th) * age;
    const tb = U < 0 ? (-2 * vx) / U : Infinity; // 折回 K 的时刻
    const dc = vx * vx + 2 * U, ta = dc >= 0 ? (U === 0 ? 1 / vx : (-vx + Math.sqrt(dc)) / U) : Infinity; // 到 A 的时刻
    if (age > Math.min(tb, ta) || x < 0 || x > 1 || Math.abs(y) * 104 > 40) continue;
    el.push([PK + 6 + x * (PA - PK - 12), PY + y * 104, k]);
  }
  const lam = 48 / nu, gap = 26 / Math.max(0.15, flux), fr = ph - Math.floor(ph), pk = [];
  for (let j = 0; j < 40; j++) { const s = (j + fr) * gap; if (s > D - 18) break; pk.push(s); }
  const changed = Math.abs(nu - n0) > 1e-6 || Math.abs(I - i0) > 1e-6;
  const now = cur(U, Ek, is), uc = ok ? Ek : 0;

  return (
    <Frame>
      <Svg w={W} h={H} svgRef={svg}>
        <rect x={5} y={36} width={142} height={96} rx={18} fill="none" stroke={K.line} strokeWidth={2} />
        <line x1={PK} x2={PK} y1={54} y2={114} stroke={K.ink} strokeWidth={6} />
        <line x1={PA} x2={PA} y1={54} y2={114} stroke={K.ink} strokeWidth={4} />
        <text x={114} y={16} fontSize="13" fill={K.blue}>入射光</text>
        {pk.map((s, i) => <path key={i} d={packet(s, lam)} fill="none" stroke={K.blue} strokeWidth={1.8} />)}
        {el.map(([x, y, k]) => <circle key={k} cx={x} cy={y} r={3} fill={K.warm} />)}
        <text x={10} y={152} fontSize="14" fill={K.ink}>K{U > 0 ? '（−）' : U < 0 ? '（+）' : ''}</text>
        <text x={146} y={152} fontSize="14" fill={K.ink} textAnchor="end">A{U > 0 ? '（+）' : U < 0 ? '（−）' : ''}</text>
        {!ok && <text x={84} y={118} fontSize="13" fill={K.mute} textAnchor="middle">没有光电子</text>}

        <line x1={GX} x2={GR + 3} y1={GB} y2={GB} stroke={K.mute} strokeWidth={1.5} />
        <line x1={X(0)} x2={X(0)} y1={GT - 10} y2={GB} stroke={K.mute} strokeWidth={1.5} />
        <text x={X(0) - 7} y={GT - 2} fontSize="14" fontStyle="italic" fill={K.ink} textAnchor="end">I</text>
        <text x={GR + 3} y={GB + 32} fontSize="13" fill={K.ink} textAnchor="end"><tspan fontStyle="italic">U</tspan> / V</text>
        {[-3, -2, -1, 1, 2, 3].map(v => <line key={v} x1={X(v)} x2={X(v)} y1={GB - 3} y2={GB + 3} stroke={K.mute} />)}
        {[-2, 0, 2].map(v => <text key={v} x={X(v)} y={GB + 17} fontSize="13" fill={K.mute} textAnchor="middle">{fmt(v)}</text>)}
        {changed && isR > 0 && <path d={path(ucR, isR)} fill="none" stroke={K.mute} strokeWidth={1.5} strokeDasharray="5 4" />}
        <path d={path(uc, is)} fill="none" stroke={K.acc} strokeWidth={2.6} />
        {ok && <g><circle cx={X(-uc)} cy={GB} r={4} fill={K.warm} /><line x1={X(-uc)} x2={X(-uc)} y1={GB + 5} y2={GB + 20} stroke={K.warm} strokeDasharray="2 2" opacity={Math.abs(uc - 2) < 0.4 || uc < 0.25 ? 0 : 1} /><text x={X(-uc)} y={GB + 33} fontSize="13" fontWeight="600" fill={K.warm} textAnchor="middle">−U<tspan fontSize="10" dy="2">c</tspan></text></g>}
        <Handle x={X(U)} y={Y(now)} r={5} color={K.blue} onPointerDown={drag('U')} />
      </Svg>
      <Readout>{ok ? `Eₖ = ${fmt(E)} − ${fmt(W0)} = ${fmt(Ek)} eV` : `hν = ${fmt(E)} eV，不够逸出功 ${fmt(W0)} eV`}</Readout>
      <Note>{ok ? `最大初动能 Eₖ = hν − W₀，遏止电压 U` : `频率要超过 ${fmt(nc)}×10¹⁴ Hz，光再强也没用`}{ok && <><sub>c</sub>{` = ${fmt(Ek)} V`}</>}</Note>
      <Note>{ok ? (U <= -uc + 1e-9 ? `U = ${fmt(U)} V：电子全被挡回，没有电流` : `U = ${fmt(U)} V。光越强，饱和电流越大，U`) : `现在 ν = ${fmt(nu)}×10¹⁴ Hz`}{ok && U > -uc + 1e-9 && <><sub>c</sub> 不变</>}</Note>
      <Slider label="频率 ν" value={nu} min={lo} max={hi} step={0.1} onChange={v => setNu(round(v, 2))} show={v => `${fmt(v)}×10¹⁴ Hz`} />
      <Slider label="光强" value={I} min={0.2} max={2} step={0.1} onChange={v => setI(round(v, 2))} show={v => `${fmt(v)} 倍`} />
      <Row><Btn on={run} onClick={() => setRun(r => !r)}>{run ? '暂停' : '播放'}</Btn>{changed && <Btn onClick={() => { setNu(n0); setI(i0); }}>还原</Btn>}</Row>
    </Frame>
  );
}
