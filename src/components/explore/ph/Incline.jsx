'use client';
// incline：斜面上的物块。重力分解、支持力、摩擦力（静/滑动自动判断），拖倾角看静止还是滑动，松手看运动。
// 参数：deg(20) m(1) mu(0.5) F(0，沿斜面向上的拉力) show(["forces"])。g 取 10，最大静摩擦力按滑动摩擦力算。
import { useEffect, useRef, useState } from 'react';
import { K, num, clamp, fmt, Frame, Svg, Readout, Note, Slider, Btn } from '../common';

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
const g = 10, BY = 206, H = 284, LEN = 4; // 斜面长按 4 m
// 37°、53° 按题目里的习惯取 0.6、0.8
const trig = d => (d === 37 ? [0.6, 0.8] : d === 53 ? [0.8, 0.6] : [Math.sin((d * Math.PI) / 180), Math.cos((d * Math.PI) / 180)]);
const Sub = ({ s }) => <tspan dy="4" fontSize="12">{s}</tspan>;

export default function Incline({ p }) {
  const q = p || {};
  const m = clamp(num(q.m, 1), 0.01, 1e4);
  const F0 = clamp(num(q.F, 0), 0, 5 * m * g);
  const [deg, setDeg] = useState(clamp(num(q.deg, 20), 0, 60));
  const [mu, setMu] = useState(clamp(num(q.mu, 0.5), 0, 1));
  const [F, setF] = useState(F0);

  const [sin, cos] = trig(deg), tan = sin / cos;
  const G = m * g, N = G * cos, Gs = G * sin, fm = mu * N, D = Gs - F; // D>0：有沿斜面向下的趋势
  const eps = 1e-9 * G;
  const move = Math.abs(D) > fm + eps ? Math.sign(D) : 0; // 1 下滑，−1 上滑，0 静止
  const f = move ? fm : Math.abs(D);
  const fdir = f < 1e-6 * G ? 0 : D > 0 ? 1 : -1; // 摩擦力：1 沿斜面向上，−1 向下
  const acc = move ? (Math.abs(D) - fm) / m : 0;
  const near = !move && mu > 0 && fm - Math.abs(D) < 0.02 * G * (deg > 0 || F > 0 ? 1 : 0);

  // 几何：斜面顶点在左下，向右上升
  const Lp = Math.min(262, 172 / Math.max(sin, 1e-6));
  const BX = (W - Lp * cos) / 2; // 居中
  const pos0 = 0.6, room = move > 0 ? pos0 - 0.3 : 0.9 - pos0; // 停在离坡底还有一段的地方，字不压倾角
  const T = acc > 0 ? Math.sqrt((2 * room * LEN) / acc) : 1;
  const c = useClock(T, T / clamp(T, 0.9, 4));
  const s = acc > 0 ? (acc * c.t * c.t) / 2 / LEN : 0;
  const at = pos0 - move * Math.min(s, room);
  const ux = cos, uy = -sin, nx = -sin, ny = -cos; // 沿斜面向上、垂直斜面向外（屏幕坐标）
  const px = BX + Lp * at * ux, py = BY + Lp * at * uy; // 物块底面中点
  const cx = px + nx * 12, cy = py + ny * 12;
  const S = 70 / Math.max(G, F); // N → 像素
  const end = (x, y, vx, vy, k) => [x + vx * k, y + vy * k];
  const eG = [cx, cy + G * S], eN = end(cx, cy, nx, ny, N * S), eGs = end(cx, cy, -ux, -uy, Gs * S), tGs = end(cx, cy, -ux, -uy, Math.max(Gs * S, 21)), eGn = end(cx, cy, -nx, -ny, N * S);
  const fx0 = px + nx * 1.5 + ux * 17 * fdir, fy0 = py + ny * 1.5 + uy * 17 * fdir, ef = end(fx0, fy0, ux * fdir, uy * fdir, f * S);
  const F1 = end(cx, cy, ux, uy, 17), eF = end(F1[0], F1[1], ux, uy, F * S);
  const R = 34, edge = BX + Lp * cos, tn = eGn[0] + 6 < edge && eGn[0] + 62 > edge && eGn[1] < BY ? edge + 6 : eGn[0] + 6; // 名字不压斜面的竖边
  const small = deg < 8;

  let main;
  if (move > 0) main = `加速下滑，a = ${fmt(acc)} m/s²`;
  else if (move < 0) main = `${deg ? '加速上滑' : '向右加速'}，a = ${fmt(acc)} m/s²`;
  else if (f < 1e-6 * G) main = '静止，摩擦力为 0';
  else main = `${near ? '刚好还能静止' : '静止'}，摩擦力 ${fmt(f)} N`;
  const why = deg === 0 && F === 0 ? '水平面上没有滑动趋势，也就没有摩擦力' : F > 0
    ? `mg sinθ = ${fmt(Gs)} N，F = ${fmt(F)} N，最大静摩擦 ${fmt(fm)} N`
    : `tanθ = ${fmt(tan)} ${tan > mu + 1e-9 ? '>' : Math.abs(tan - mu) < 1e-9 ? '=' : '<'} μ = ${fmt(mu)}：${move ? '下滑分力超过最大静摩擦力' : '静摩擦力能抵住下滑分力'}`;

  return (
    <Frame>
      <Svg w={W} h={H}>
        <polygon points={`${BX},${BY} ${BX + Lp * cos},${BY - Lp * sin} ${BX + Lp * cos},${BY}`} fill={K.soft} stroke={K.ink} strokeWidth="1.8" strokeLinejoin="round" />
        {deg >= 4 && <path d={`M${BX + R} ${BY}A${R} ${R} 0 0 0 ${BX + R * cos} ${BY - R * sin}`} fill="none" stroke={K.mute} strokeWidth="1.5" />}
        <Tx x={BX + 4} y={BY + 18} a="start" s={14}>θ = {fmt(deg)}°</Tx>
        <g transform={`translate(${px} ${py}) rotate(${-deg})`}><rect x={-17} y={-24} width={34} height={24} rx={2} fill="#fff" stroke={K.ink} strokeWidth="1.8" /></g>
        {/* 重力的两个分力 */}
        {!small && (
          <g>
            <g stroke={K.mute} strokeWidth="1.2" strokeDasharray="3 3"><line x1={eG[0]} y1={eG[1]} x2={eGs[0]} y2={eGs[1]} /><line x1={eG[0]} y1={eG[1]} x2={eGn[0]} y2={eGn[1]} /></g>
            <Arrow x1={cx} y1={cy} x2={eGs[0]} y2={eGs[1]} color={K.acc2} w={2} dash="5 3" />
            <Arrow x1={cx} y1={cy} x2={eGn[0]} y2={eGn[1]} color={K.acc2} w={2} dash="5 3" />
            <Tx x={tGs[0] - 6} y={tGs[1] + (tGs[1] > BY - 26 && tGs[1] < BY + 4 ? -10 : 5)} a="end" c={K.acc2} s={13}>mg sinθ</Tx>
            <Tx x={tn} y={eGn[1] + 8 > BY - 5 && eGn[1] + 8 < BY + 16 ? BY - 6 : eGn[1] + 8} a="start" c={K.acc2} s={13}>mg cosθ</Tx>
          </g>
        )}
        <Arrow x1={cx} y1={cy} x2={eG[0]} y2={eG[1]} color={K.ink} />
        <Tx x={eG[0]} y={eG[1] + 15} b>G</Tx>
        <Arrow x1={cx} y1={cy} x2={eN[0]} y2={eN[1]} color={K.blue} />
        <Tx x={eN[0] + nx * 11 - (deg < 5 ? 0 : 2)} y={eN[1] + ny * 11 + 6} c={K.blue} b>F<Sub s="N" /></Tx>
        {fdir !== 0 && f * S > 2 && <>
          <Arrow x1={fx0} y1={fy0} x2={ef[0]} y2={ef[1]} color={K.warm} />
          <Tx x={ef[0] + ux * fdir * 6 + sin * 13} y={ef[1] + uy * fdir * 6 + cos * 15 + 4} c={K.warm} b>f</Tx>
        </>}
        {F > 0 && <>
          <Arrow x1={F1[0]} y1={F1[1]} x2={eF[0]} y2={eF[1]} color={K.bad} />
          <Tx x={eF[0] + ux * 6 + nx * 12} y={eF[1] + uy * 6 + ny * 12 + 5} c={K.bad} b>F</Tx>
        </>}
      </Svg>
      <Readout>{main}</Readout>
      <Note>{why}</Note>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <Btn on={c.on} onClick={c.toggle}>{c.on ? '暂停' : c.t >= T * 0.9999 ? '重来' : '松手'}</Btn>
        <div style={{ flex: 1, minWidth: 0 }}><Slider label="θ" value={deg} min={0} max={60} onChange={v => { c.seek(0); setDeg(v); }} show={v => `${fmt(v)}°`} /></div>
      </div>
      <Slider label="μ" value={mu} min={0} max={1} step={0.05} onChange={v => { c.seek(0); setMu(v); }} />
      {F0 > 0 && <Slider label="F" value={F} min={0} max={Math.max(F0 * 2, 1.5 * G)} step={G / 20} onChange={v => { c.seek(0); setF(v); }} show={v => `${fmt(v)} N`} />}
    </Frame>
  );
}
