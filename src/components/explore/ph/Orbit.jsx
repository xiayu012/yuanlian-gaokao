'use client';
// orbit：地球卫星。mode "circle" 两颗圆轨道卫星，拖外面那颗的轨道半径看 v、ω、a、T；"ellipse" 椭圆轨道和面积定律；"transfer" 变轨。
// 参数：mode("circle") r1(1) r2(3)，单位是地球半径 R。GM = 3.986×10¹⁴ m³/s²，R = 6.37×10⁶ m。
import { useCallback, useEffect, useRef, useState } from 'react';
import { K, num, clamp, fmt, Frame, Svg, Readout, Note, Slider, Btn, Handle, useDrag } from '../common';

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
const GM = 3.986e14, RE = 6.37e6, TAU = 2 * Math.PI;
const vOf = (r, a = r) => Math.sqrt((GM / RE) * (2 / r - 1 / a)) / 1000; // km/s，r、a 以 R 为单位
const tOf = a => (TAU * Math.sqrt((a * RE) ** 3 / GM)) / 3600; // 周期，小时
const Earth = ({ x, y, r }) => <><circle cx={x} cy={y} r={r} fill={K.blueSoft} stroke={K.blue} strokeWidth="1.6" />{r > 13 && <text x={x} y={y + 5} fontSize="13" fill={K.blue} textAnchor="middle">地球</text>}</>;
const hours = t => (t < 48 ? `${fmt(t)} h` : `${fmt(t / 24, 1)} 天`);
// 偏近点角：M = E − e sinE
function kepler(M, e) { let E = e > 0.6 ? Math.PI : M; for (let i = 0; i < 40; i++) { const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); E -= d; if (Math.abs(d) < 1e-11) break; } return E; }

function CircleMode({ r1, r20 }) {
  const [r2, setR2] = useState(r20);
  const rM = Math.max(7, r1, r20), s = 132 / rM, cx = 170, cy = 142;
  const T1 = tOf(r1), T2 = tOf(r2), day = 24 * Math.max(1, Math.ceil(tOf(rM) / 60));
  const c = useClock(day, 0.4 * (day / 24)), t = c.t;
  const th1 = Math.PI / 2 + (TAU * t) / T1, th2 = Math.PI / 6 + (TAU * t) / T2; // 逆时针
  const A = [cx + r1 * s * Math.cos(th1), cy - r1 * s * Math.sin(th1)];
  const B = [cx + r2 * s * Math.cos(th2), cy - r2 * s * Math.sin(th2)];
  const svgRef = useRef(null);
  const drag = useDrag(svgRef, useCallback((id, z) => setR2(clamp(Math.round((Math.hypot(z.x - cx, z.y - cy) / s) * 10) / 10, 1, rM)), [s, rM]));
  const v1 = vOf(r1), v2 = vOf(r2), sv = 40 / vOf(1);
  const w2 = TAU / (T2 * 3600), a2 = GM / (r2 * RE) ** 2;
  const k = r2 / r1, geo = Math.abs(r2 - 6.63) < 0.06;
  // 速度箭头从圆点边缘画起，长度按大小成比例
  const arr = (P, th, v, r) => { const x = -Math.sin(th), y = -Math.cos(th); return { x1: P[0] + x * r, y1: P[1] + y * r, x2: P[0] + x * (r + v * sv), y2: P[1] + y * (r + v * sv) }; };
  const pw = v => { const e = Math.floor(Math.log10(v)), sup = String(Math.abs(e)).replace(/\d/g, d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]); return `${fmt(v / 10 ** e)}×10⁻${sup}`; };
  return (
    <Frame>
      <Svg w={W} h={284} svgRef={svgRef}>
        <circle cx={cx} cy={cy} r={r1 * s} fill="none" stroke={K.blue} strokeDasharray="4 4" />
        <circle cx={cx} cy={cy} r={r2 * s} fill="none" stroke={K.acc} strokeWidth="1.6" />
        <Earth x={cx} y={cy} r={s} />
        <line x1={cx} y1={cy} x2={B[0]} y2={B[1]} stroke={K.mute} strokeDasharray="3 4" />
        <Arrow {...arr(A, th1, v1, 6)} color={K.blue} w={2.2} />
        <circle cx={A[0]} cy={A[1]} r={5.5} fill={K.blue} stroke="#fff" strokeWidth="1.5" />
        <Arrow {...arr(B, th2, v2, 10)} color={K.warm} w={2.4} />
        <Handle x={B[0]} y={B[1]} r={6} color={K.acc} onPointerDown={drag('b')} />
        <Tx x={4} y={18} a="start" c={K.blue} s={13}>甲：r = {fmt(r1)}R</Tx>
        <Tx x={4} y={36} a="start" c={K.acc} s={13}>乙：r = {fmt(r2)}R</Tx>
      </Svg>
      <Readout>乙：v = {fmt(v2)} km/s，T = {hours(T2)}</Readout>
      <Note>ω = {pw(w2)} rad/s，a = {fmt(a2)} m/s²{geo ? '（同步轨道）' : ''}</Note>
      <Note>{Math.abs(k - 1) < 1e-9 ? '两颗卫星轨道半径相同，v、ω、a、T 都相同' : `和甲比：v 是 ${fmt(v2 / v1)} 倍，ω ${fmt(k ** -1.5, 3)} 倍，a ${fmt(1 / (k * k), 3)} 倍，T ${fmt(k ** 1.5)} 倍`}</Note>
      <Play c={c} unit="h" />
      <Slider label="r乙" value={r2} min={1} max={rM} step={0.1} onChange={setR2} show={z => `${fmt(z)} R`} />
    </Frame>
  );
}

function Ellipse({ r1, r20 }) {
  const [r2, setR2] = useState(r20);
  const rM = Math.max(r20 * 1.3, r1 * 2, 4);
  const a = (r1 + r2) / 2, e = (r2 - r1) / (r2 + r1), b = a * Math.sqrt(1 - e * e), T = tOf(a);
  const s = Math.min(296 / (r1 + rM), 104 / Math.sqrt(r1 * rM)), fxp = 22 + rM * s, cy = 118; // 地球在右边的焦点
  const at = M => { const E = kepler(M, e), x = a * (Math.cos(E) - e), y = b * Math.sin(E); return [fxp + x * s, cy - y * s, Math.hypot(x, y), E]; };
  const c = useClock(T, T / 8), M = (TAU * c.t) / T;
  const P = at(M), P2 = at(M + 0.001 * (1 + e)), l = Math.hypot(P2[0] - P[0], P2[1] - P[1]) || 1, v = vOf(P[2], a);
  const v1 = vOf(r1, a), v2 = vOf(r2, a), sv = 46 / v1;
  const sector = (m0, m1) => { let d = `M${fxp} ${cy}`; for (let i = 0; i <= 24; i++) { const z = at(m0 + ((m1 - m0) * i) / 24); d += `L${z[0].toFixed(1)} ${z[1].toFixed(1)}`; } return d + 'Z'; };
  const h = TAU / 24; // 半个扇形：T/24，整个是 T/12
  return (
    <Frame>
      <Svg w={W} h={240}>
        <Earth x={fxp} y={cy} r={Math.min(s, r1 * s)} />
        <path d={sector(-h, h)} fill={K.warm} fillOpacity="0.22" stroke={K.warm} />
        <path d={sector(Math.PI - h, Math.PI + h)} fill={K.warm} fillOpacity="0.22" stroke={K.warm} />
        <ellipse cx={fxp - a * e * s} cy={cy} rx={a * s} ry={b * s} fill="none" stroke={K.acc} strokeWidth="1.8" />
        <line x1={fxp} y1={cy} x2={P[0]} y2={P[1]} stroke={K.mute} strokeDasharray="3 4" />
        <Arrow x1={P[0] + ((P2[0] - P[0]) / l) * 6} y1={P[1] + ((P2[1] - P[1]) / l) * 6} x2={P[0] + ((P2[0] - P[0]) / l) * (6 + v * sv)} y2={P[1] + ((P2[1] - P[1]) / l) * (6 + v * sv)} color={K.blue} />
        <circle cx={P[0]} cy={P[1]} r={6} fill={K.acc} stroke="#fff" strokeWidth="1.5" />
        <Tx x={334} y={232} a="end" c={K.mute} s={13}>近地点 {fmt(r1)}R</Tx>
        <Tx x={6} y={232} a="start" c={K.mute} s={13}>远地点 {fmt(r2)}R</Tx>
      </Svg>
      <Readout>r = {fx(P[2], 2)}R，v = {fx(v, 2)} km/s</Readout>
      <Note>两块扇形用时都是 T/12，面积相等（T = {hours(T)}）</Note>
      <Note>近地点 {fmt(v1)}，远地点 {fmt(v2)} km/s；v近·r近 = v远·r远</Note>
      <Play c={c} unit="h" />
      <Slider label="r远" value={r2} min={r1} max={rM} step={0.1} onChange={z => { c.seek(0); setR2(z); }} show={z => `${fmt(z)} R`} />
    </Frame>
  );
}

function Transfer({ r1, r20 }) {
  const [r2, setR2] = useState(r20);
  const rM = Math.max(r20 * 1.3, r1 * 2), s = 124 / rM, cx = 170, cy = 134;
  const a = (r1 + r2) / 2, e = (r2 - r1) / (r2 + r1), b = a * Math.sqrt(1 - e * e);
  const T1 = tOf(r1), Th = tOf(a) / 2, T3 = tOf(r2), all = T1 + Th + T3 / 2;
  const c = useClock(all, all / 11), t = c.t;
  const v1 = vOf(r1), vp = vOf(r1, a), vq = vOf(r2, a), v3 = vOf(r2), sv = 40 / vp;
  // P 点在正右方，Q 点在正左方，逆时针
  let ph, x, y, v, dx, dy;
  if (t < T1) { ph = 1; const z = (TAU * t) / T1; x = r1 * Math.cos(z); y = r1 * Math.sin(z); dx = -Math.sin(z); dy = Math.cos(z); v = v1; }
  else if (t < T1 + Th) { ph = 2; const E = kepler((Math.PI * (t - T1)) / Th, e); x = a * (Math.cos(E) - e); y = b * Math.sin(E); dx = -a * Math.sin(E); dy = b * Math.cos(E); v = vOf(Math.hypot(x, y), a); }
  else { ph = 3; const z = Math.PI + (TAU * (t - T1 - Th)) / T3; x = r2 * Math.cos(z); y = r2 * Math.sin(z); dx = -Math.sin(z); dy = Math.cos(z); v = v3; }
  const l = Math.hypot(dx, dy) || 1, px = cx + x * s, py = cy - y * s;
  const jump = f => { c.seek(f); };
  const op = i => (ph === i ? 1 : 0.4);
  return (
    <Frame>
      <Svg w={W} h={268}>
        <circle cx={cx} cy={cy} r={r1 * s} fill="none" stroke={K.blue} strokeWidth={ph === 1 ? 2.4 : 1.6} strokeOpacity={op(1)} />
        <ellipse cx={cx - a * e * s} cy={cy} rx={a * s} ry={b * s} fill="none" stroke={K.warm} strokeWidth={ph === 2 ? 2.4 : 1.6} strokeOpacity={op(2)} />
        <circle cx={cx} cy={cy} r={r2 * s} fill="none" stroke={K.acc} strokeWidth={ph === 3 ? 2.4 : 1.6} strokeOpacity={op(3)} />
        <Earth x={cx} y={cy} r={Math.min(s, r1 * s) * 0.96} />
        <circle cx={cx + r1 * s} cy={cy} r={3.5} fill={K.ink} /><Tx x={cx + r1 * s + 12} y={cy + 17} b>P</Tx>
        <circle cx={cx - r2 * s} cy={cy} r={3.5} fill={K.ink} /><Tx x={cx - r2 * s - 13} y={cy + 5} b>Q</Tx>
        <Arrow x1={px + (dx / l) * 6} y1={py - (dy / l) * 6} x2={px + (dx / l) * (6 + v * sv)} y2={py - (dy / l) * (6 + v * sv)} color={K.ink} w={2.2} />
        <circle cx={px} cy={py} r={6} fill={[K.blue, K.warm, K.acc][ph - 1]} stroke="#fff" strokeWidth="1.5" />
        <Tx x={4} y={18} a="start" c={K.blue} s={13}>1 低圆轨道</Tx><Tx x={4} y={36} a="start" c={K.warm} s={13}>2 椭圆</Tx><Tx x={336} y={18} a="end" c={K.acc} s={13}>3 高圆轨道</Tx>
      </Svg>
      <Readout>{ph === 1 ? '低圆轨道' : ph === 2 ? '椭圆轨道' : '高圆轨道'}，v = {fx(v, 2)} km/s</Readout>
      <Note>P 点加速 {fmt(v1)} → {fmt(vp)}，Q 点再加速 {fmt(vq)} → {fmt(v3)} km/s</Note>
      <Note>同一点加速度相同；v₂P &gt; v₁ &gt; v₃ &gt; v₂Q</Note>
      <div style={{ display: 'flex', justifyContent: 'center', gap: 8 }}><Btn onClick={() => jump(T1)}>到 P 点加速</Btn><Btn onClick={() => jump(T1 + Th)}>到 Q 点加速</Btn></div>
      <Play c={c} unit="h" />
      <Slider label="r₃" value={r2} min={Math.round(r1 * 12) / 10} max={rM} step={0.1} onChange={z => { c.seek(0); setR2(z); }} show={z => `${fmt(z)} R`} />
    </Frame>
  );
}

export default function Orbit({ p }) {
  const q = p || {};
  let r1 = clamp(num(q.r1, 1), 1, 100), r2 = clamp(num(q.r2, 3), 1, 100);
  if (q.mode === 'ellipse' || q.mode === 'transfer') {
    if (r1 > r2) [r1, r2] = [r2, r1];
    if (q.mode === 'transfer') return <Transfer r1={r1} r20={Math.max(r2, r1 * 1.2)} />;
    return <Ellipse r1={r1} r20={r2} />;
  }
  return <CircleMode r1={r1} r20={r2} />;
}
