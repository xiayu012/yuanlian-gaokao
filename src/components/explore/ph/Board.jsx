'use client';
// board：板块、水平传送带、倾斜传送带。上面动画，下面 v-t 图（两条线之间的面积 = 相对位移）。g 取 10，最大静摩擦力按滑动摩擦力算。
// 参数：mode("block"/"belt"/"beltup") m(1) M(2) mu1(0.3) mu2(0) v0(4 物块初速) v(3 传送带速度) L(4) deg(37，倾斜传送带的倾角)
// block：板静止在地面上，物块从板左端以 v0 向右滑上去。
// belt：传送带上表面向右；v0 ≥ 0 从左端向右放上，v0 < 0 从右端向左滑上。
// beltup：v ≥ 0 上表面向上运、物块在底端；v < 0 向下运、物块在顶端（也可用按钮切换）。
import { useEffect, useMemo, useRef, useState } from 'react';
import { K, num, clamp, fmt, Frame, Svg, Readout, Note, Slider, Btn, Row } from '../common';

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
// 坐标图：l r t b 是像素边界，横轴 [0, x1]，纵轴取整到刻度
function mkPlot(l, r, t, b, x1, lo, hi, n = 4) {
  if (hi - lo < 1e-6) hi = lo + 1;
  const st = nice(hi - lo, n);
  lo = Math.floor(lo / st + 1e-9) * st; hi = Math.ceil(hi / st - 1e-9) * st;
  return { l, r, t, b, x1, lo, hi, st, X: v => l + (v / x1) * (r - l), Y: v => b - ((v - lo) / (hi - lo)) * (b - t) };
}
function Grid({ P, xl, yl, n = 6 }) {
  const sx = nice(P.x1, n), xs = [], ys = [];
  for (let i = 1; i * sx <= P.x1 * 1.0001; i++) xs.push(i * sx);
  for (let i = Math.round(P.lo / P.st); i * P.st <= P.hi + P.st * 0.01; i++) ys.push(i * P.st);
  const zero = P.Y(clamp(0, P.lo, P.hi));
  return (
    <g>
      {xs.map(v => <line key={'x' + v} x1={P.X(v)} x2={P.X(v)} y1={P.t} y2={P.b} stroke={K.grid} />)}
      {ys.map(v => <line key={'y' + v} x1={P.l} x2={P.r} y1={P.Y(v)} y2={P.Y(v)} stroke={K.grid} />)}
      <line x1={P.l} x2={P.r + 6} y1={zero} y2={zero} stroke={K.mute} strokeWidth="1.5" />
      <line x1={P.l} x2={P.l} y1={P.t - 5} y2={P.b} stroke={K.mute} strokeWidth="1.5" />
      {xs.map(v => <text key={'tx' + v} x={P.X(v)} y={P.b + 15} fontSize="13" fill={K.mute} textAnchor="middle">{fmt(v, 3)}</text>)}
      {ys.map(v => <text key={'ty' + v} x={P.l - 6} y={P.Y(v) + 4.5} fontSize="13" fill={K.mute} textAnchor="end">{fmt(v, 3)}</text>)}
      <text x={P.r + 10} y={P.b + 15} fontSize="13" fill={K.ink}>{xl}</text>
      <text x={P.l + 6} y={P.t - 6} fontSize="13" fill={K.ink}>{yl}</text>
    </g>
  );
}
const g = 10, INF = Infinity;
// 每段：t0 起始时刻，d 时长；x u a 物块，X U A 板/带（地面系），f 物块受的摩擦力加速度（带符号）
function simBlock({ m, M, mu1, mu2, v0, L }) {
  const f1 = mu1 * m * g, fg = mu2 * (m + M) * g;
  const a1 = -mu1 * g, a2 = f1 > fg ? (f1 - fg) / M : 0, rel = a2 - a1;
  const segs = [], r = { segs, a1, a2, off: false };
  if (v0 <= 0) { segs.push({ t0: 0, d: 1, x: 0, u: 0, a: 0, X: 0, U: 0, A: 0, f: 0 }); r.T = 1; r.rest = true; return r; }
  const sc = rel > 0 ? (v0 * v0) / (2 * rel) : INF; // 共速前的相对位移
  const off = sc > L * (1 + 1e-9);
  const t1 = off ? (2 * L) / (v0 + Math.sqrt(Math.max(0, v0 * v0 - 2 * rel * L))) : v0 / rel;
  segs.push({ t0: 0, d: t1, x: 0, u: v0, a: a1, X: 0, U: 0, A: a2, f: a1 });
  const x1 = v0 * t1 + (a1 * t1 * t1) / 2, X1 = (a2 * t1 * t1) / 2, vc = v0 + a1 * t1, V1 = a2 * t1;
  Object.assign(r, { off, t1, vc, V1, rel: off ? L : sc, T: t1 });
  if (!off) {
    const v = V1 < 1e-9 ? 0 : V1;
    r.vc = v;
    if (v > 0 && mu2 > 0) {
      const d = v / (mu2 * g);
      segs.push({ t0: t1, d, x: x1, u: v, a: -mu2 * g, X: X1, U: v, A: -mu2 * g, f: -mu2 * g });
      r.T = t1 + d;
    } else {
      const d = v > 0 ? Math.min(1.2 * t1, (1.2 * L) / v) : 0.3 * t1;
      segs.push({ t0: t1, d, x: x1, u: v, a: 0, X: X1, U: v, A: 0, f: 0 });
      r.T = t1 + d;
    }
  }
  return r;
}
function simBelt({ mu, x0, u0, v, L, sin, cos }) { // 正方向：向右 / 沿带向上；v、u0 带符号
  const segs = []; let x = x0, u = u0, t = 0, out = null;
  for (let i = 0; i < 6; i++) {
    let a, f, same = Math.abs(u - v) < 1e-9;
    if (same && mu * cos >= sin - 1e-9) { u = v; a = 0; f = sin * g; }
    else { const s = same ? 1 : Math.sign(v - u); f = s * mu * g * cos; a = f - g * sin; }
    if (Math.abs(a) < 1e-12) a = 0;
    if ((x <= 1e-9 && (u < 0 || (u === 0 && a < 0))) || (x >= L - 1e-9 && (u > 0 || (u === 0 && a > 0)))) { out = x <= 1e-9 ? 'lo' : 'hi'; break; }
    let d = INF, ev = '';
    if (!same && a !== 0) { const te = (v - u) / a; if (te > 1e-9) { d = te; ev = 'same'; } }
    for (const X of [0, L]) {
      const c = x - X, rs = [];
      if (a === 0) { if (u !== 0) rs.push(-c / u); } else { const D = u * u - 2 * a * c; if (D >= 0) rs.push((-u - Math.sqrt(D)) / a, (-u + Math.sqrt(D)) / a); }
      for (const r of rs) if (r > 1e-7 && r < d - 1e-9) { d = r; ev = X === 0 ? 'lo' : 'hi'; }
    }
    if (d === INF) { segs.push({ t0: t, d: Math.max(1, t * 0.3), x, u, a: 0, X: 0, U: v, A: 0, f, same }); t += Math.max(1, t * 0.3); out = 'rest'; break; }
    segs.push({ t0: t, d, x, u, a, X: 0, U: v, A: 0, f, same });
    x += u * d + (a * d * d) / 2; u += a * d; t += d;
    if (ev === 'same') u = v; else { out = ev; break; }
  }
  if (!segs.length) { segs.push({ t0: 0, d: 1, x: x0, u: 0, a: 0, X: 0, U: v, A: 0, f: 0, same: false }); return { segs, T: 1, out: 'none', ve: 0 }; }
  return { segs, T: t, out, ve: u };
}
const seg = (r, t) => r.segs.find(s => t <= s.t0 + s.d + 1e-9) || r.segs[r.segs.length - 1];

export default function Board({ p }) {
  const q = p || {};
  const mode = ['belt', 'beltup'].includes(q.mode) ? q.mode : 'block';
  const block = mode === 'block', up = mode === 'beltup';
  const m = clamp(num(q.m, 1), 0.01, 1e4), M = clamp(num(q.M, 2), 0.01, 1e4), mu2 = clamp(num(q.mu2, 0), 0, 1);
  const L = clamp(num(q.L, 4), 0.1, 500);
  const v00 = clamp(num(q.v0, 4), -50, 50), w0 = clamp(num(q.v, 3), -50, 50);
  const deg = up ? clamp(num(q.deg, 37), 5, 60) : 0;
  const [v0, setV0] = useState(block || up ? Math.abs(v00) : v00);
  const [mu, setMu] = useState(clamp(num(q.mu1, 0.3), 0, 1));
  const [w, setW] = useState(Math.abs(w0));
  const [down, setDown] = useState(up && w0 < 0);

  const sin = !up ? 0 : deg === 37 ? 0.6 : deg === 53 ? 0.8 : Math.sin((deg * Math.PI) / 180);
  const cos = !up ? 1 : deg === 37 ? 0.8 : deg === 53 ? 0.6 : Math.cos((deg * Math.PI) / 180);
  const vb = block ? 0 : down ? -w : w; // 带速（带符号）
  const x0 = !block && (down || v0 < 0) ? L : 0;
  const u0 = down ? -v0 : v0;
  const r = useMemo(() => (block ? simBlock({ m, M, mu1: mu, mu2, v0, L }) : simBelt({ mu, x0, u0, v: vb, L, sin, cos })), [block, m, M, mu, mu2, v0, L, x0, u0, vb, sin, cos]);
  const T = r.T, c = useClock(T, T / clamp(T * 1.6, 3, 9)), t = c.t;
  const S = seg(r, t), dt = clamp(t - S.t0, 0, S.d);
  const x = S.x + S.u * dt + (S.a * dt * dt) / 2, u = S.u + S.a * dt;
  const X = block ? S.X + S.U * dt + (S.A * dt * dt) / 2 : vb * t, U = S.U + S.A * dt;
  const change = f => v => { c.seek(0); f(v); };

  // —— 动画部分 ——
  const Lpx = up ? 212 : 0;
  const th = Math.atan2(sin, cos), view = up ? Math.round(Lpx * sin + 78) : 92;
  let anim;
  if (block) {
    const e = r.segs[r.segs.length - 1], xe = e.X + e.U * e.d + (e.A * e.d * e.d) / 2;
    const s = 262 / (xe + L), bx = 46 + X * s, ox = 46 + x * s, gy = 74, bt = gy - 14, bw = Math.min(22, L * s * 0.3);
    const cx = clamp(ox, bx + bw / 2, bx + L * s - (r.off && t >= T * 0.9999 ? 0 : bw / 2));
    anim = (
      <g>
        <line x1={4} x2={336} y1={gy} y2={gy} stroke={K.ink} strokeWidth="1.6" />
        <rect x={bx} y={bt} width={L * s} height={14} fill={K.blueSoft} stroke={K.blue} strokeWidth="1.8" />
        <rect x={cx - bw / 2} y={bt - 20} width={bw} height={20} fill={K.soft} stroke={K.acc} strokeWidth="1.8" />
        {Math.abs(S.f) > 1e-9 && <><Arrow x1={cx + Math.sign(S.f) * bw / 2} y1={bt - 5} x2={cx + Math.sign(S.f) * (bw / 2 + 24)} y2={bt - 5} color={K.warm} /><Tx x={cx + Math.sign(S.f) * (bw / 2 + 32)} y={bt - 1} c={K.warm} b>f</Tx></>}
        {u > 1e-6 && <><Arrow x1={cx} y1={bt - 29} x2={cx + Math.max(8, (u / v0) * 32)} y2={bt - 29} color={K.acc} /><Tx x={cx - 8} y={bt - 25} a="end" c={K.acc} b s={13}>v</Tx></>}
        <Tx x={14} y={gy + 17} a="start" c={K.mute} s={13}>地面</Tx>
      </g>
    );
  } else {
    // 传送带：以下端（左端）轮心为原点，沿带方向 e，垂直带面方向 n
    const bl = up ? Lpx : 232, bx = up ? (340 - Lpx * cos) / 2 : 54, by = up ? view - 26 : 66, R = 11;
    const e = [cos, -sin], n = [-sin, -cos], s = bl / L;
    const P = (d, h) => [bx + e[0] * d + n[0] * h, by + e[1] * d + n[1] * h];
    const o = P(x * s, R), ang = (-th * 180) / Math.PI;
    const fs = Math.sign(S.f), fa = P(x * s + fs * 11, R + 6), fb = P(x * s + fs * 33, R + 6), ft = P(x * s + fs * 42, R + 6);
    const us = Math.abs(u) < 1e-6 ? 0 : Math.sign(u), vmax = Math.max(Math.abs(u0), w, Math.abs(r.ve), 1e-6);
    const va = P(x * s, R + 29), vb2 = P(x * s + us * Math.max(8, (Math.abs(u) / vmax) * 44), R + 29), vt = P(x * s - (us || 1) * 11, R + 29);
    const ba = P(bl / 2 - Math.sign(vb || 1) * 22, 0), bb = P(bl / 2 + Math.sign(vb || 1) * 22, 0);
    const cap = Math.PI * R, len = 2 * bl + 2 * cap;
    const A = P(0, R), B = P(bl, R), C = P(bl, -R), D = P(0, -R);
    anim = (
      <g>
        {up && <><line x1={bx - 26} x2={bx + Lpx * cos + 20} y1={by + 14} y2={by + 14} stroke={K.line} strokeWidth="1.6" /><Tx x={bx + 46} y={by + 9} c={K.mute} s={13} a="start">{fmt(deg)}°</Tx></>}
        <path d={`M${A}L${B}A${R} ${R} 0 0 1 ${C}L${D}A${R} ${R} 0 0 1 ${A}Z`} fill="#fff" stroke={K.blue} strokeWidth="2.2" />
        <path d={`M${A}L${B}A${R} ${R} 0 0 1 ${C}L${D}A${R} ${R} 0 0 1 ${A}`} fill="none" stroke={K.blue} strokeWidth="5" strokeDasharray={`3 ${len / 16 - 3}`} strokeDashoffset={-((X * s) % len)} />
        {[P(0, 0), P(bl, 0)].map((z, i) => <circle key={i} cx={z[0]} cy={z[1]} r={3} fill={K.blue} />)}
        {w > 0 && <Arrow x1={ba[0]} y1={ba[1]} x2={bb[0]} y2={bb[1]} color={K.blue} w={2} />}
        <g transform={`translate(${o[0]} ${o[1]}) rotate(${ang})`}><rect x={-11} y={-20} width={22} height={19} fill={K.soft} stroke={K.acc} strokeWidth="1.8" /></g>
        {Math.abs(S.f) > 1e-9 && r.out !== 'none' && <><Arrow x1={fa[0]} y1={fa[1]} x2={fb[0]} y2={fb[1]} color={K.warm} /><Tx x={ft[0]} y={ft[1] + 5} c={K.warm} b>f</Tx></>}
        {us !== 0 && <><Arrow x1={va[0]} y1={va[1]} x2={vb2[0]} y2={vb2[1]} color={K.acc} /><Tx x={vt[0]} y={vt[1] + 5} c={K.acc} b s={13}>v</Tx></>}
      </g>
    );
  }

  // —— v-t 图 ——
  const vs = r.segs.flatMap(z => [z.u, z.u + z.a * z.d, z.U, z.U + z.A * z.d]);
  const PV = mkPlot(44, 302, view + 26, view + 126, T, Math.min(0, ...vs), Math.max(0, ...vs));
  const line = (k, j) => r.segs.map((z, i) => `${i ? 'L' : 'M'}${PV.X(z.t0)} ${PV.Y(z[k])}L${PV.X(z.t0 + z.d)} ${PV.Y(z[k] + z[j] * z.d)}`).join('');
  const shade = r.out === 'none' ? null : r.segs.filter(z => z.t0 < t).map((z, i) => {
    const d = Math.min(z.d, t - z.t0), a = PV.X(z.t0), b = PV.X(z.t0 + d);
    return <polygon key={i} points={`${a},${PV.Y(z.u)} ${b},${PV.Y(z.u + z.a * d)} ${b},${PV.Y(z.U + z.A * d)} ${a},${PV.Y(z.U)}`} fill={K.warmSoft} />;
  });
  const H = PV.b + 22;

  // —— 说明 ——
  let n1, n2 = '';
  const fast = Math.max(6, Math.ceil(Math.abs(v00) * 1.6));
  if (block) {
    if (r.rest) n1 = '物块和板都静止';
    else if (r.off) n1 = `${fmt(r.t1)} s 时物块从板右端滑离（板长 ${fmt(L)} m 不够）`;
    else n1 = `${fmt(r.t1)} s ${r.vc > 0 ? `共速 ${fmt(r.vc)} m/s` : '停在板上'}，共滑 ${fmt(r.rel)} m（板长 ${fmt(L)} m）${Math.abs(r.rel - L) < 1e-6 * L ? '，恰好不滑下' : ''}`;
    if (!r.rest) n2 = r.a2 > 0 ? `a块 = ${fmt(mu * g)}，a板 = ${fmt(r.a2)} m/s²` : `a块 = ${fmt(mu * g)} m/s²，板不动`;
  } else {
    const dir = z => (up ? (z > 0 ? '沿带向上' : '沿带向下') : z > 0 ? '向右' : '向左');
    const dr = z => dir(z).replace('沿带', '');
    if (r.out === 'none') n1 = up ? 'μ < tanθ，放在底端送不上去' : '物块不动';
    else if (Math.abs(S.f) < 1e-9) n1 = S.same ? '与带共速，不受摩擦力，匀速' : 'μ = 0，不受摩擦力';
    else if (S.same && S.a === 0) n1 = `相对静止，静摩擦力${dir(S.f)}，匀速`;
    else n1 = `物块相对传送带${dr(S.same ? -1 : S.u + S.a * S.d * 0.5 - vb)}滑，摩擦力${dr(S.f)}，a = ${fmt(Math.abs(S.a))} m/s²`;
    const where = r.out === 'hi' ? (up ? '顶端' : '右端') : up ? '底端' : '左端';
    if (r.out === 'hi' || r.out === 'lo') n2 = `${fmt(T)} s 后从${where}离开，速度 ${fmt(Math.abs(r.ve))} m/s`;
    else if (r.out === 'rest') n2 = '最后停在带上';
  }
  const relNow = block ? x - X : x - x0 - X;
  return (
    <Frame>
      <Svg w={W} h={H}>
        {anim}
        {shade}
        <Grid P={PV} xl="t/s" yl="v/(m/s)" />
        <path d={line('U', 'A')} fill="none" stroke={K.blue} strokeWidth="2.4" />
        <path d={line('u', 'a')} fill="none" stroke={K.acc} strokeWidth="2.4" />
        <line x1={PV.X(t)} x2={PV.X(t)} y1={PV.t} y2={PV.b} stroke={K.mute} strokeDasharray="4 4" />
        <circle cx={PV.X(t)} cy={PV.Y(U)} r={4.5} fill={K.blue} /><circle cx={PV.X(t)} cy={PV.Y(u)} r={4.5} fill={K.acc} />
        <Tx x={244} y={PV.t - 6} a="end" c={K.acc} b s={13}>物块</Tx><Tx x={302} y={PV.t - 6} a="end" c={K.blue} b s={13}>{block ? '木板' : '传送带'}</Tx>
      </Svg>
      <Readout>{r.out === 'none' ? (up ? '送不上去' : '物块静止') : `v = ${fx(u)} m/s，相对滑动 ${fx(Math.abs(relNow))} m`}</Readout>
      <Note>{n1}</Note>
      <Note>{n2}{n2 ? '；' : ''}{r.out === 'none' ? '试着加大 μ' : '阴影面积 = 相对位移'}</Note>
      {up && <Row><Btn on={!down} onClick={() => { c.seek(0); setDown(false); }}>向上运</Btn><Btn on={down} onClick={() => { c.seek(0); setDown(true); }}>向下运</Btn></Row>}
      <Play c={c} k={T < 3 ? 2 : 1} />
      <Slider label="v₀" value={v0} min={v00 < 0 && mode === 'belt' ? -fast : 0} max={fast} step={0.5} onChange={change(setV0)} show={v => `${fmt(v)} m/s`} />
      {mode === 'belt'
        ? <Slider label="v带" value={w} min={0} max={Math.max(6, Math.ceil(Math.abs(w0) * 1.6))} step={0.5} onChange={change(setW)} show={v => `${fmt(v)} m/s`} />
        : <Slider label={block ? 'μ₁' : 'μ'} value={mu} min={0} max={1} step={0.05} onChange={change(setMu)} />}
    </Frame>
  );
}
