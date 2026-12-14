'use client';
// 互动图 solid：圆柱、圆锥、球、棱柱、棱锥、正方体。拖动转着看；按钮演示展开、体积关系、截面、对角线。
// 参数：shape "cylinder"/"cone"/"sphere"/"prism"/"pyramid"/"cube"（默认 cylinder），r(2) h(4)，
//       show(["unroll"]，可含 "unroll" "volume" "section" "diagonal")。
// 约定：棱柱、棱锥的底面是正多边形，r 当作底面边长；正方体的棱长 = r（没给 r 时用 h）；球的半径 = r。
// 坐标：x 向右，y 向后，z 向上。
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Frame, Svg, Readout, Note, Row, Btn, Slider, K, num, clamp, fmt, toSvg } from './common';

const SHAPES = ['cylinder', 'cone', 'sphere', 'prism', 'pyramid', 'cube'];
const SHOWS = ['unroll', 'volume', 'section', 'diagonal'];
const W = 340, H = 300;
const DEG = Math.PI / 180;
const HOME = { yaw: -40, pitch: 20 };
const NSEG = 48;
const ease = u => (u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2);
const CNUM = ['', '', '', '三', '四', '五', '六'];

// ---------- 向量 ----------
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = a => Math.hypot(a[0], a[1], a[2]);
const lerp = (a, b, t) => a + (b - a) * t;
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
function newell(ps) {
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < ps.length; i++) {
    const a = ps[i], b = ps[(i + 1) % ps.length];
    x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l];
}
function camera(yaw, pitch) {
  const t = yaw * DEG, f = pitch * DEG, ct = Math.cos(t), st = Math.sin(t), cf = Math.cos(f), sf = Math.sin(f);
  return {
    P: p => { const x = p[0] * ct - p[1] * st, y = p[0] * st + p[1] * ct; return [x, y * sf + p[2] * cf, y * cf - p[2] * sf]; },
    d: [st * cf, ct * cf, -sf],
  };
}

// 正多边形（底面），一条边正对前方；逆时针
const regPoly = (n, R) => Array.from({ length: n }, (_, k) => { const a = (-90 + (2 * k + 1) * 180 / n) * DEG; return [R * Math.cos(a), R * Math.sin(a)]; });
const circR = (n, a) => a / (2 * Math.sin(Math.PI / n)); // 边长 a 的正 n 边形外接圆半径
const polyArea = (n, a) => n * a * a / (4 * Math.tan(Math.PI / n));

// ---------- 网格（面 + 哪些边要画）----------
// 面：{ p:[点...], e:[每条边画不画], s: 光滑面 }；sil：光滑面之间可能成为轮廓线的公共边
// 柱体（棱柱、正方体、圆柱）：侧面像卷着的纸一样展开，上下底面绕前面那条棱翻下来
function prismMesh(n, R, h, e, smooth) {
  const base = regPoly(n, R), a = Math.hypot(base[0][0] - base[n - 1][0], base[0][1] - base[n - 1][1]);
  const turn = 2 * Math.PI / n, k = 1 - e, S0 = base[n - 1];
  const nr = Math.ceil((n - 1) / 2), nl = Math.floor((n - 1) / 2);
  const Q = [[S0[0] + a, S0[1]]];
  for (let j = 1; j <= nr; j++) { const t = j * turn * k, q = Q[j - 1]; Q.push([q[0] + a * Math.cos(t), q[1] + a * Math.sin(t)]); }
  const L = [S0];
  for (let j = 1; j <= nl; j++) { const t = Math.PI - j * turn * k, q = L[j - 1]; L.push([q[0] + a * Math.cos(t), q[1] + a * Math.sin(t)]); }
  const X = [...L.slice().reverse(), ...Q];
  const faces = [], sil = [], open = e > 1e-3;
  for (let i = 0; i < n; i++) {
    const pa = X[i], pb = X[i + 1];
    const quad = [[pa[0], pa[1], 0], [pb[0], pb[1], 0], [pb[0], pb[1], h], [pa[0], pa[1], h]];
    faces.push({ p: quad, s: smooth, side: true, e: [true, !smooth || (i === n - 1 && open), true, !smooth || (i === 0 && open)] });
  }
  if (smooth) {
    for (let i = 0; i < n - 1; i++) sil.push([i, i + 1, [X[i + 1][0], X[i + 1][1], 0], [X[i + 1][0], X[i + 1][1], h]]);
    if (!open) sil.push([n - 1, 0, [X[0][0], X[0][1], 0], [X[0][0], X[0][1], h]]);
  }
  const ang = Math.PI / 2 * e, ca = Math.cos(ang), sa = Math.sin(ang);
  const top = base.map(q => { const oy = q[1] - S0[1]; return [q[0], S0[1] + oy * ca, h + oy * sa]; });
  const bot = base.slice().reverse().map(q => { const oy = q[1] - S0[1]; return [q[0], S0[1] + oy * ca, -oy * sa]; });
  faces.push({ p: top, e: top.map(() => true), cap: 'top' }, { p: bot, e: bot.map(() => true), cap: 'bot' });
  const x0 = X[0][0], x1 = X[n][0];
  return {
    faces, sil, base, top: base.map(q => [q[0], q[1], h]), bottom: base.map(q => [q[0], q[1], 0]),
    net: { len: [[lerp(x0, x1, 0.8), X[0][1], 0]], hgt: [[x1, X[n][1], h / 2]] },
  };
}
// 棱锥：底面不动，侧面绕底边向外翻平
function pyramidMesh(n, R, h, e) {
  const base = regPoly(n, R), d = R * Math.cos(Math.PI / n), s = Math.hypot(d, h);
  const a0 = Math.atan2(h, -d), al = a0 * (1 - e);
  const faces = [];
  for (let k = 0; k < n; k++) {
    const A = base[k], B = base[(k + 1) % n], ab = Math.hypot(B[0] - A[0], B[1] - A[1]);
    const M = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, 0], no = [(B[1] - A[1]) / ab, -(B[0] - A[0]) / ab, 0];
    const P = add(M, add(mul(no, s * Math.cos(al)), [0, 0, s * Math.sin(al)]));
    faces.push({ p: [[A[0], A[1], 0], [B[0], B[1], 0], P], e: [true, true, true], side: true });
  }
  const bot = base.slice().reverse().map(q => [q[0], q[1], 0]);
  faces.push({ p: bot, e: bot.map(() => true), cap: 'bot' });
  return { faces, sil: [], base, apex: [0, 0, h], bottom: base.map(q => [q[0], q[1], 0]) };
}
// 圆锥：侧面沿前面那条母线所在的切平面摊开成扇形，底面圆绕那条母线的端点翻过去
function coneMesh(r, h, e) {
  const l = Math.hypot(r, h), b0 = Math.atan2(r, h), be = b0 + (Math.PI / 2 - b0) * e, ga = be - b0;
  const sb = Math.sin(be), cb = Math.cos(be), Phi = 2 * Math.PI * r / (l * sb);
  const cg = Math.cos(ga), sg = Math.sin(ga), apex = [0, 0, h];
  const pt = phi => { const x = sb * Math.sin(phi), y = -sb * Math.cos(phi), z = -cb; return add(apex, mul([x, y * cg - z * sg, y * sg + z * cg], l)); };
  const B = []; for (let i = 0; i <= NSEG; i++) B.push(pt(-Phi / 2 + Phi * i / NSEG));
  const faces = [], sil = [], open = e > 1e-3;
  for (let i = 0; i < NSEG; i++) faces.push({ p: [B[i], B[i + 1], apex], s: true, side: true, e: [true, i === NSEG - 1 && open, i === 0 && open] });
  for (let i = 0; i < NSEG - 1; i++) sil.push([i, i + 1, B[i + 1], apex]);
  if (!open) sil.push([NSEG - 1, 0, B[0], apex]);
  const P0 = [0, -r, 0], aa = -(Math.PI / 2 + b0) * e, w = [0, Math.cos(aa), Math.sin(aa)], c = add(P0, mul(w, r));
  const disc = []; for (let i = NSEG; i > 0; i--) { const t = 2 * Math.PI * i / NSEG - Math.PI / 2; disc.push(add(c, add(mul([1, 0, 0], r * Math.cos(t)), mul(w, r * Math.sin(t))))); }
  faces.push({ p: disc, e: disc.map(() => true), cap: 'bot' });
  return { faces, sil, apex, net: { l: [lerp3(apex, P0, 0.5)], arc: [B[Math.round(NSEG * 0.78)]], ang: [apex] }, phi: Phi };
}

function build(shape, d, n, e) {
  if (shape === 'cylinder') return prismMesh(NSEG, d.r, d.h, e, true);
  if (shape === 'cone') return coneMesh(d.r, d.h, e);
  if (shape === 'prism') return prismMesh(n, circR(n, d.r), d.h, e, false);
  if (shape === 'cube') return prismMesh(4, circR(4, d.r), d.r, e, false);
  if (shape === 'pyramid') return pyramidMesh(n, circR(n, d.r), d.h, e);
  return { faces: [], sil: [], sphere: true };
}
const heightOf = (shape, d) => (shape === 'cube' ? d.r : shape === 'sphere' ? 2 * d.r : d.h);
const radiusOf = (shape, d, n) => (shape === 'cylinder' || shape === 'cone' || shape === 'sphere' ? d.r : circR(shape === 'cube' ? 4 : n, d.r));

// ---------- 画 ----------
// 闭合的凸体：正面的面淡淡填色，看得见的棱画实线，看不见的画虚线
function drawClosed(mesh, C, S, kp, opt = {}) {
  const els = [], fill = opt.fill || K.acc, base = opt.op == null ? 0.05 : opt.op;
  const front = mesh.faces.map(f => { f.n = newell(f.p); return dot(f.n, C.d) < -1e-9; });
  mesh.faces.forEach((f, i) => {
    if (!front[i]) return;
    const op = base + (opt.op == null ? 0.16 : 0.1) * (1 - Math.abs(dot(f.n, C.d)));
    els.push(<polygon key={kp + 'f' + i} points={f.p.map(q => S(q).slice(0, 2).join(',')).join(' ')} fill={fill} fillOpacity={op} stroke="none" />);
  });
  if (opt.noEdges) return els;
  const map = new Map();
  const r4 = v => v.map(x => Math.round(x * 1e4)).join(',');
  mesh.faces.forEach((f, i) => f.p.forEach((a, j) => {
    if (!f.e[j]) return;
    const b = f.p[(j + 1) % f.p.length], ka = r4(a), kb = r4(b), k = ka < kb ? ka + '|' + kb : kb + '|' + ka;
    const o = map.get(k); if (o) o.v = o.v || front[i]; else map.set(k, { a, b, v: front[i] });
  }));
  const vis = [], hid = [];
  map.forEach(o => (o.v ? vis : hid).push(o));
  mesh.sil.forEach(([i, j, a, b]) => { if (front[i] !== front[j]) vis.push({ a, b }); });
  const seg = (o, k) => { const a = S(o.a), b = S(o.b); return `M${a[0].toFixed(1)},${a[1].toFixed(1)}L${b[0].toFixed(1)},${b[1].toFixed(1)}`; };
  if (!opt.noHidden && hid.length) els.push(<path key={kp + 'h'} d={hid.map(seg).join('')} stroke={opt.hidColor || K.mute} strokeWidth="1.3" strokeDasharray="5 4" fill="none" />);
  if (vis.length) els.push(<path key={kp + 'v'} d={vis.map(seg).join('')} stroke={opt.edge || K.ink} strokeWidth={opt.ew || 2} fill="none" strokeLinecap="round" />);
  return els;
}
// 展开过程中（不再是凸体）：从远到近画，两面都上色
function drawOpen(mesh, C, S, kp) {
  const els = [];
  const fs = mesh.faces.map((f, i) => { f.n = newell(f.p); return { f, i, d: f.p.reduce((s, q) => s + S(q)[2], 0) / f.p.length }; }).sort((a, b) => b.d - a.d);
  fs.forEach(({ f, i }) => {
    const dd = dot(f.n, C.d), front = dd < 0;
    const pts = f.p.map(q => S(q).slice(0, 2).map(v => v.toFixed(1)).join(',')).join(' ');
    els.push(<polygon key={kp + 'o' + i} points={pts} fill={front ? K.soft : K.line} stroke={front ? K.soft : K.line} strokeWidth="0.6" />);
    els.push(<polygon key={kp + 's' + i} points={pts} fill={K.acc} fillOpacity={0.04 + 0.14 * (1 - Math.abs(dd))} stroke="none" />);
    const d = f.p.map((a, j) => { if (!f.e[j]) return ''; const b = f.p[(j + 1) % f.p.length], A = S(a), B = S(b); return `M${A[0].toFixed(1)},${A[1].toFixed(1)}L${B[0].toFixed(1)},${B[1].toFixed(1)}`; }).join('');
    if (d) els.push(<path key={kp + 'e' + i} d={d} stroke={K.ink} strokeWidth="1.8" fill="none" strokeLinecap="round" />);
  });
  const front = mesh.faces.map(f => dot(f.n, C.d) < 0);
  const sd = mesh.sil.filter(([i, j]) => front[i] !== front[j]).map(([, , a, b]) => { const A = S(a), B = S(b); return `M${A[0].toFixed(1)},${A[1].toFixed(1)}L${B[0].toFixed(1)},${B[1].toFixed(1)}`; }).join('');
  if (sd) els.push(<path key={kp + 'sil'} d={sd} stroke={K.ink} strokeWidth="1.8" fill="none" />);
  return els;
}
// 球：轮廓圆 + 赤道 + 一条经线（前面实线，后面虚线）
function drawSphere(r, C, S, unit, kp, opt = {}) {
  const c = [0, 0, r], sc = S(c), els = [];
  els.push(<circle key={kp + 'c'} cx={sc[0]} cy={sc[1]} r={r * unit} fill={opt.fill || K.acc} fillOpacity={opt.op == null ? 0.1 : opt.op} stroke={opt.noEdges ? 'none' : K.ink} strokeWidth="2" />);
  if (opt.noEdges) return els;
  const ring = f => {
    let vis = '', hid = '';
    for (let i = 0; i < 72; i++) {
      const t0 = 2 * Math.PI * i / 72, t1 = 2 * Math.PI * (i + 1) / 72, nn = f((t0 + t1) / 2);
      const a = S(add(c, mul(f(t0), r))), b = S(add(c, mul(f(t1), r)));
      const s = `M${a[0].toFixed(1)},${a[1].toFixed(1)}L${b[0].toFixed(1)},${b[1].toFixed(1)}`;
      if (dot(nn, C.d) < 0) vis += s; else hid += s;
    }
    return [vis, hid];
  };
  [ring(t => [Math.cos(t), Math.sin(t), 0]), ring(t => [0, Math.cos(t), Math.sin(t)])].forEach(([v, h], i) => {
    if (h) els.push(<path key={kp + 'rh' + i} d={h} stroke={K.mute} strokeWidth="1.2" strokeDasharray="5 4" fill="none" />);
    if (v) els.push(<path key={kp + 'rv' + i} d={v} stroke={K.ink} strokeWidth="1.5" fill="none" />);
  });
  return els;
}

const piS = c => { const r = Math.round(c * 100) / 100; return (r === 1 ? '' : fmt(r)) + 'π'; };
const piV = c => `${piS(c)} ≈ ${fmt(c * Math.PI)}`;

export default function Solid({ p = {} }) {
  p = p && typeof p === 'object' ? p : {};
  const shape = SHAPES.includes(p.shape) ? p.shape : 'cylinder';
  const show = useMemo(() => {
    const s = p.show === undefined || p.show === null ? ['unroll'] : Array.isArray(p.show) ? p.show : [p.show];
    return SHOWS.filter(k => s.includes(k) && !(k === 'unroll' && shape === 'sphere'));
  }, [p.show, shape]);
  const sphereUnroll = shape === 'sphere' && (p.show === undefined || (Array.isArray(p.show) ? p.show : [p.show]).includes('unroll'));
  const r0 = clamp(num(shape === 'cube' ? (p.r ?? p.h) : p.r, 2), 0.5, 8);
  const h0 = clamp(num(p.h, 4), 0.5, 12);
  const rMax = Math.max(4, Math.ceil(r0)), hMax = Math.max(8, Math.ceil(h0));

  const [r, setR] = useState(r0);
  const [h, setH] = useState(h0);
  const [H2, setH2] = useState(h0); // 体积演示里另一个（柱/锥）的高
  const [nS, setNS] = useState(shape === 'pyramid' ? 4 : 3);
  const [mode, setMode] = useState(() => (show.includes('diagonal') && !show.includes('unroll') ? 'diagonal' : null));
  const [cam, setCam] = useState(HOME);
  const [t, setT] = useState(0);
  const [sec, setSec] = useState(0.5);
  const [secKind, setSecKind] = useState(shape === 'cone' || shape === 'cylinder' ? 'axial' : 'flat');
  const [pair, setPair] = useState(null);
  const [pour, setPour] = useState({ k: 0, p: 0 });

  const svgRef = useRef(null);
  const raf = useRef(0);
  const busy = useRef(false);
  const saved = useRef(HOME);
  const live = useRef({}); live.current = { cam, t, pour };
  const gesture = useRef(null);
  useEffect(() => () => { if (typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(raf.current); }, []);

  const n = shape === 'cube' ? 4 : nS;
  const dims = { r, h };
  const ht = heightOf(shape, dims);

  // ---------- 展开：目标视角 ----------
  const netCam = shape === 'pyramid' ? { yaw: 0, pitch: 88 } : shape === 'cone' ? { yaw: 0, pitch: Math.atan2(r, h) / DEG } : { yaw: 0, pitch: 0 };
  const animate = useCallback((ms, fn, done) => {
    cancelAnimationFrame(raf.current); busy.current = true;
    const t0 = performance.now();
    const step = now => {
      const u = Math.min(1, (now - t0) / ms); fn(ease(u), u);
      if (u < 1) raf.current = requestAnimationFrame(step); else { busy.current = false; done && done(); }
    };
    raf.current = requestAnimationFrame(step);
  }, []);
  const unroll = () => {
    const from = live.current.t, c0 = live.current.cam;
    if (from < 0.5) {
      saved.current = c0;
      const tg = netCam, dy = ((tg.yaw - c0.yaw) % 360 + 540) % 360 - 180;
      animate(1600, e => { setT(from + (1 - from) * e); setCam({ yaw: c0.yaw + dy * e, pitch: lerp(c0.pitch, tg.pitch, e) }); });
    } else {
      const tg = saved.current, dy = ((tg.yaw - c0.yaw) % 360 + 540) % 360 - 180;
      animate(1300, e => { setT(from * (1 - e)); setCam({ yaw: c0.yaw + dy * e, pitch: lerp(c0.pitch, tg.pitch, e) }); });
    }
  };
  const setModeTo = m => {
    cancelAnimationFrame(raf.current); busy.current = false;
    if (live.current.t > 0) { setT(0); setCam(saved.current); }
    setPour({ k: 0, p: 0 }); setPair(null);
    setMode(cur => (cur === m ? null : m));
  };

  // ---------- 体积：倒沙 ----------
  // pourer 往 holder 里倒
  const vol = (() => {
    if (shape === 'cube') return null;
    const R = radiusOf(shape, dims, n);
    if (shape === 'sphere') {
      const Vp = 4 / 3 * Math.PI * r ** 3, Sb = Math.PI * r * r, Hc = 2 * r;
      return { pourer: 'sphere', holder: 'cylinder', pd: { r, h: 2 * r }, hd: { r, h: Hc }, Vp, Vc: Sb * Hc, Sb, Hc, R };
    }
    const round = shape === 'cylinder' || shape === 'cone';
    const Sb = round ? Math.PI * r * r : polyArea(n, r);
    const isPour = shape === 'cone' || shape === 'pyramid';
    const hp = isPour ? h : H2, hc = isPour ? H2 : h;
    return { pourer: round ? 'cone' : 'pyramid', holder: round ? 'cylinder' : 'prism', pd: { r, h: hp }, hd: { r, h: hc }, Vp: Sb * hp / 3, Vc: Sb * hc, Sb, Hc: hc, R };
  })();
  const pourOnce = () => {
    if (!vol || busy.current) return;
    const { k } = live.current.pour;
    if (k * vol.Vp >= vol.Vc - 1e-9) return;
    animate(900, (e, u) => setPour({ k, p: u }), () => setPour({ k: k + 1, p: 0 }));
  };

  // ---------- 手势：拖动转 ----------
  const onDown = e => {
    if (!svgRef.current || busy.current) return;
    gesture.current = { id: e.pointerId, last: toSvg(svgRef.current, e) };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
  };
  const onMoveP = e => {
    const g = gesture.current; if (!g || g.id !== e.pointerId || !svgRef.current || busy.current) return;
    const pt = toSvg(svgRef.current, e), dx = pt.x - g.last.x, dy = pt.y - g.last.y; g.last = pt;
    setCam(c => ({ yaw: c.yaw + dx * 0.55, pitch: clamp(c.pitch + dy * 0.45, -15, 89) }));
  };
  const onUp = e => { if (gesture.current && gesture.current.id === e.pointerId) { gesture.current = null; try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {} } };

  // ---------- 画面 ----------
  const C = camera(cam.yaw, cam.pitch);
  const els = [];
  const labels = [];
  const lab = (S, q, text, color = K.ink, dx = 0, dy = 0, key = text) => {
    const s = S(q);
    if (dx === 'auto') { const c = S([0, 0, ht / 2]), v = [s[0] - c[0], s[1] - c[1]], l = Math.hypot(v[0], v[1]) || 1; dx = v[0] / l * 15; dy = v[1] / l * 15 + 5; }
    labels.push(<text key={'lb' + key} x={s[0] + dx} y={s[1] + dy} fontSize="13.5" fontWeight="600" fill={color} textAnchor="middle">{text}</text>);
  };
  const line3 = (S, a, b, color, w, dash, key) => { const A = S(a), B = S(b); els.push(<line key={key} x1={A[0]} y1={A[1]} x2={B[0]} y2={B[1]} stroke={color} strokeWidth={w} strokeDasharray={dash || '0'} strokeLinecap="round" />); };
  const poly3 = (S, ps, fill, op, stroke, key, sw = 2) => els.push(<polygon key={key} points={ps.map(q => S(q).slice(0, 2).map(v => v.toFixed(1)).join(',')).join(' ')} fill={fill} fillOpacity={op} stroke={stroke || 'none'} strokeWidth={sw} strokeLinejoin="round" />);

  // 闭合时的大小：外接球；展开后的大小：摊平后的范围（按当前视角）
  const fitSphere = (sh, d) => { const R = radiusOf(sh, d, n), hh = heightOf(sh, d); return Math.hypot(R, hh / 2); };
  const grow = { r: r0 * 1.3, h: h0 * 1.3 };
  const center0 = [0, 0, ht / 2];
  let unit, cx, cy, S;

  if (mode === 'volume' && vol) {
    // 左：倒的那个；右：装的那个
    const Rp = Math.hypot(vol.R, vol.pd.h / 2), Rc = Math.hypot(vol.R, vol.hd.h / 2);
    const Rm = Math.max(Rp, Rc), hm = Math.max(vol.pd.h, vol.hd.h);
    unit = Math.min((W / 4 - 8) / Rm, (H / 2 - 24) / Rm);
    const mk = ox => q => { const v = C.P([q[0], q[1], q[2] - hm / 2]); return [ox + v[0] * unit, H / 2 + 8 - v[1] * unit, v[2]]; };
    const Sp = mk(W * 0.26), Sc = mk(W * 0.74);
    const total = (pour.k + pour.p) * vol.Vp, level = Math.min(vol.Hc, total / vol.Sb);
    const fullP = 1 - pour.p;
    // 装的容器
    const hold = build(vol.holder, vol.hd, n, 0);
    els.push(...drawClosed(hold, C, Sc, 'c'));
    if (level > 1e-3) {
      const liq = build(vol.holder, { r: vol.hd.r, h: level }, n, 0);
      els.push(...drawClosed(liq, C, Sc, 'w', { fill: K.warm, op: 0.32, noHidden: true, edge: K.warm, ew: 1.4 }));
    }
    // 倒的那个
    if (vol.pourer === 'sphere') {
      els.push(...drawSphere(r, C, q => Sp([q[0], q[1], q[2]]), unit, 'p'));
      if (fullP > 0.02) els.push(...drawSphere(r, C, Sp, unit, 'pw', { fill: K.warm, op: 0.32 * fullP, noEdges: true }));
    } else {
      const pm = build(vol.pourer, vol.pd, n, 0);
      els.push(...drawClosed(pm, C, Sp, 'p'));
      if (fullP > 0.02) els.push(...drawClosed(build(vol.pourer, vol.pd, n, 0), C, Sp, 'pw', { fill: K.warm, op: 0.3 * fullP, noEdges: true }));
    }
    if (pour.p > 0) {
      // 一道沙流
      const a = Sp([0, 0, vol.pd.h]), b = Sc([0, 0, Math.max(level, 0)]);
      els.push(<path key="flow" d={`M${a[0]},${a[1]} Q${(a[0] + b[0]) / 2},${Math.min(a[1], b[1]) - 30} ${b[0]},${b[1]}`} stroke={K.warm} strokeWidth="3" fill="none" strokeDasharray="2 5" opacity={Math.sin(Math.PI * pour.p)} />);
    }
  } else {
    const e = t;
    const meshNet = e > 0 ? build(shape, dims, n, 1) : null;
    const mesh = shape === 'sphere' ? null : build(shape, dims, n, e);
    const u0 = Math.min((Math.min(W, H) / 2 - 14) / fitSphere(shape, dims), (Math.min(W, H) / 2 - 14) / fitSphere(shape, grow));
    const c0 = C.P(center0);
    let u1 = u0, c1 = c0;
    if (meshNet) {
      let xa = Infinity, xb = -Infinity, ya = Infinity, yb = -Infinity;
      meshNet.faces.forEach(f => f.p.forEach(q => { const v = C.P(q); xa = Math.min(xa, v[0]); xb = Math.max(xb, v[0]); ya = Math.min(ya, v[1]); yb = Math.max(yb, v[1]); }));
      u1 = Math.min((W - 40) / (xb - xa || 1), (H - 40) / (yb - ya || 1), u0);
      c1 = [(xa + xb) / 2, (ya + yb) / 2];
    }
    unit = lerp(u0, u1, e); cx = lerp(c0[0], c1[0], e); cy = lerp(c0[1], c1[1], e);
    S = q => { const v = C.P(q); return [W / 2 + (v[0] - cx) * unit, H / 2 - (v[1] - cy) * unit, v[2]]; };

    if (shape === 'sphere') els.push(...drawSphere(r, C, S, unit, 's'));
    else if (e < 1e-3) els.push(...drawClosed(mesh, C, S, 's'));
    else els.push(...drawOpen(mesh, C, S, 's'));

    // 正方体体积：画出 1×1×1 的小格
    if (mode === 'volume' && shape === 'cube' && e < 1e-3) {
      const a = r, m = Math.floor(a + 1e-9), gl = [];
      if (m >= 1 && m <= 10) mesh.faces.forEach(f => {
        if (dot(f.n, C.d) >= 0 || f.p.length !== 4) return;
        const [p0, p1, p2, p3] = f.p;
        for (let k = 1; k < a - 1e-9; k++) {
          const s = k / a;
          [[lerp3(p0, p1, s), lerp3(p3, p2, s)], [lerp3(p0, p3, s), lerp3(p1, p2, s)]].forEach(([A, B]) => { const sa = S(A), sb = S(B); gl.push(`M${sa[0].toFixed(1)},${sa[1].toFixed(1)}L${sb[0].toFixed(1)},${sb[1].toFixed(1)}`); });
        }
      });
      if (gl.length) els.push(<path key="cgrid" d={gl.join('')} stroke={K.acc} strokeWidth="1" opacity="0.7" fill="none" />);
    }

    // 截面
    if (mode === 'section' && e < 1e-3) {
      const R = radiusOf(shape, dims, n);
      if (secKind === 'axial' && (shape === 'cone' || shape === 'cylinder')) {
        const ps = shape === 'cone' ? [[-r, 0, 0], [r, 0, 0], [0, 0, h]] : [[-r, 0, 0], [r, 0, 0], [r, 0, h], [-r, 0, h]];
        poly3(S, ps, K.blue, 0.22, K.blue, 'ax');
        if (shape === 'cone') {
          line3(S, [0, 0, 0], [0, 0, h], K.warm, 2, '6 4', 'po');
          line3(S, [r, 0, 0], [0, 0, h], K.warm, 2.4, null, 'pa');
          const dd = Math.min(r, h) * 0.14;
          poly3(S, [[dd, 0, 0], [dd, 0, dd], [0, 0, dd]], 'none', 0, K.warm, 'rt', 1.5);
          lab(S, [0, 0, h], 'P', K.ink, 0, -10); lab(S, [0, 0, 0], 'O', K.ink, -10, 16); lab(S, [r, 0, 0], 'A', K.ink, 12, 14);
        }
      } else {
        const z = sec * ht;
        const E = R * 1.35, pl = [[-E, -E, z], [E, -E, z], [E, E, z], [-E, E, z]];
        poly3(S, pl, K.blue, 0.08, K.blue, 'plane', 1);
        let ps;
        if (shape === 'sphere') { const rr = Math.sqrt(Math.max(0, r * r - (z - r) ** 2)); ps = Array.from({ length: 64 }, (_, i) => [rr * Math.cos(i * Math.PI / 32), rr * Math.sin(i * Math.PI / 32), z]); }
        else {
          const k = shape === 'cone' || shape === 'pyramid' ? 1 - z / ht : 1;
          const bs = shape === 'cylinder' || shape === 'cone' ? Array.from({ length: 64 }, (_, i) => [r * Math.cos(i * Math.PI / 32), r * Math.sin(i * Math.PI / 32)]) : regPoly(n, R);
          ps = bs.map(q => [q[0] * k, q[1] * k, z]);
        }
        poly3(S, ps, K.blue, 0.35, K.blue, 'sec', 2.2);
        if (shape === 'cone' || shape === 'pyramid') line3(S, [0, 0, 0], [0, 0, ht], K.warm, 1.6, '6 4', 'hgt');
      }
    }

    // 对角线
    if (mode === 'diagonal' && e < 1e-3) {
      if (shape === 'cube' || shape === 'prism') {
        const bt = mesh.bottom, tp = mesh.top, m = bt.length;
        if (shape === 'cube') {
          // A=前左 B=前右 C=后右 D=后左（底面），A₁… 在上面
          const A = bt[3], B = bt[0], Cc = bt[1], D = bt[2], A1 = tp[3], B1 = tp[0], C1 = tp[1], D1 = tp[2];
          const nm = [['A', A, -12, 14], ['B', B, 12, 14], ['C', Cc, 12, 4], ['D', D, -12, 4], ['A₁', A1, -14, -4], ['B₁', B1, 14, -4], ['C₁', C1, 14, -6], ['D₁', D1, -14, -6]];
          if (!pair) { line3(S, A, Cc, K.blue, 2.2, '6 4', 'fd'); line3(S, A, C1, K.warm, 2.6, null, 'bd'); }
          else {
            line3(S, A, B, K.warm, 4, null, 'p1');
            const other = pair === 'par' ? [D, Cc] : pair === 'int' ? [B, Cc] : [Cc, C1];
            line3(S, other[0], other[1], K.blue, 4, null, 'p2');
          }
          nm.forEach(([t2, q]) => lab(S, q, t2, K.ink, 'auto', 0, t2));
        } else {
          const far = m >= 4 ? Math.floor(m / 2) - 1 : 0;
          if (m >= 4) line3(S, bt[m - 1], tp[far], K.warm, 2.6, null, 'bd');
          line3(S, bt[m - 1], tp[0], K.blue, 2.2, '6 4', 'fd');
        }
      } else if (shape === 'pyramid') {
        line3(S, [0, 0, 0], [0, 0, h], K.warm, 2.2, '6 4', 'po');
        const bt = mesh.bottom, m = bt.length;
        if (m >= 4) line3(S, bt[m - 1], bt[Math.floor(m / 2) - 1], K.blue, 2, '6 4', 'bdg');
        lab(S, [0, 0, h], 'P', K.ink, 0, -10); lab(S, [0, 0, 0], 'O', K.ink, -10, 16);
      } else if (shape === 'cylinder') {
        poly3(S, [[-r, 0, 0], [r, 0, 0], [r, 0, h], [-r, 0, h]], K.blue, 0.12, K.blue, 'axs', 1.2);
        line3(S, [-r, 0, 0], [r, 0, h], K.warm, 2.6, null, 'cd');
      } else if (shape === 'cone') {
        line3(S, [0, 0, 0], [0, 0, h], K.warm, 2, '6 4', 'po');
        line3(S, [r, 0, 0], [0, 0, h], K.blue, 2.4, null, 'pa');
        line3(S, [0, 0, 0], [r, 0, 0], K.blue, 2, '6 4', 'oa');
        lab(S, [0, 0, h], 'P', K.ink, 0, -10); lab(S, [0, 0, 0], 'O', K.ink, -10, 16); lab(S, [r, 0, 0], 'A', K.ink, 12, 14);
      } else if (shape === 'sphere') {
        line3(S, [-r, 0, r], [r, 0, r], K.warm, 2.4, null, 'dia');
        els.push(<circle key="oc" cx={S([0, 0, r])[0]} cy={S([0, 0, r])[1]} r="3" fill={K.warm} />);
        lab(S, [0, 0, r], 'O', K.ink, 0, -10);
      }
    }

    // 展开后的尺寸标注
    if (meshNet && e > 0.97 && mesh.net) {
      const nl = mesh.net;
      if (nl.len && shape !== 'cube') lab(S, nl.len[0], shape === 'cylinder' ? `2πr ≈ ${fmt(2 * Math.PI * r, 1)}` : `底面周长 ${fmt(n * r, 1)}`, K.warm, 0, 18, 'nlen');
      if (nl.hgt && shape !== 'cube') lab(S, nl.hgt[0], `h = ${fmt(ht)}`, K.warm, -26, 4, 'nh');
      if (nl.l) lab(S, nl.l[0], `l = ${fmt(Math.hypot(r, h), 1)}`, K.warm, -26, 0, 'nl');
      if (nl.arc) lab(S, nl.arc[0], `弧长 2πr`, K.warm, 30, 10, 'narc');
      if (nl.ang) lab(S, nl.ang[0], `${fmt(360 * r / Math.hypot(r, h), 0)}°`, K.warm, 0, 34, 'nang');
    }
  }

  // ---------- 读数 ----------
  const l = Math.hypot(r, h);
  let main = '', note = '', note2 = '';
  const Sb = shape === 'prism' || shape === 'pyramid' ? polyArea(n, r) : 0;
  const name = shape === 'prism' ? `${CNUM[n]}棱柱` : shape === 'pyramid' ? `${CNUM[n]}棱锥` : '';
  if (mode === 'volume' && vol) {
    const total = (pour.k + pour.p) * vol.Vp, frac = total / vol.Vc, ratio = vol.Vc / vol.Vp;
    const pn = vol.pourer === 'sphere' ? '球' : vol.pourer === 'cone' ? '圆锥' : '棱锥', hn = vol.holder === 'cylinder' ? '圆柱' : '棱柱';
    if (pour.k === 0 && pour.p === 0) main = `把${pn}装满，倒进${hn}`;
    else if (pour.p > 0) main = `倒第 ${pour.k + 1} 次……`;
    else if (frac >= 1 - 1e-6) main = Math.abs(ratio - Math.round(ratio)) < 1e-6 ? `倒 ${pour.k} 次正好倒满` : `第 ${pour.k} 次倒满了，还溢出一些`;
    else main = `倒了 ${pour.k} 次，装到 ${fmt(frac * 100, 0)}%`;
    if (vol.pourer === 'sphere') { note = 'V球 = ⅔ V柱 = ⅔ × πr² × 2r = 4/3 πr³'; note2 = `r = ${fmt(r)}：V球 = ${piV(4 / 3 * r ** 3)}`; }
    else {
      const same = Math.abs(vol.pd.h - vol.hd.h) < 1e-9;
      note = same ? '等底等高：V锥 = ⅓ V柱 = ⅓Sh' : `等底不等高：V柱 ÷ V锥 = ${fmt(ratio)}，不是 3`;
      note2 = vol.pourer === 'cone' ? `V锥 = ⅓πr²h = ${piV(r * r * vol.pd.h / 3)}` : `V锥 = ⅓ × ${fmt(vol.Sb)} × ${fmt(vol.pd.h)} = ${fmt(vol.Vp)}`;
    }
  } else if (mode === 'volume' && shape === 'cube') {
    main = `V = a³ = ${fmt(r)} × ${fmt(r)} × ${fmt(r)} = ${fmt(r ** 3)}`;
    note = Number.isInteger(r) ? `一层 ${r} × ${r} = ${r * r} 个，共 ${r} 层` : '棱长 × 棱长 × 棱长';
    note2 = `表面积 = 6a² = ${fmt(6 * r * r)}`;
  } else if (mode === 'unroll' || t > 0) {
    if (t < 0.97) main = '展开中……';
    else if (shape === 'cylinder') main = `长 = 2πr ≈ ${fmt(2 * Math.PI * r)}，宽 = h = ${fmt(h)}`;
    else if (shape === 'cone') main = `扇形半径 = 母线 l = ${fmt(l)}，弧长 = 2πr = ${piS(2 * r)}`;
    else if (shape === 'prism') main = `侧面展开：长 = 底面周长 ${fmt(n * r)}，宽 = h = ${fmt(h)}`;
    else if (shape === 'pyramid') main = `侧面是 ${n} 个一样的等腰三角形`;
    else if (shape === 'cube') main = `6 个一样的正方形：S = 6a² = ${fmt(6 * r * r)}`;
    if (t < 0.5) main = '点“展开”看看';
    if (shape === 'cylinder') { note = `S侧 = 2πr × h = ${piV(2 * r * h)}`; note2 = `S表 = 2πrh + 2πr² = ${piV(2 * r * h + 2 * r * r)}`; }
    else if (shape === 'cone') { note = `圆心角 = 360° × r ÷ l = ${fmt(360 * r / l, 1)}°`; note2 = `S侧 = πrl = ${piV(r * l)}，S表 = πrl + πr² = ${piV(r * l + r * r)}`; }
    else if (shape === 'prism') { note = `S侧 = ${fmt(n * r)} × ${fmt(h)} = ${fmt(n * r * h)}`; note2 = `S表 = S侧 + 2S底 = ${fmt(n * r * h + 2 * Sb)}`; }
    else if (shape === 'pyramid') { const sl = Math.hypot(r / (2 * Math.tan(Math.PI / n)), h); note = `斜高 ${fmt(sl)}，S侧 = ${n} × ½ × ${fmt(r)} × ${fmt(sl)} = ${fmt(n * r * sl / 2)}`; note2 = `S表 = S侧 + S底 = ${fmt(n * r * sl / 2 + Sb)}`; }
    else if (shape === 'cube') note = '6 个面一样大';
  } else if (mode === 'section') {
    const z = sec * ht;
    if (secKind === 'axial' && shape === 'cone') { main = `△PAO 是直角三角形：tan∠PAO = h/r = ${fmt(h / r)}`; note = `∠PAO ≈ ${fmt(Math.atan2(h, r) / DEG, 1)}°，母线 PA = √(r² + h²) = ${fmt(l)}`; note2 = 'PO ⊥ 底面：PO 和底面里过 O 的每条直线都垂直'; }
    else if (secKind === 'axial' && shape === 'cylinder') { main = `过轴的截面：长方形 2r × h = ${fmt(2 * r)} × ${fmt(h)}`; note = '它和圆柱从正面看到的形状一样'; }
    else if (shape === 'sphere') { const dd = Math.abs(z - r), rr = Math.sqrt(Math.max(0, r * r - dd * dd)); main = `截面是圆：半径 = √(R² − d²) = ${fmt(rr)}`; note = `球心到截面的距离 d = ${fmt(dd)}`; note2 = dd < 1e-6 ? '过球心时截面最大（大圆）' : '离球心越远，截面越小'; }
    else if (shape === 'cone' || shape === 'pyramid') { const k = 1 - z / ht; main = `截面和底面形状相同，边长比 ${fmt(k)} : 1`; note = `截面积 = 底面积 × ${fmt(k)}² = 底面积 × ${fmt(k * k)}`; note2 = '离顶点越近，截面越小'; }
    else { main = '截面和底面完全一样（全等）'; note = '截面的每条边都和底面对应的边平行'; note2 = '每一层截面积都等于底面积，所以 V = Sh'; }
  } else if (mode === 'diagonal') {
    if (shape === 'cube') {
      if (!pair) { main = `体对角线 AC₁ = √3·a ≈ ${fmt(Math.sqrt(3) * r)}`; note = `面对角线 AC = √2·a ≈ ${fmt(Math.SQRT2 * r)}`; note2 = '看上去交叉的线，转一转可能是错开的'; }
      else if (pair === 'par') { main = 'AB ∥ DC：在同一个面里，不相交'; note = '转到哪个角度都不相交'; }
      else if (pair === 'int') { main = 'AB 与 BC 相交于点 B'; note = '有一个公共点'; }
      else { main = 'AB 与 CC₁ 异面：不平行，也不相交'; note = '找不到一个平面同时装下它们'; }
    } else if (shape === 'prism') {
      const R = circR(n, r);
      if (n >= 4) { const far = regPoly(n, R)[Math.floor(n / 2) - 1], b = regPoly(n, R)[n - 1]; const dd = Math.hypot(far[0] - b[0], far[1] - b[1]); main = `体对角线 = √(${fmt(dd)}² + ${fmt(h)}²) ≈ ${fmt(Math.hypot(dd, h))}`; }
      else main = '三棱柱没有体对角线';
      note = `侧面对角线 = √(${fmt(r)}² + ${fmt(h)}²) ≈ ${fmt(Math.hypot(r, h))}`;
    } else if (shape === 'pyramid') {
      const R = circR(n, r), d0 = r / (2 * Math.tan(Math.PI / n));
      main = `高 PO = ${fmt(h)}，侧棱 = √(R² + h²) ≈ ${fmt(Math.hypot(R, h))}`;
      note = `斜高 = √(${fmt(d0)}² + ${fmt(h)}²) ≈ ${fmt(Math.hypot(d0, h))}`;
    } else if (shape === 'cylinder') { main = `轴截面对角线 = √((2r)² + h²) ≈ ${fmt(Math.hypot(2 * r, h))}`; note = `底面直径 2r = ${fmt(2 * r)}，高 h = ${fmt(h)}`; }
    else if (shape === 'cone') { main = `母线 l = √(r² + h²) = ${fmt(l)}`; note = `高 PO = ${fmt(h)}，半径 OA = ${fmt(r)}`; }
    else { main = `直径 = 2r = ${fmt(2 * r)}`; note = '过球心的弦最长'; }
  } else {
    if (shape === 'cylinder') { main = '上下两个一样的圆，中间一圈曲面'; note = `r = ${fmt(r)}，h = ${fmt(h)}：V = πr²h = ${piV(r * r * h)}`; }
    else if (shape === 'cone') { main = '一个底面圆，一个尖顶，侧面是曲面'; note = `r = ${fmt(r)}，h = ${fmt(h)}，母线 l = ${fmt(l)}：V = ⅓πr²h = ${piV(r * r * h / 3)}`; }
    else if (shape === 'sphere') { main = '从哪个方向看都是圆'; note = `r = ${fmt(r)}：V = 4/3 πr³ = ${piV(4 / 3 * r ** 3)}，S = 4πr² = ${piV(4 * r * r)}`; }
    else if (shape === 'prism') { main = `${name}：${n + 2} 个面，${3 * n} 条棱，${2 * n} 个顶点`; note = `V = S底 × h = ${fmt(Sb)} × ${fmt(h)} = ${fmt(Sb * h)}`; }
    else if (shape === 'pyramid') { main = `${name}：${n + 1} 个面，${2 * n} 条棱，${n + 1} 个顶点`; note = `V = ⅓ S底 × h = ⅓ × ${fmt(Sb)} × ${fmt(h)} = ${fmt(Sb * h / 3)}`; }
    else { main = '6 个面一样大，12 条棱一样长'; note = `a = ${fmt(r)}：V = a³ = ${fmt(r ** 3)}，S = 6a² = ${fmt(6 * r * r)}`; }
    if (show.includes('unroll')) { note2 = main; main = shape === 'sphere' ? main : '转一转，再点“展开”'; }
  }
  if (!note2 && mode !== 'volume' && t === 0) note2 = '拖动图形可以转着看';

  // ---------- 控件 ----------
  const sliders = [];
  const rl = shape === 'cube' ? '棱长' : shape === 'prism' || shape === 'pyramid' ? '底边' : 'r';
  const reset = () => { if (mode === 'volume') { cancelAnimationFrame(raf.current); busy.current = false; } setPour({ k: 0, p: 0 }); };
  sliders.push(<Slider key="r" label={rl} value={r} min={0.5} max={rMax} step={0.5} onChange={v => { setR(v); reset(); }} />);
  if (shape !== 'cube' && shape !== 'sphere') {
    if (mode === 'volume') {
      const isPour = shape === 'cone' || shape === 'pyramid';
      sliders.push(<Slider key="h" label={isPour ? '锥高' : '柱高'} value={h} min={0.5} max={hMax} step={0.5} onChange={v => { setH(v); reset(); }} />);
      sliders.push(<Slider key="h2" label={isPour ? '柱高' : '锥高'} value={H2} min={0.5} max={hMax} step={0.5} onChange={v => { setH2(v); reset(); }} />);
    } else sliders.push(<Slider key="h" label="h" value={h} min={0.5} max={hMax} step={0.5} onChange={setH} />);
  }
  if (mode === 'section' && !(secKind === 'axial' && (shape === 'cone' || shape === 'cylinder'))) sliders.push(<Slider key="sec" label="截面" value={sec} min={0.05} max={0.95} step={0.05} onChange={setSec} show={v => fmt(v * ht, 1)} />);

  const vf = vol ? (pour.k * vol.Vp) / vol.Vc : 0;
  const unrolled = t > 0.5;
  return (
    <Frame>
      <Svg w={W} h={H} svgRef={svgRef} onPointerDown={onDown} onPointerMove={onMoveP} onPointerUp={onUp} onPointerCancel={onUp} style={{ cursor: 'grab' }}>
        <rect x="0" y="0" width={W} height={H} fill="transparent" />
        {els}
        {labels}
      </Svg>
      <Readout>{main}</Readout>
      {note && <Note>{note}</Note>}
      {note2 && <Note>{note2}</Note>}
      {sphereUnroll && <Note>球面不能展开成平面</Note>}
      {sliders}
      <Row>
        {show.includes('unroll') && <Btn on={unrolled} onClick={() => { if (busy.current) return; if (mode !== 'unroll') { setPour({ k: 0, p: 0 }); setPair(null); setMode('unroll'); } unroll(); }}>{unrolled ? '合上' : '展开'}</Btn>}
        {show.includes('volume') && <Btn on={mode === 'volume'} onClick={() => setModeTo('volume')}>体积</Btn>}
        {show.includes('section') && <Btn on={mode === 'section'} onClick={() => setModeTo('section')}>截面</Btn>}
        {show.includes('diagonal') && <Btn on={mode === 'diagonal'} onClick={() => setModeTo('diagonal')}>{shape === 'cube' ? '对角线和棱' : shape === 'cone' ? '高和母线' : shape === 'sphere' ? '直径' : '对角线'}</Btn>}
        {(shape === 'prism' || shape === 'pyramid') && [3, 4, 5, 6].map(k => <Btn key={k} on={nS === k} onClick={() => { setNS(k); reset(); }}>{CNUM[k]}棱</Btn>)}
      </Row>
      {mode === 'volume' && vol && (
        <Row>
          <Btn onClick={pourOnce}>{vf >= 1 - 1e-6 ? '倒满了' : '倒一次'}</Btn>
          <Btn onClick={() => { cancelAnimationFrame(raf.current); busy.current = false; setPour({ k: 0, p: 0 }); }}>倒空</Btn>
        </Row>
      )}
      {mode === 'section' && (shape === 'cone' || shape === 'cylinder') && (
        <Row>
          <Btn on={secKind === 'axial'} onClick={() => setSecKind('axial')}>过轴竖切</Btn>
          <Btn on={secKind === 'flat'} onClick={() => setSecKind('flat')}>平行底面横切</Btn>
        </Row>
      )}
      {mode === 'diagonal' && shape === 'cube' && (
        <Row>
          <Btn on={pair === 'par'} onClick={() => setPair(q => (q === 'par' ? null : 'par'))}>平行</Btn>
          <Btn on={pair === 'int'} onClick={() => setPair(q => (q === 'int' ? null : 'int'))}>相交</Btn>
          <Btn on={pair === 'skew'} onClick={() => setPair(q => (q === 'skew' ? null : 'skew'))}>异面</Btn>
        </Row>
      )}
    </Frame>
  );
}
