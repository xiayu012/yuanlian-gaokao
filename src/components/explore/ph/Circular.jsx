'use client';
// circular：圆周运动的向心力从哪来。
// mode："flat" 转盘上的物块（俯视，静摩擦力）；"cone" 圆锥摆；"rope" 竖直面内绳拉小球；"rod" 竖直面内杆连小球。
// 参数：mode("flat") r(1 m) m(1 kg) v(3 m/s；rope、rod 里指最高点的速度) mu(0.4)。g 取 10，最大静摩擦力按滑动摩擦力算。
import { useEffect, useMemo, useRef, useState } from 'react';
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
const g = 10;
const Sub = ({ s }) => <tspan dy="4" fontSize="12">{s}</tspan>;
const pick = (tab, t) => { // 等时间步的表里取 t 时刻（线性插值）
  const f = clamp(t / tab.dt, 0, tab.q.length - 1), i = Math.min(Math.floor(f), tab.q.length - 2), k = f - i;
  if (tab.q.length < 2) return tab.q[0];
  return tab.q[i].map((v, j) => v + (tab.q[i + 1][j] - v) * k);
};

// —— 转盘 ——
function Flat({ r, m, v0, mu0 }) {
  const [v, setV] = useState(v0);
  const [mu, setMu] = useState(mu0);
  const w = v / r, need = (m * v * v) / r, fm = mu * m * g, slip = need > fm * (1 + 1e-9), vc = Math.sqrt(mu * g * r);
  const T1 = v > 0 ? (2 * Math.PI) / w : 2;
  // 打滑：在地面系里数值积分，滑动摩擦力与相对盘面的速度反向，直到离开盘边（1.3r）
  const tab = useMemo(() => {
    if (!slip) return null;
    const dt = T1 / 4000, q = []; let x = r, y = 0, a = 0, b = v, i = 0;
    for (; i < 24000; i++) {
      if (i % 20 === 0) q.push([x, y, a, b]);
      const d = Math.hypot(x, y); if (d > 1.3 * r) break;
      let sx = a + w * y, sy = b - w * x, l = Math.hypot(sx, sy);
      if (l < 1e-4 * v) { sx = x; sy = y; l = d; } // 刚要滑：摩擦力仍指向圆心
      a -= (mu * g * sx / l) * dt; b -= (mu * g * sy / l) * dt; x += a * dt; y += b * dt;
    }
    if (q.length < 2) q.push([x, y, a, b]);
    return { dt: dt * 20, q };
  }, [slip, r, v, mu, w, T1]);
  const T = slip ? (tab.q.length - 1) * tab.dt : T1 * 2;
  const c = useClock(T, T / (slip ? 4 : 6)), t = c.t;
  const cx = 170, cy = 126, s = 78 / r, th = w * t;
  let q4 = [r * Math.cos(th), r * Math.sin(th), -v * Math.sin(th), v * Math.cos(th)];
  if (slip) q4 = pick(tab, t);
  const [x, y, a, b] = q4, px = cx + x * s, py = cy - y * s;
  const vM = Math.max(Math.ceil(vc * 1.8), Math.ceil(v0 * 1.3), 1), sv = 46 / vM;
  // 摩擦力方向
  let fx0 = -x, fy0 = -y;
  if (slip) { const sx = a + w * y, sy = b - w * x; if (Math.hypot(sx, sy) > 1e-3 * v) { fx0 = -sx; fy0 = -sy; } }
  const fl = Math.hypot(fx0, fy0) || 1, f = slip ? fm : need, sf = 96 / (m * g);
  const mk = [cx + 78 * Math.cos(th), cy - 78 * Math.sin(th)];
  const ch = v => { c.seek(0); v(); };
  return (
    <Frame>
      <Svg w={W} h={240}>
        <circle cx={cx} cy={cy} r={78 * 1.3} fill={K.soft} stroke={K.acc} strokeWidth="1.8" />
        <circle cx={cx} cy={cy} r={78} fill="none" stroke={K.mute} strokeDasharray="4 4" />
        <line x1={cx} y1={cy} x2={cx + 101.4 * Math.cos(th)} y2={cy - 101.4 * Math.sin(th)} stroke={K.acc2} strokeWidth="1.2" />
        <circle cx={cx} cy={cy} r={3.5} fill={K.ink} />
        <Tx x={6} y={20} a="start" c={K.mute} s={13}>俯视</Tx>
        <Tx x={6} y={232} a="start" c={K.mute} s={13}>r = {fmt(r)} m</Tx>
        {slip && <><circle cx={mk[0]} cy={mk[1]} r={4} fill="none" stroke={K.mute} strokeWidth="1.5" /><polyline points={tab.q.slice(0, Math.floor(t / tab.dt) + 1).map(z => `${(cx + z[0] * s).toFixed(1)},${(cy - z[1] * s).toFixed(1)}`).join(' ')} fill="none" stroke={K.bad} strokeWidth="1.6" strokeDasharray="3 3" /></>}
        <Arrow x1={px} y1={py} x2={px + a * sv} y2={py - b * sv} color={K.blue} />
        {v > 0 && <Tx x={px + a * sv + (a / v) * 11} y={Math.max(14, py - b * sv - (b / v) * 11 + 5)} c={K.blue} b>v</Tx>}
        <Arrow x1={px} y1={py} x2={px + (fx0 / fl) * f * sf} y2={py - (fy0 / fl) * f * sf} color={K.warm} />
        {f * sf > 6 && <Tx x={px + (fx0 / fl) * f * sf * 0.6 - (fy0 / fl) * 14} y={py - (fy0 / fl) * f * sf * 0.6 - (fx0 / fl) * 14 + 5} c={K.warm} b>f</Tx>}
        <rect x={px - 7} y={py - 7} width={14} height={14} rx={2} fill={slip ? K.bad : K.acc} stroke="#fff" strokeWidth="1.5" />
      </Svg>
      <Readout>{slip ? '静摩擦力不够，物块向外滑' : `静摩擦力 f = mv²/r = ${fmt(need)} N`}</Readout>
      <Note>{slip ? `需要 mv²/r = ${fmt(need)} N，最大只有 μmg = ${fmt(fm)} N` : `最大静摩擦力 μmg = ${fmt(fm)} N，f 指向圆心`}</Note>
      <Note>临界速度 v = √(μgr) = {fmt(vc)} m/s，和质量无关</Note>
      <Play c={c} k={2} />
      <Slider label="v" value={v} min={0} max={vM} step={0.1} onChange={z => ch(() => setV(z))} show={z => `${fmt(z)} m/s`} />
      <Slider label="μ" value={mu} min={0} max={0.8} step={0.05} onChange={z => ch(() => setMu(z))} />
    </Frame>
  );
}

// —— 圆锥摆：绳长由初始的 r、v 定下，之后不变 ——
function Cone({ r0, m, v0 }) {
  const { l, vM } = useMemo(() => {
    const th = clamp(Math.atan((v0 * v0) / (g * r0)), 0.09, 1.08), len = r0 / Math.sin(th);
    return { l: len, vM: Math.sqrt(g * len * Math.sin(1.13) * Math.tan(1.13)) };
  }, [r0, v0]);
  const [v, setV] = useState(clamp(v0, 0, vM));
  // v² = g l sinθ tanθ，二分求 θ
  let lo = 0, hi = 1.2; for (let i = 0; i < 50; i++) { const z = (lo + hi) / 2; if (g * l * Math.sin(z) * Math.tan(z) < v * v) lo = z; else hi = z; }
  const th = v > 0 ? (lo + hi) / 2 : 0, r = l * Math.sin(th), w = v > 0 ? v / r : 0, T1 = v > 0 ? (2 * Math.PI) / w : 2;
  const c = useClock(T1 * 2, T1 / 3), ph = v > 0 ? w * c.t : 0;
  const Lp = 158, cx = 170, top = 14, Rp = Lp * Math.sin(th), hp = Lp * Math.cos(th), e = 0.2;
  const cy = top + hp, px = cx + Rp * Math.cos(ph), py = cy + Rp * e * Math.sin(ph);
  const Fn = m * g * Math.tan(th), Ft = (m * g) / Math.cos(th);
  const S = Math.min(48, Lp * 0.8 * Math.cos(1.13)) / (m * g); // 竖直方向按比例
  const tx = (cx - px) / Lp, ty = (top - py) / Lp; // 沿绳方向（投影）
  const front = Math.sin(ph) >= 0;
  const side = Math.cos(ph) >= 0 ? 1 : -1;
  return (
    <Frame>
      <Svg w={W} h={250}>
        <line x1={120} x2={220} y1={top} y2={top} stroke={K.ink} strokeWidth="3" />
        <line x1={cx} x2={cx} y1={top} y2={cy} stroke={K.mute} strokeDasharray="4 4" />
        {Rp > 1 && <ellipse cx={cx} cy={cy} rx={Rp} ry={Rp * e} fill="none" stroke={K.mute} strokeDasharray="4 4" />}
        <circle cx={cx} cy={cy} r={2.5} fill={K.mute} />
        <line x1={cx} y1={top} x2={px} y2={py} stroke={K.ink} strokeWidth="1.6" opacity={front ? 1 : 0.6} />
        {th > 0.12 && Math.abs(px - cx) > 24 && <Tx x={cx + (px - cx) * 0.17} y={top + hp * 0.36} c={K.mute} s={13}>θ</Tx>}
        <Arrow x1={px} y1={py} x2={px + tx * Ft * S} y2={py + ty * Ft * S} color={K.blue} w={3} />
        <Tx x={px + tx * Ft * S + side * 16} y={py + ty * Ft * S + 6} c={K.blue} b>F<Sub s="T" /></Tx>
        <Arrow x1={px} y1={py} x2={px} y2={py + m * g * S} color={K.ink} />
        <Tx x={px + side * 13} y={py + m * g * S + 3} b>G</Tx>
        {th > 0.02 && <Arrow x1={px} y1={py} x2={px + ((cx - px) / Rp) * Fn * S} y2={py + ((cy - py) / Rp) * Fn * S} color={K.warm} />}
        {Fn * S > 14 && Math.abs(px - cx) > 40 && <Tx x={px - side * Math.min(Fn * S * 0.6, Rp * 0.7)} y={py + 20} c={K.warm} b>F<Sub s="合" /></Tx>}
        <circle cx={px} cy={py} r={8} fill={K.acc} stroke="#fff" strokeWidth="1.5" />
        <Tx x={6} y={242} a="start" c={K.mute} s={13}>绳长 {fmt(l)} m</Tx>
      </Svg>
      <Readout>θ = {fmt((th * 180) / Math.PI, 1)}°，F合 = mg tanθ = {fmt(Fn)} N</Readout>
      <Note>拉力 mg/cosθ = {fmt(Ft)} N，和重力的合力指向圆心</Note>
      <Note>此时 r = {fmt(r)} m，mv²/r = {fmt(v > 0 ? (m * v * v) / r : 0)} N，转一圈 {v > 0 ? fmt(T1) : '—'} s</Note>
      <Play c={c} k={2} />
      <Slider label="v" value={v} min={0} max={Math.floor(vM * 10) / 10} step={0.1} onChange={z => { c.seek(0); setV(z); }} show={z => `${fmt(z)} m/s`} />
    </Frame>
  );
}

// —— 竖直面：v 是最高点的速度，机械能守恒 ——
function Vertical({ rod, r0, m, v0 }) {
  const [v, setV] = useState(v0);
  const [r, setR] = useState(r0);
  const vc = Math.sqrt(g * r), pass = rod || v >= vc * (1 - 1e-9);
  const ve = rod ? Math.max(v, 0.12 * vc) : v; // 杆球 v = 0 时顶点停很久，动画里取一个很小的速度
  const v2 = z => ve * ve + 2 * g * r * (1 + Math.cos(z)); // 角 z 从最低点量起
  const tab = useMemo(() => {
    const q = [], dt = Math.sqrt(r / g) / 800; let z = pass ? -Math.PI : 0, i = 0;
    const end = pass ? Math.PI : Math.acos(clamp(-(2 * g * r + v * v) / (3 * g * r), -1, 1));
    const put = (x, y, s, N) => { if (i++ % 8 === 0) q.push([x, y, s, N]); };
    while (z < end && i < 40000) {
      const sq = v2(z); put(r * Math.sin(z), -r * Math.cos(z), Math.sqrt(sq), m * (sq / r + g * Math.cos(z)));
      const k = z + (Math.sqrt(sq) / r) * dt / 2; z += (Math.sqrt(Math.max(v2(k), 0)) / r) * dt;
    }
    const nCirc = q.length;
    if (!pass) { // 绳松弛后做抛体运动，到绳再次绷直为止
      const s0 = Math.sqrt(Math.max(v2(end), 0)); let x = r * Math.sin(end), y = -r * Math.cos(end), a = s0 * Math.cos(end), b = s0 * Math.sin(end), n = 0;
      do { x += a * dt; y += b * dt - (g * dt * dt) / 2; b -= g * dt; n++; put(x, y, Math.hypot(a, b), 0); } while ((x * x + y * y < r * r || n < 20) && n < 20000);
    } else q.push([0, r, ve, m * (ve * ve / r - g)]);
    return { dt: dt * 8, q, nCirc };
  }, [pass, r, v, ve, m]); // eslint-disable-line react-hooks/exhaustive-deps
  const T = (tab.q.length - 1) * tab.dt, c = useClock(T, T / clamp(T * 2, 3, 6)), t = c.t;
  const [x, y, sp, N] = pick(tab, t), slack = !pass && t / tab.dt > tab.nCirc - 0.5;
  const R = 80, s = R / r, cx = 170, cy = 130, px = cx + x * s, py = cy - y * s;
  const Ntop = m * ((v * v) / r - g), Nb = m * (v2(0) / r + g);
  const S = Math.min(32 / (m * g), 165 / Nb), sv = 44 / Math.sqrt(Math.max(v2(0), 1e-6));
  const d = Math.hypot(x, y) || 1, ux = -x / d, uy = y / d; // 指向圆心（屏幕）
  const k = tab.q[Math.min(Math.round(t / tab.dt) + 3, tab.q.length - 1)], j = tab.q[Math.max(Math.round(t / tab.dt) - 3, 0)];
  const vl = Math.hypot(k[0] - j[0], k[1] - j[1]) || 1, vx = (k[0] - j[0]) / vl, vy = -(k[1] - j[1]) / vl;
  const vM = Math.max(6, Math.ceil(Math.max(v0, Math.sqrt(g * r0)) * 1.6)), rM = Math.max(2, Math.ceil(r0 * 1.6));
  const nN = N * S, push = N < -1e-6 * m * g;
  // 力的箭头从球的边缘画起，长度按大小成比例；和重力共线时错开一点
  const off = Math.abs(ux) < 0.3 ? 5 : 0, sg = push ? -8 : 8;
  const fxs = px + ux * sg + off, fys = py + uy * sg, nx = fxs + ux * nN, ny = fys + uy * nN;
  const name = rod ? '杆' : '绳';
  const eq = Math.abs(v - vc) < 0.005 * vc;
  let head, sub;
  if (!pass) { head = `到不了最高点（需要 v ≥ ${fmt(vc)} m/s）`; sub = 'v < √(gr)：重力大于需要的向心力，绳在到顶前就松了'; }
  else if (eq) { head = `最高点：${name}的作用力为 0`; sub = `v = √(gr) = ${fmt(vc)} m/s，重力刚好提供向心力`; }
  else if (Ntop > 0) { head = `最高点：${name}的拉力 ${fmt(Ntop)} N`; sub = `F + mg = mv²/r，v = ${fmt(v)} > √(gr) = ${fmt(vc)} m/s`; }
  else { head = `最高点：杆的支持力 ${fmt(-Ntop)} N`; sub = `mg − F = mv²/r，v = ${fmt(v)} < √(gr) = ${fmt(vc)} m/s，杆向上托`; }
  const ch = f => z => { c.seek(0); f(z); };
  return (
    <Frame>
      <Svg w={W} h={264}>
        <circle cx={cx} cy={cy} r={R} fill="none" stroke={K.mute} strokeDasharray="4 4" />
        {slack ? <path d={`M${cx} ${cy}Q${(cx + px) / 2 + (1 - d / r) * 90 + 8} ${(cy + py) / 2 + (1 - d / r) * 60 + 6} ${px} ${py}`} fill="none" stroke={K.ink} strokeWidth="1.6" />
          : <line x1={cx} y1={cy} x2={px} y2={py} stroke={K.ink} strokeWidth={rod ? 4 : 1.6} strokeOpacity={rod ? 0.45 : 1} />}
        <circle cx={cx} cy={cy} r={3.5} fill={K.ink} />
        <Tx x={6} y={256} a="start" c={K.mute} s={13}>r = {fmt(r)} m</Tx>
        <Arrow x1={px} y1={py} x2={px + vx * sp * sv} y2={py + vy * sp * sv} color={K.acc2} w={2} />
        <Tx x={px + vx * (sp * sv + 10)} y={py + vy * (sp * sv + 10) + 5} c={K.acc2} b>v</Tx>
        <Arrow x1={fxs} y1={fys} x2={nx} y2={ny} color={push ? K.warm : K.blue} w={3} />
        {Math.abs(nN) > 2 && <Tx x={nx + (Math.abs(uy) > 0.7 ? 14 : 0)} y={ny + (Math.abs(uy) > 0.7 ? (push ? 8 : 5) : -8)} c={push ? K.warm : K.blue} b>F</Tx>}
        <Arrow x1={px - off} y1={py + 7} x2={px - off} y2={py + 7 + m * g * S} color={K.ink} />
        <Tx x={px - 13 - off} y={py + m * g * S + 5} b>G</Tx>
        <circle cx={px} cy={py} r={7.5} fill={K.acc} stroke="#fff" strokeWidth="1.5" />
      </Svg>
      <Readout>{head}</Readout>
      <Note>{sub}</Note>
      <Note>此刻速度 {fx(c.t === 0 && pass ? v : sp)} m/s，{slack ? '绳已松，只受重力' : `${name}的${push ? '支持力' : '拉力'} ${fx(Math.abs(c.t === 0 && pass ? Ntop : N))} N`}</Note>
      <Play c={c} k={2} />
      <Slider label="v顶" value={v} min={0} max={vM} step={0.1} onChange={ch(setV)} show={z => `${fmt(z)} m/s`} />
      <Slider label="r" value={r} min={Math.max(0.1, Math.min(r0, 0.2))} max={rM} step={0.1} onChange={ch(setR)} show={z => `${fmt(z)} m`} />
    </Frame>
  );
}

export default function Circular({ p }) {
  const q = p || {};
  const r = clamp(num(q.r, 1), 0.05, 1e3), m = clamp(num(q.m, 1), 0.001, 1e5), v = clamp(Math.abs(num(q.v, 3)), 0, 200);
  if (q.mode === 'cone') return <Cone r0={r} m={m} v0={v} />;
  if (q.mode === 'rope' || q.mode === 'rod') return <Vertical key={q.mode} rod={q.mode === 'rod'} r0={r} m={m} v0={v} />;
  return <Flat r={r} m={m} v0={v} mu0={clamp(num(q.mu, 0.4), 0, 0.8)} />;
}
