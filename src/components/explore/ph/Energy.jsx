'use client';
// energy：能量条形图。mode "track" 小滑块从左侧光滑曲面滑下，经过水平段（可粗糙）冲上右侧；"fall" 自由下落；"pendulum" 单摆。
// 参数：mode("track") h(4 m，释放高度) m(1 kg) mu(0，只作用在 track 的水平段)。g 取 10。
import { useEffect, useMemo, useRef, useState } from 'react';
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
const nice = (span, n) => { const r = span / n, e = 10 ** Math.floor(Math.log10(r)), m = r / e; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * e; };
const g = 10, BASE = 138, HP = 110; // 地面 y、最大高度对应的像素
// 等时间步的表，每行 [横坐标（摆是角度）, 高度, 已生热/(mg)]
function simTrack(h, hM, mu) {
  const k = hM / HP, a = 100 * k, d = 110 * k, end = 2 * a + d; // 米
  const Y = x => (x < a ? hM * (1 - x / a) ** 2 : x > a + d ? hM * ((x - a - d) / a) ** 2 : 0);
  const D = x => (x < a ? (-2 * hM / a) * (1 - x / a) : x > a + d ? ((2 * hM) / a) * ((x - a - d) / a) : 0);
  const tau = Math.sqrt((2 * h) / g), dt = tau / 1500, q = [];
  let x = a * (1 - Math.sqrt(h / hM)), u = 0, s = 0, turns = 0, i = 0;
  for (; i < 45000; i++) {
    if (i % 12 === 0) q.push([x, Y(x), mu * s]);
    const flat = x >= a && x <= a + d, y1 = D(x), c = 1 / Math.sqrt(1 + y1 * y1), u0 = u;
    if (flat && mu > 0) { const n = u - Math.sign(u) * mu * g * dt; if (n * u <= 0) { u = 0; break; } u = n; } else u -= g * y1 * c * dt;
    if (u0 !== 0 && u0 * u < 0) { turns++; if (mu === 0 && turns === 2) break; }
    const nx = clamp(x + u * c * dt, 0, end);
    if (flat) s += Math.abs(nx - x);
    x = nx;
    if (mu > 0 && h - mu * s <= 0) break;
  }
  q.push([x, Y(x), Math.min(mu * s, h)]);
  return { q, dt: dt * 12, a, d, k, Y, D, stop: mu > 0 && i < 45000 };
}
function simPend(h, L) {
  const th0 = Math.acos(1 - h / L), dt = Math.sqrt(L / g) / 800, q = []; let th = -th0, w = 0, n = 0;
  for (let i = 0; i < 20000; i++) {
    if (i % 8 === 0) q.push([th, L * (1 - Math.cos(th)), 0]);
    const w0 = w; w -= (g / L) * Math.sin(th) * dt; th += w * dt;
    if (w0 !== 0 && w0 * w < 0 && ++n === 2) break;
  }
  q.push([-th0, h, 0]);
  return { q, dt: dt * 8 };
}
function at(tab, t) { const f = clamp(t / tab.dt, 0, tab.q.length - 1), i = Math.min(Math.floor(f), tab.q.length - 2), k = f - i; return tab.q[i].map((v, j) => v + (tab.q[i + 1][j] - v) * k); }

export default function Energy({ p }) {
  const q = p || {};
  const mode = ['fall', 'pendulum'].includes(q.mode) ? q.mode : 'track';
  const h0 = clamp(num(q.h, 4), 0.01, 1e4), m = clamp(num(q.m, 1), 0.001, 1e5);
  const hM = h0 * 1.25, st = nice(h0, 20);
  const [h, setH] = useState(h0);
  const [mu, setMu] = useState(clamp(num(q.mu, 0), 0, 1));
  const L = 2 * h0;
  const tab = useMemo(() => {
    if (mode === 'track') return simTrack(h, hM, mu);
    if (mode === 'pendulum') return simPend(h, L);
    const T = Math.sqrt((2 * h) / g); return { q: Array.from({ length: 201 }, (_, i) => [0, h - (g * ((T * i) / 200) ** 2) / 2, 0]), dt: T / 200 };
  }, [mode, h, hM, mu, L]);
  const T = (tab.q.length - 1) * tab.dt;
  const c = useClock(T, T / clamp(T, 2.2, 10)), t = c.t;
  let [x, y, qh] = at(tab, t);
  if (mode === 'fall') y = Math.max(0, h - (g * t * t) / 2);
  y = clamp(y, 0, h);
  const E = m * g * h, Q = m * g * Math.min(qh, h), Ep = Math.min(m * g * y, E - Q), Ek = Math.max(0, E - Ep - Q), v = Math.sqrt((2 * Ek) / m);
  const s = (mode === 'pendulum' ? 100 : HP) / hM, Yp = z => BASE - z * s;
  const J = z => `${fx(z, E >= 100 ? 0 : E >= 1 ? 1 : 3)} J`;
  const vM = Math.sqrt(2 * g * hM);

  let pic, bx, by, dir;
  if (mode === 'track') {
    const X = z => 15 + z / tab.k, w = i => [X((tab.a * i) / 30), Yp(tab.Y((tab.a * i) / 30))], end = 2 * tab.a + tab.d;
    let left = ''; for (let i = 0; i <= 30; i++) { const z = w(i); left += `${i ? 'L' : 'M'}${z[0]} ${z[1].toFixed(2)}`; }
    let right = ''; for (let i = 0; i <= 30; i++) { const xx = tab.a + tab.d + (tab.a * i) / 30; right += `L${X(xx)} ${Yp(tab.Y(xx)).toFixed(2)}`; }
    const sl = tab.D(x), nl = Math.hypot(1, sl); // 球心沿法线离轨道 8
    bx = X(x) - (sl / nl) * 8; by = Yp(y) - 8 / nl;
    const n = at(tab, Math.min(t + tab.dt * 0.5, T)), o = at(tab, Math.max(t - tab.dt * 0.5, 0));
    dir = [(n[0] - o[0]) / tab.k, -(n[1] - o[1]) * s];
    pic = (
      <g>
        <path d={left + right} fill="none" stroke={K.ink} strokeWidth="2" strokeLinejoin="round" />
        {mu > 0 && <g><line x1={X(tab.a)} x2={X(tab.a + tab.d)} y1={BASE} y2={BASE} stroke={K.warm} strokeWidth="3.5" />{Array.from({ length: 13 }, (_, i) => <line key={i} x1={X(tab.a) + 4 + i * 8.4} x2={X(tab.a) + i * 8.4} y1={BASE + 2} y2={BASE + 8} stroke={K.warm} />)}</g>}
        <Tx x={170} y={BASE + 22} c={mu > 0 ? K.warm : K.mute} s={13}>{mu > 0 ? `粗糙段 ${fmt(tab.d)} m，μ = ${fmt(mu)}` : '全程光滑'}</Tx>
        <line x1={X(tab.a * (1 - Math.sqrt(h / hM)))} x2={X(end - tab.a * (1 - Math.sqrt(h / hM)))} y1={Yp(h)} y2={Yp(h)} stroke={K.mute} strokeDasharray="4 4" />
      </g>
    );
  } else if (mode === 'fall') {
    bx = 170; by = Yp(y); dir = [0, 1];
    pic = (
      <g>
        <line x1={90} x2={250} y1={BASE + 1} y2={BASE + 1} stroke={K.ink} strokeWidth="2" />
        <line x1={100} x2={240} y1={Yp(h)} y2={Yp(h)} stroke={K.mute} strokeDasharray="4 4" />
        <line x1={170} x2={170} y1={Yp(h)} y2={by} stroke={K.acc2} strokeDasharray="2 4" />
      </g>
    );
  } else {
    const Lp = L * s, top = BASE - Lp;
    bx = 170 + Lp * Math.sin(x); by = top + Lp * Math.cos(x);
    const n = at(tab, Math.min(t + tab.dt, T)), o = at(tab, Math.max(t - tab.dt, 0)), sg = Math.sign(n[0] - o[0]); dir = [sg * Math.cos(x), -sg * Math.sin(x)];
    const th0 = Math.acos(1 - h / L);
    pic = (
      <g>
        <line x1={140} x2={200} y1={top} y2={top} stroke={K.ink} strokeWidth="3" />
        <path d={`M${170 - Lp * Math.sin(th0)} ${top + Lp * Math.cos(th0)}A${Lp} ${Lp} 0 0 0 ${170 + Lp * Math.sin(th0)} ${top + Lp * Math.cos(th0)}`} fill="none" stroke={K.mute} strokeDasharray="4 4" />
        <line x1={40} x2={300} y1={BASE} y2={BASE} stroke={K.line} strokeWidth="1.5" />
        <line x1={170 - Lp * Math.sin(th0)} x2={170 + Lp * Math.sin(th0)} y1={Yp(h)} y2={Yp(h)} stroke={K.mute} strokeDasharray="4 4" />
        <line x1={170} y1={top} x2={bx} y2={by} stroke={K.ink} strokeWidth="1.6" />
      </g>
    );
  }
  const dl = Math.hypot(dir[0], dir[1]), va = (v / vM) * 50;
  const top = mode === 'pendulum' ? BASE - L * s : 0, dy = mode === 'pendulum' ? Math.max(0, 12 - top) : 0; // 摆的悬点要露出来
  const hx = mode === 'fall' ? 246 : mode === 'track' ? 170 : 306;
  const heat = mode === 'track' && mu > 0;
  const rows = [['动能', [[Ek, K.acc]], Ek], ['重力势能', [[Ep, K.blue]], Ep], ['机械能', [[Ek, K.acc], [Ep, K.blue]], Ek + Ep], ...(heat ? [['摩擦生热', [[Q, K.warm]], Q]] : [])];
  const y0 = BASE + dy + (mode === 'track' ? 36 : 20), bar = z => Math.round((z / E) * 18600) / 100;
  const H = y0 + rows.length * 25 + 2;
  return (
    <Frame>
      <Svg w={W} h={H}>
        <g transform={`translate(0 ${dy})`}>
          {pic}
          <Tx x={hx} y={mode === 'track' ? Yp(h) - 6 : Yp(h) + 5} a={mode === 'track' ? 'middle' : 'start'} c={K.mute} s={13}>{mode === 'pendulum' ? '' : `h = ${fmt(h)} m`}</Tx>
          {mode === 'pendulum' && <Tx x={6} y={BASE - 6} a="start" c={K.mute} s={13}>h = {fmt(h)} m</Tx>}
          {dl > 1e-9 && va > 3 && <Arrow x1={bx} y1={by} x2={bx + (dir[0] / dl) * va} y2={by + (dir[1] / dl) * va} color={K.warm} />}
          <circle cx={bx} cy={by - (mode === 'fall' ? 7 : 0)} r={7} fill={K.acc} stroke="#fff" strokeWidth="1.5" />
        </g>
        {rows.map(([n, parts, val], i) => {
          let xx = 74; const yy = y0 + i * 25;
          return (
            <g key={n}>
              <text x={66} y={yy + 14} fontSize="14" fill={K.ink} textAnchor="end">{n}</text>
              <rect x={74} y={yy + 1} width={186} height={17} fill={K.grid} />
              {parts.map(([z, col], j) => { const r = <rect key={j} x={xx} y={yy + 1} width={Math.max(0, bar(z))} height={17} fill={col} />; xx += bar(z); return r; })}
              <text x={268} y={yy + 14} fontSize="14" fill={K.ink} fontWeight="600">{J(val)}</text>
            </g>
          );
        })}
      </Svg>
      <Readout>离地 {fx(y, h0 < 1 ? 2 : 1)} m，v = {fx(v)} m/s</Readout>
      <Note>{heat ? `机械能 + 热 = ${J(E)}${tab.stop ? `；共滑 h/μ = ${fmt(h / mu)} m 停下` : ''}` : `动能 + 重力势能 = mgh = ${J(E)}，一直不变`}</Note>
      <Play c={c} k={T < 3 ? 2 : 1} />
      <Slider label="h" value={h} min={h0 / 4} max={hM} step={st} onChange={z => { c.seek(0); setH(z); }} show={z => `${fmt(z)} m`} />
      {mode === 'track' && <Slider label="μ" value={mu} min={0} max={1} step={0.05} onChange={z => { c.seek(0); setMu(z); }} />}
    </Frame>
  );
}
