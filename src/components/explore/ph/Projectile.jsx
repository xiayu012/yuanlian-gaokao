'use client';
// projectile：抛体轨迹、频闪点、速度分解；slope 不为 0 时从斜面顶端抛出，看落在斜面上的情形。
// 参数：v0(10) deg(0，仰角为正) h(20) g(10) show(["strobe","v"]) slope(0，斜面倾角)
import { useEffect, useRef, useState } from 'react';
import { K, num, clamp, fmt, Frame, Svg, Readout, Note, Slider, Btn } from '../common';

const W = 340;
const list = v => (Array.isArray(v) ? v : typeof v === 'string' ? [v] : []);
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
// 37°、53° 按题目里的习惯取 0.6、0.8
const trig = d => { const a = Math.abs(d), z = a === 37 ? [0.6, 0.8] : a === 53 ? [0.8, 0.6] : a === 90 ? [1, 0] : [Math.sin((a * Math.PI) / 180), Math.cos((a * Math.PI) / 180)]; return [d < 0 ? -z[0] : z[0], z[1]]; };
const tanOf = d => { const z = trig(d); return z[0] / z[1]; };
const Sub = ({ s }) => <tspan dy="4" fontSize="12">{s}</tspan>;
function fly(v0, deg, h, g, slope) {
  const [sn, cs] = trig(deg), vx = v0 * cs, vy = v0 * sn;
  let T = (vy + Math.sqrt(vy * vy + 2 * g * h)) / g, on = 'ground';
  if (slope > 0) {
    const k = tanOf(slope), ts = (2 * (vy + vx * k)) / g, ys = h - vx * ts * k;
    if (ts > 0 && ys >= -1e-9) { T = ts; on = 'slope'; }
  }
  return { vx, vy, T, on, R: vx * T, top: h + (vy > 0 ? (vy * vy) / (2 * g) : 0) };
}

export default function Projectile({ p }) {
  const q = p || {};
  const show = q.show === undefined ? ['strobe', 'v'] : list(q.show);
  const g = clamp(num(q.g, 10), 0.1, 300);
  const slope = clamp(num(q.slope, 0), 0, 75), d0 = clamp(num(q.deg, 0), slope > 0 ? 0 : -90, 90);
  const v00 = clamp(num(q.v0, 10), 0, 1e3);
  const h0 = clamp(num(q.h, 20), 0, 1e5) || (d0 > 0 && slope === 0 && v00 > 0 ? 0 : 5);
  const [v0, setV0] = useState(v00);
  const [h, setH] = useState(h0);
  const [deg, setDeg] = useState(d0);
  const o = fly(v0, deg, h, g, slope);
  const T = Math.max(o.T, 1e-3);
  const c = useClock(T, T / clamp(T, 2.4, 7)), t = c.t;

  // 比例尺：横竖一样；按滑块能调到的最大初速度定，调 v₀ 时图不缩放
  const vM = Math.max(5, Math.ceil(v00 * (d0 !== 0 ? 1.15 : 1.3)));
  let xm = 0, ym = h, yb = 0;
  for (const a of d0 !== 0 ? [15, 30, 45, 60, 75, 90, deg] : [deg]) { const z = fly(vM, a, h, g, slope); xm = Math.max(xm, z.R); ym = Math.max(ym, z.top); }
  if (slope > 0) { // 落在斜面上时只画用得到的一段斜面
    const z = fly(vM, deg, h, g, slope);
    if (z.on === 'slope') { yb = h - z.R * tanOf(slope) * 1.12; if (yb < h * 0.12) yb = 0; xm = z.R * 1.12; }
  }
  const s = Math.min(270 / Math.max(xm, 1e-6), 178 / Math.max(ym - yb, 1e-6));
  const wide = xm * s, left = Math.max(40, Math.min(170 - wide / 2 + 6, 130)), H = 254, base = 198;
  const X = x => left + x * s, Y = y => base - (y - yb) * s;
  const pos = z => [o.vx * z, h + o.vy * z - (g * z * z) / 2];
  const [x, y] = pos(t), vy = o.vy - g * t, v = Math.hypot(o.vx, vy);
  const vMax = Math.sqrt(vM * vM + 2 * g * Math.max(h - yb, 0)), sv = 48 / vMax;
  let path = ''; for (let i = 0; i <= 60; i++) { const w = pos((T * i) / 60); path += `${i ? 'L' : 'M'}${X(w[0]).toFixed(1)} ${Y(w[1]).toFixed(1)}`; }
  const dt = nice(T, 6), dots = [];
  if (show.includes('strobe')) for (let i = 0; i * dt <= T + 1e-9; i++) dots.push([...pos(i * dt), i * dt <= t + 1e-9]); // 频闪点一开始就都画出来，已经过的画深
  const landed = t >= T * 0.9999;
  const st = nice(280 / s, 6), ticks = []; for (let i = 0; X(i * st) <= 322; i++) ticks.push(i * st);
  const tan = tanOf(slope);
  const px = X(x), py = Y(y);

  let head, sub;
  const dir = o.vx < 1e-9 ? '竖直' : `与水平方向成 ${fmt((Math.atan2(Math.abs(vy), o.vx) * 180) / Math.PI, 1)}°`;
  if (landed && o.on === 'slope') { head = `落在斜面上：t = ${fmt(T)} s，x = ${fmt(x)} m`; sub = `下落 ${fmt(h - y)} m；速度${dir}，和 v₀ 大小无关`; }
  else if (landed) { head = `落地：t = ${fmt(T)} s，x = ${fmt(x)} m`; sub = `落地速度 ${fmt(v)} m/s，${dir}${slope > 0 ? '，已越过斜面' : ''}`; }
  else { head = `x = ${fx(x)} m，${y >= h || deg > 0 ? `高 ${fx(y)}` : `下落 ${fx(h - y)}`} m`; sub = `水平 ${fx(o.vx)} m/s 不变，竖直 ${fx(Math.abs(vy))} m/s${Math.abs(vy) < 0.05 ? '' : vy > 0 ? '（向上）' : '（向下）'}，v = ${fx(v)}`; }
  const lab = Math.abs(vy) * sv > 14;

  return (
    <Frame>
      <Svg w={W} h={H}>
        {slope > 0 ? (
          <g>
            <polygon points={`${X(0)},${Y(h)} ${X((h - yb) / tan)},${base} ${X(0)},${base}`} fill={K.soft} stroke={K.ink} strokeWidth="1.6" strokeLinejoin="round" />
            {yb === 0 && <line x1={X(0)} x2={330} y1={base} y2={base} stroke={K.ink} strokeWidth="1.6" />}
            <Tx x={X(0) + 8} y={base + 18} a="start" s={13}>斜面倾角 {fmt(slope)}°</Tx>
          </g>
        ) : (
          <g>
            <line x1={10} x2={330} y1={base} y2={base} stroke={K.ink} strokeWidth="1.6" />
            {ticks.map(z => <g key={z}><line x1={X(z)} x2={X(z)} y1={base} y2={base + 4} stroke={K.ink} /><text x={X(z)} y={base + 18} fontSize="13" fill={K.mute} textAnchor="middle">{fmt(z, 3)}</text></g>)}
            <text x={336} y={base + 33} fontSize="13" fill={K.ink} textAnchor="end">x/m</text>
            {h > 0 && <><line x1={X(0)} x2={X(0)} y1={Y(h)} y2={base} stroke={K.ink} strokeWidth="1.6" /><line x1={X(0) - 16} x2={X(0)} y1={Y(h)} y2={Y(h)} stroke={K.ink} strokeWidth="1.6" />
              {h * s > 22 && <Tx x={X(0) - 6} y={Y(h / 2) + 5} a="end" c={K.mute} s={13}>{fmt(h)} m</Tx>}</>}
          </g>
        )}
        <path d={path} fill="none" stroke={K.acc} strokeWidth="1.8" strokeDasharray="5 4" />
        {/* 频闪点和它们在水平、竖直方向的投影 */}
        {dots.map((w, i) => (
          <g key={i} opacity={w[2] ? 1 : 0.45}>
            {slope === 0 && o.vx > 0 && <line x1={X(w[0])} x2={X(w[0])} y1={base - 7} y2={base} stroke={K.warm} strokeWidth="2.4" />}
            {slope === 0 && o.vx > 0 && <line x1={X(0)} x2={X(0) + 7} y1={Y(w[1])} y2={Y(w[1])} stroke={K.blue} strokeWidth="2.4" />}
            <circle cx={X(w[0])} cy={Y(w[1])} r={3.4} fill={K.acc2} opacity="0.65" />
          </g>
        ))}
        {show.includes('v') && (
          <g>
            {o.vx * sv > 2 && Math.abs(vy) * sv > 2 && <path d={`M${px + o.vx * sv} ${py}v${-vy * sv}h${-o.vx * sv}`} fill="none" stroke={K.mute} strokeDasharray="3 3" />}
            <Arrow x1={px} y1={py} x2={px + o.vx * sv} y2={py} color={K.warm} w={2.2} />
            <Arrow x1={px} y1={py} x2={px} y2={py - vy * sv} color={K.blue} w={2.2} />
            {lab && o.vx > 0 && <Arrow x1={px} y1={py} x2={px + o.vx * sv} y2={py - vy * sv} color={K.ink} w={2.4} />}
            {o.vx * sv > 8 && <Tx x={px + o.vx * sv + 5} y={py + (vy > 0 ? (py > base - 24 ? -6 : 14) : lab ? -5 : 1)} a="start" c={K.warm} b>v<Sub s="x" /></Tx>}
            {lab && <Tx x={px - 7} y={py - vy * sv + (vy > 0 ? 8 : 0)} a="end" c={K.blue} b>v<Sub s="y" /></Tx>}
            {lab && o.vx > 0 && <Tx x={px + o.vx * sv + 6} y={py - vy * sv + (vy > 0 ? 2 : 8)} a="start" b>v</Tx>}
          </g>
        )}
        <circle cx={px} cy={py} r={6} fill={K.acc} stroke="#fff" strokeWidth="1.5" />
      </Svg>
      <Readout>{head}</Readout>
      <Note>{sub}</Note>
      {dots.length > 1 && !landed && o.vx > 0 && slope === 0 && <Note>每隔 {fmt(dt, 3)} s 一个点：水平间距相等，竖直间距均匀变化</Note>}
      <Play c={c} k={T < 3 ? 2 : 1} />
      <Slider label="v₀" value={v0} min={0} max={vM} step={vM > 15 ? 1 : 0.5} onChange={setV0} show={v => `${fmt(v)} m/s`} />
      {d0 !== 0 ? <Slider label="仰角" value={deg} min={d0 < 0 ? -90 : h > 0 ? 0 : 5} max={90} onChange={setDeg} show={v => `${fmt(v)}°`} />
        : <Slider label="h" value={h} min={nice(h0, 20)} max={h0 * 1.5} step={nice(h0, 20)} onChange={setH} show={v => `${fmt(v)} m`} />}
    </Frame>
  );
}
