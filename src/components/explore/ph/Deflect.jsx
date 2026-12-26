'use client';
// deflect：电子先经电压 U₁ 加速，再垂直进入偏转电压为 U₂ 的平行板，最后匀速飞到荧光屏。
// 参数：U1(500 V) U2(50 V，正：上板接正极) L(10 cm，板长) d(4 cm，板间距)
import { useEffect, useId, useState } from 'react';
import { K, num, clamp, fmt, Frame, Svg, Readout, Note, Btn, Slider } from '../common';

const W = 340, H = 186, CY = 88, X0 = 22, XA = 72, XP = 92; // 加速段 X0→XA，偏转板从 XP 开始
const XS = 322; // 荧光屏

export default function Deflect({ p }) {
  const q = p && typeof p === 'object' ? p : {};
  const L = clamp(num(q.L, 10) || 10, 2, 40), d = clamp(num(q.d, 4) || 4, 1, 20);
  const u1 = clamp(Math.abs(num(q.U1, 500)) || 500, 10, 1e5), u2 = clamp(num(q.U2, 50), -1e5, 1e5);
  const [U1, setU1] = useState(u1);
  const [U2, setU2] = useState(u2);
  const [t, setT] = useState(0); // 进度 0～1
  const [run, setRun] = useState(false);
  const clip = 'df' + useId().replace(/[^a-zA-Z0-9_-]/g, '');
  useEffect(() => {
    if (!run) return undefined;
    let id = 0, last = null;
    const step = now => { const dt = last == null ? 0 : Math.min(0.1, (now - last) / 1000); last = now; setT(o => Math.min(1, o + dt / 3.2)); id = requestAnimationFrame(step); };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [run]);
  useEffect(() => { if (run && t >= 1) setRun(false); }, [run, t]);

  const s = Math.min(150 / L, 110 / d); // 像素/厘米，横竖同一比例
  const Lp = L * s, dp = d * s, XE = XP + Lp; // 板右端
  const k = U2 / (4 * d * U1); // y = k x²（厘米）
  const yL = k * L * L, hit = Math.abs(yL) > d / 2 + 1e-9, edge = !hit && Math.abs(Math.abs(yL) - d / 2) < 1e-6;
  const xh = hit ? Math.sqrt(d / 2 / Math.abs(k)) : L; // 离开电场（或打到板上）时的水平位移
  const ye = k * xh * xh, tan = 2 * k * L;
  // 时间按真实比例：加速段平均速度是 v₀/2，之后水平速度恒为 v₀（以像素计）
  const tA = (2 * (XA - X0)) / 1, tG = XP - XA, tF = xh * s, tS = hit ? 0 : XS - XE, tot = tA + tG + tF + tS;
  const at = f => { // 进度 → 像素位置
    const T = f * tot;
    if (T <= tA) return [X0 + (XA - X0) * (T / tA) ** 2, CY];
    const x = XA + (T - tA);
    if (x <= XP) return [x, CY];
    const cm = (x - XP) / s;
    if (cm <= xh || hit) return [XP + Math.min(cm, xh) * s, CY - k * Math.min(cm, xh) ** 2 * s];
    return [x, CY - yL * s - tan * (x - XE)];
  };
  const seg = f => { const n = 90; let r = ''; for (let i = 0; i <= n; i++) { const [x, y] = at((f * i) / n); r += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`; } return r; };
  const now = at(t), top = CY - dp / 2, bot = CY + dp / 2, up = U2 > 0;
  const Yp = CY - yL * s - tan * (XS - XE), off = !hit && (Yp < 4 || Yp > H - 14);
  const m1 = Math.max(1000, Math.ceil(u1 / 500) * 1000), m2 = Math.max(200, Math.ceil(Math.abs(u2) / 100) * 200);
  const inPlates = now[0] > XP + 1 && now[0] < XP + xh * s - 1 && U2 !== 0;
  const toggle = () => { if (!run && t >= 1) setT(0); setRun(r => !r); };
  return (
    <Frame>
      <Svg w={W} h={H}>
        <defs><clipPath id={clip}><rect x={0} y={0} width={W} height={H} /></clipPath></defs>
        {/* 加速板 */}
        {[[X0 - 6, '−'], [XA, '+']].map(([x, c]) => <g key={c}><path d={`M ${x} ${CY - 26} V ${CY - 6} M ${x} ${CY + 6} V ${CY + 26}`} stroke={K.ink} strokeWidth={3.4} /><text x={c === '+' ? x - 10 : x + 11} y={CY - 13} fontSize="15" fontWeight="600" fill={c === '+' ? K.bad : K.blue} textAnchor="middle">{c}</text></g>)}
        <text x={(X0 + XA) / 2 - 3} y={CY + 44} fontSize="14" fill={K.ink} textAnchor="middle">加速 U₁</text>
        {/* 偏转板 */}
        <rect x={XP} y={top - 5} width={Lp} height={5} fill={K.ink} /><rect x={XP} y={bot} width={Lp} height={5} fill={K.ink} />
        {U2 !== 0 && [0.2, 0.4, 0.6, 0.8].map(f => { const x = XP + Lp * f, a = up ? 1 : -1, y = CY + a * (dp / 2 - 4); return <g key={f} opacity={0.55}><line x1={x} x2={x} y1={top + 2} y2={bot - 2} stroke={K.acc2} strokeWidth={1.2} /><polygon points={`${x},${y} ${x - 4},${y - a * 8} ${x + 4},${y - a * 8}`} fill={K.acc2} /></g>; })}
        {U2 !== 0 && <text x={XP - 8} y={top + 4} fontSize="15" fontWeight="600" fill={up ? K.bad : K.blue} textAnchor="middle">{up ? '+' : '−'}</text>}
        {U2 !== 0 && <text x={XP - 8} y={bot + 8} fontSize="15" fontWeight="600" fill={up ? K.blue : K.bad} textAnchor="middle">{up ? '−' : '+'}</text>}
        <text x={XP + Lp / 2} y={bot + 22} fontSize="14" fill={K.ink} textAnchor="middle">偏转 U₂</text>
        {/* 荧光屏和轴线 */}
        <line x1={XS + 2} x2={XS + 2} y1={6} y2={H - 22} stroke={K.ink} strokeWidth={4} />
        <text x={336} y={H - 6} fontSize="13" fill={K.mute} textAnchor="end">荧光屏</text>
        {!hit && Math.abs(yL * s) > 4 && <text x={14} y={H - 6} fontSize="13" fill={K.blue}>出射线反向延长，过板的中点</text>}
        <line x1={XA} x2={XS} y1={CY} y2={CY} stroke={K.mute} strokeWidth={1.1} strokeDasharray="6 4" />
        <g clipPath={`url(#${clip})`}>
          {!hit && Math.abs(yL * s) > 4 && <line x1={XP + Lp / 2} y1={CY} x2={XE} y2={CY - yL * s} stroke={K.blue} strokeWidth={1.5} strokeDasharray="4 3" />}
          {!hit && Math.abs(yL * s) > 4 && <circle cx={XP + Lp / 2} cy={CY} r={3.2} fill={K.blue} />}
          <path d={seg(1)} fill="none" stroke={K.warm} strokeWidth={1.8} opacity={0.45} />
          {t > 0 && <path d={seg(t)} fill="none" stroke={K.warm} strokeWidth={3} strokeLinejoin="round" />}
          {inPlates && <g><line x1={now[0]} x2={now[0]} y1={now[1]} y2={now[1] - (up ? 1 : -1) * 20} stroke={K.acc} strokeWidth={2.4} /><polygon points={`${now[0]},${now[1] - (up ? 1 : -1) * 28} ${now[0] - 4.5},${now[1] - (up ? 1 : -1) * 18} ${now[0] + 4.5},${now[1] - (up ? 1 : -1) * 18}`} fill={K.acc} /></g>}
          <circle cx={now[0]} cy={now[1]} r={6.5} fill={K.blue} stroke="#fff" strokeWidth={1.2} /><line x1={now[0] - 3} x2={now[0] + 3} y1={now[1]} y2={now[1]} stroke="#fff" strokeWidth={1.8} />
        </g>
        {!hit && !off && Math.abs(Yp - CY) > 5 && <circle cx={XS} cy={Yp} r={4} fill={K.warm} />}
      </Svg>
      <Readout>{hit ? `打在${up ? '上' : '下'}板，离左端 ${fmt(xh)} cm` : edge ? `恰好擦着${up ? '上' : '下'}板边缘飞出` : `偏转 y = ${fmt(Math.abs(ye))} cm，tanθ = ${fmt(Math.abs(tan), 3)}`}</Readout>
      <Note>{hit ? `要飞出去，U₂ 的大小不能超过 2d²U₁/L² = ${fmt((2 * d * d * U1) / (L * L), 0)} V` : off ? '出射角太大，飞到荧光屏外面了' : 'y = U₂L²/(4dU₁)，与粒子的 q、m 无关'}</Note>
      <Slider label="U₁" value={U1} min={Math.min(100, u1)} max={m1} step={u1 < 100 ? 1 : 10} onChange={setU1} show={v => `${fmt(v)} V`} />
      <Slider label="U₂" value={U2} min={-m2} max={m2} step={m2 > 400 ? 10 : 5} onChange={setU2} show={v => `${fmt(v)} V`} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Btn on={run} onClick={toggle}>{run ? '暂停' : t >= 1 ? '重来' : '播放'}</Btn>
        <div style={{ flex: 1, minWidth: 0 }}><Slider label="进度" value={t} min={0} max={1} step={0.01} onChange={v => { setRun(false); setT(v); }} show={v => `${Math.round(v * 100)}%`} /></div>
      </div>
    </Frame>
  );
}
