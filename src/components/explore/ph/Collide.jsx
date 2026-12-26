'use client';
// collide：光滑水平面上两滑块正碰。上面动画，下面碰撞前后的动量（首尾相接的箭头）和动能（条形）对比。向右为正。
// 参数：m1(1) m2(2) v1(4) v2(0) e(1：1 弹性，0 完全非弹性)
import { useEffect, useRef, useState } from 'react';
import { K, num, clamp, fmt, Frame, Svg, Readout, Note, Slider, Btn } from '../common';

const W = 340;
// 固定小数位（动画时数字不跳宽），负号用 −
const fx = (v, k = 1) => { const r = Math.abs(v) < 0.5 / 10 ** k ? 0 : v; return (r < 0 ? '−' : '') + Math.abs(r).toFixed(k); };
function Arrow({ x1, y1, x2, y2, color = K.ink, w = 2.6, dash }) {
  const dx = x2 - x1, dy = y2 - y1; let L = Math.hypot(dx, dy);
  if (L < 2) return null;
  if (L < 9) { x2 = x1 + (dx / L) * 9; y2 = y1 + (dy / L) * 9; L = 9; } // 太短看不出方向：至少画一个箭头
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L, hb = Math.min(10, L * 0.55), hw = hb * 0.45, bx = x2 - ux * hb, by = y2 - uy * hb;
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
export default function Collide({ p }) {
  const q = p || {};
  const m10 = clamp(num(q.m1, 1), 0.001, 1e5), m2 = clamp(num(q.m2, 2), 0.001, 1e5), v2 = clamp(num(q.v2, 0), -1e3, 1e3), v10 = clamp(num(q.v1, 4), -1e3, 1e3);
  const [m1, setM1] = useState(m10);
  const [v1, setV1] = useState(v10), vTop = Math.max(1, Math.ceil(Math.abs(v10)));
  const [e, setE] = useState(clamp(num(q.e, 1), 0, 1));
  const M = m1 + m2, hit = v1 > v2 + 1e-9;
  const vc = (m1 * v1 + m2 * v2) / M, d = v1 - v2;
  const u1 = hit ? vc - (e * m2 * d) / M : v1, u2 = hit ? vc + (e * m1 * d) / M : v2;
  // 时间按“碰前 1 份、碰后 1 份”走；x 是接触面的位置，碰撞在 x = 0、t = 1
  const c = useClock(2, 2 / 4), t = c.t, after = t >= 1 - 1e-9;
  const pos = (v, u, z) => (z < 1 ? v * (z - 1) : u * (z - 1));
  const w1 = clamp(26 * Math.cbrt(m1 / Math.sqrt(m10 * m2)), 16, 44), w2 = clamp(26 * Math.cbrt(m2 / Math.sqrt(m10 * m2)), 16, 44);
  const xs = z => (hit ? [pos(v1, u1, z), pos(v2, u2, z)] : [v1 * z, v2 * z + 0.4 * Math.max(Math.abs(v1), Math.abs(v2), 1)]);
  const a0 = xs(0), a1 = xs(2), lo = Math.min(0, a0[0], a1[0]), hi = Math.max(0, a0[1], a1[1]);
  const s = (268 - w1 - w2) / Math.max(hi - lo, 1e-6), O = 36 + w1 - lo * s, [x1, x2] = xs(t), X1 = O + x1 * s, X2 = O + x2 * s;
  const n1 = after && hit ? u1 : v1, n2 = after && hit ? u2 : v2;
  const vm = Math.max(Math.abs(v1), Math.abs(v2), Math.abs(u1), Math.abs(u2), 1e-9), gy = 78, sv = 40 / vm, wm = Math.max(w1, w2);
  const block = (x, w, col, soft, v, nm, up) => (
    <g>
      <rect x={x} y={gy - w} width={w} height={w} fill={soft} stroke={col} strokeWidth="1.8" />
      <Tx x={x + w / 2} y={gy + 17} c={col} b s={13}>{nm}</Tx>
      {Math.abs(v) * sv > 1.5 && <Arrow x1={x + w / 2} y1={gy - wm - up} x2={x + w / 2 + v * sv} y2={gy - wm - up} color={col} />}
    </g>
  );
  // 动量
  const P = m1 * v1 + m2 * v2, ends = [0, m1 * v1, P, m1 * u1, m1 * u1 + m2 * u2], pl = Math.min(...ends), ph = Math.max(...ends);
  const sp = 262 / Math.max(ph - pl, 1e-9), PX = z => 58 + (z - pl) * sp;
  const prow = (y, a, b, nm, on) => (
    <g>
      <text x={6} y={y + 5} fontSize="14" fill={on ? K.ink : K.mute} fontWeight={on ? 600 : 400}>{nm}</text>
      <Arrow x1={PX(0)} y1={y - 5} x2={PX(a)} y2={y - 5} color={K.acc} w={3.2} />
      <Arrow x1={PX(a)} y1={y + 5} x2={PX(a + b)} y2={y + 5} color={K.blue} w={3.2} />
    </g>
  );
  // 动能
  const E1 = [0.5 * m1 * v1 * v1, 0.5 * m2 * v2 * v2], E2 = [0.5 * m1 * u1 * u1, 0.5 * m2 * u2 * u2], E = E1[0] + E1[1], Ea = E2[0] + E2[1], loss = Math.max(0, E - Ea);
  const se = E > 0 ? 196 / E : 0;
  const wd = z => Math.round(z * se * 100) / 100;
  const erow = (y, z, nm, on, rest) => (
    <g>
      <text x={6} y={y + 13} fontSize="14" fill={on ? K.ink : K.mute} fontWeight={on ? 600 : 400}>{nm}</text>
      <rect x={58} y={y} width={wd(z[0])} height={16} fill={K.acc} /><rect x={58 + z[0] * se} y={y} width={wd(z[1])} height={16} fill={K.blue} />
      {rest * se > 1 && <rect x={58 + (z[0] + z[1]) * se} y={y} width={wd(rest)} height={16} fill={K.warmSoft} stroke={K.warm} strokeDasharray="3 3" />}
      <text x={262} y={y + 13} fontSize="14" fill={K.ink} fontWeight="600">{fmt(z[0] + z[1])} J</text>
    </g>
  );
  let note;
  if (!hit) note = v1 === v2 ? '两滑块速度相同，不会相碰' : '后面的滑块追不上前面的，不会相碰';
  else if (loss < 1e-9 * Math.max(E, 1)) note = Math.abs(m1 - m2) < 1e-9 * m1 ? '弹性碰撞、质量相等：两滑块交换速度' : '弹性碰撞：动量、动能都守恒';
  else if (e === 0) note = `粘在一起，共同速度 ${fmt(vc)} m/s，动能损失最多：${fmt(loss)} J`;
  else note = `非弹性碰撞：动量守恒，动能损失 ${fmt(loss)} J`;
  return (
    <Frame>
      <Svg w={W} h={252}>
        <line x1={4} x2={336} y1={gy} y2={gy} stroke={K.ink} strokeWidth="1.6" />
        {block(X1 - w1, w1, K.acc, K.soft, n1, 'm₁', 10)}
        {block(X2, w2, K.blue, K.blueSoft, n2, 'm₂', 23)}
        <text x={6} y={118} fontSize="13" fill={K.mute}>动量（总动量 {fmt(P)} kg·m/s）</text>
        <line x1={PX(0)} x2={PX(0)} y1={126} y2={174} stroke={K.line} strokeWidth="1.5" />
        {Math.abs(P) * sp > 1 && <line x1={PX(P)} x2={PX(P)} y1={126} y2={174} stroke={K.warm} strokeWidth="1.5" strokeDasharray="4 3" />}
        {prow(138, m1 * v1, m2 * v2, '碰前', !after)}{prow(162, m1 * u1, m2 * u2, '碰后', after)}
        <text x={6} y={194} fontSize="13" fill={K.mute}>动能</text>
        {erow(201, E1, '碰前', !after, 0)}{erow(225, E2, '碰后', after, loss)}
      </Svg>
      <Readout>{hit ? '碰后 ' : ''}v₁ = {fmt(u1)}，v₂ = {fmt(u2)} m/s</Readout>
      <Note>{note}</Note>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <Btn on={c.on} onClick={c.toggle}>{c.on ? '暂停' : t >= 1.9998 ? '重来' : '播放'}</Btn>
        <div style={{ flex: 1, minWidth: 0 }}><Slider label="过程" value={t} min={0} max={2} step={0.01} onChange={c.seek} show={() => (!hit ? '' : Math.abs(t - 1) < 0.006 ? '相碰' : after ? '碰后' : '碰前')} /></div>
      </div>
      <Slider label="e" value={e} min={0} max={1} step={0.05} onChange={setE} show={z => (z === 1 ? '弹性' : z === 0 ? '粘住' : fmt(z))} />
      <Slider label="m₁" value={m1} min={m10 / 4} max={Math.max(m10, m2) * 4} step={m10 / 4} onChange={setM1} show={z => `${fmt(z, 3)} kg`} />
      <Slider label="v₁" value={v1} min={-vTop} max={2 * vTop} step={0.5} onChange={setV1} show={z => `${fmt(z)} m/s`} />
    </Frame>
  );
}
