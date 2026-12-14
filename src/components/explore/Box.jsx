'use client';
// 长方体 / 正方体：体积（小正方体一层层摞、一片片排）、表面积（6 个面摊开成 3 对）、展开图（沿棱剪开摊平）。
// 参数：l(4) w(3) h(2)，mode："volume"/"surface"/"net"。拖动空白处可以转动长方体。
import { useCallback, useRef, useState } from 'react';
import { Frame, Svg, Readout, Note, Row, Btn, Slider, useDrag, K, num, clamp } from './common';
import { useTween } from './Area';

const W = 340, H = 260, R = Math.PI / 180;
const AZ0 = -32, EL0 = 26;
const PAIR = [[K.soft, K.acc], [K.warmSoft, K.warm], [K.blueSoft, K.blue]];
const ease = k => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
const f1 = v => v.toFixed(1);

// 正交投影：x 向右，y 向后，z 向上。返回 [屏幕x, 屏幕向上, 深度(越大越远)]
function makeProj(azDeg, elDeg) {
  const ca = Math.cos(azDeg * R), sa = Math.sin(azDeg * R), se = Math.sin(elDeg * R), ce = Math.cos(elDeg * R);
  return ([x, y, z]) => { const x1 = x * ca - y * sa, y1 = x * sa + y * ca; return [x1, y1 * se + z * ce, y1 * ce - z * se]; };
}
function bbox(points, pr) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const q of points) { const [x, y] = pr(q); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return { x0, x1, y0, y1, w: x1 - x0, h: y1 - y0 };
}
const corners = (l, w, h) => { const c = []; for (const x of [0, l]) for (const y of [0, w]) for (const z of [0, h]) c.push([x, y, z]); return c; };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

// 6 个面：原点 O、两条边向量 U(nu 格)、V(nv 格)。phi=0 是折好的长方体，phi=90 是摊平的展开图（下面在中间，上面接在后面上）
function faces(l, w, h, phiDeg) {
  const s = Math.sin(phiDeg * R), c = Math.cos(phiDeg * R);
  const tA = (2 * phiDeg - 90) * R, dir = [0, Math.sin(tA), Math.cos(tA)];
  return [
    { n: '上', k: 0, a: l, b: w, O: [0, w + h * s, h * c], U: [l, 0, 0], V: [dir[0] * w, dir[1] * w, dir[2] * w], nu: l, nv: w },
    { n: '下', k: 0, a: l, b: w, O: [0, 0, 0], U: [l, 0, 0], V: [0, w, 0], nu: l, nv: w },
    { n: '前', k: 1, a: l, b: h, O: [0, 0, 0], U: [l, 0, 0], V: [0, -h * s, h * c], nu: l, nv: h },
    { n: '后', k: 1, a: l, b: h, O: [0, w, 0], U: [l, 0, 0], V: [0, h * s, h * c], nu: l, nv: h },
    { n: '左', k: 2, a: w, b: h, O: [0, 0, 0], U: [0, w, 0], V: [-h * s, 0, h * c], nu: w, nv: h },
    { n: '右', k: 2, a: w, b: h, O: [l, 0, 0], U: [0, w, 0], V: [h * s, 0, h * c], nu: w, nv: h },
  ];
}
const quad = f => [f.O, add(f.O, f.U), add(add(f.O, f.U), f.V), add(f.O, f.V)];

export default function Box({ p }) {
  const q = p && typeof p === 'object' ? p : {};
  const mode = ['volume', 'surface', 'net'].includes(q.mode) ? q.mode : 'volume';
  const l0 = clamp(Math.round(num(q.l, 4)), 1, 12), w0 = clamp(Math.round(num(q.w, 3)), 1, 12), h0 = clamp(Math.round(num(q.h, 2)), 1, 12);
  const maxD = clamp(Math.max(10, l0, w0, h0), 1, 12);
  const [l, setL] = useState(l0), [w, setW] = useState(w0), [h, setH] = useState(h0);
  const [view, setView] = useState({ az: AZ0, el: EL0 });
  const [vm, setVm] = useState('plain'); // 体积：plain / layer / slice
  const { t, go } = useTween(0);

  const svgRef = useRef(null);
  const viewRef = useRef(view); viewRef.current = view;
  const rot = useRef(null);
  const onMove = useCallback((id, pt) => {
    if (!rot.current) { rot.current = { x: pt.x, y: pt.y, ...viewRef.current }; return; }
    const r0 = rot.current;
    setView({ az: clamp(r0.az - (pt.x - r0.x) * 0.5, -80, -10), el: clamp(r0.el + (pt.y - r0.y) * 0.4, 10, 65) });
  }, []);
  const drag = useDrag(svgRef, onMove);
  const startRot = e => { rot.current = null; drag('rot')(e); };

  // 视角：展开图展开时转到正上方看
  const tn = mode === 'net' ? t : 0;
  const az = view.az * (1 - tn), el = view.el + (90 - view.el) * tn;
  const pr = makeProj(az, el);
  const pr0 = makeProj(AZ0, EL0);

  // 单位长度：只随长宽高变，不随转动变
  let u;
  if (mode === 'net') {
    const b = bbox(corners(l, w, h), pr0);
    u = Math.min(28, 316 / Math.max(b.w, l + 2 * h), 236 / Math.max(b.h, 2 * w + 2 * h));
  } else {
    const b = bbox(corners(l, w, h), pr0);
    u = Math.min(30, 290 / b.w, 200 / b.h);
  }

  const els = [];
  let labels = null;

  if (mode === 'volume') {
    const Lx = vm === 'slice' ? clamp(Math.floor(t * l) + 1, 1, l) : l;
    const Hz = vm === 'layer' ? clamp(Math.floor(t * h) + 1, 1, h) : h;
    const b = bbox(corners(l, w, h), pr);
    const ox = W / 2 - u * (b.x0 + b.x1) / 2, oy = H / 2 + 6 + u * (b.y0 + b.y1) / 2;
    const S = P => { const [x, y] = pr(P); return [ox + u * x, oy - u * y]; };
    const poly = (arr, key, fill, stroke, op = 1) => <polygon key={key} points={arr.map(S).map(v => f1(v[0]) + ',' + f1(v[1])).join(' ')} fill={fill} fillOpacity={op} stroke={stroke} strokeWidth="0.9" strokeLinejoin="round" />;
    const col = (i, k) => (vm === 'layer' ? PAIR[k % 2 === 0 ? 0 : 2] : vm === 'slice' ? PAIR[i % 2 === 0 ? 0 : 2] : PAIR[0]);
    // 整个长方体的虚线框
    if (Lx < l || Hz < h) {
      const E = [[[0, 0, 0], [l, 0, 0]], [[0, w, 0], [l, w, 0]], [[0, 0, h], [l, 0, h]], [[0, w, h], [l, w, h]], [[0, 0, 0], [0, w, 0]], [[l, 0, 0], [l, w, 0]], [[0, 0, h], [0, w, h]], [[l, 0, h], [l, w, h]], [[0, 0, 0], [0, 0, h]], [[l, 0, 0], [l, 0, h]], [[0, w, 0], [0, w, h]], [[l, w, 0], [l, w, h]]];
      E.forEach((e, i) => { const [a, c] = [S(e[0]), S(e[1])]; els.push(<line key={'g' + i} x1={a[0]} y1={a[1]} x2={c[0]} y2={c[1]} stroke={K.mute} strokeDasharray="4 4" />); });
    }
    for (let i = 0; i < Lx; i++) for (let k = 0; k < Hz; k++) { const [f, s] = col(i, k); els.push(poly([[i, 0, k], [i + 1, 0, k], [i + 1, 0, k + 1], [i, 0, k + 1]], `f${i}-${k}`, f, s)); }
    for (let j = 0; j < w; j++) for (let k = 0; k < Hz; k++) { const [f, s] = col(Lx - 1, k); els.push(poly([[Lx, j, k], [Lx, j + 1, k], [Lx, j + 1, k + 1], [Lx, j, k + 1]], `r${j}-${k}`, f, s, 0.8)); }
    for (let i = 0; i < Lx; i++) for (let j = 0; j < w; j++) { const [f, s] = col(i, Hz - 1); els.push(poly([[i, j, Hz], [i + 1, j, Hz], [i + 1, j + 1, Hz], [i, j + 1, Hz]], `t${i}-${j}`, f, s, 0.55)); }
    const A = S([l / 2, 0, 0]), B = S([l, w / 2, 0]), C = S([0, 0, h / 2]);
    labels = (
      <g fontSize="14" fill={K.ink}>
        <text x={A[0]} y={A[1] + 20} textAnchor="middle">长 {l}</text>
        <text x={B[0] + 8} y={B[1] + 16} textAnchor="start">宽 {w}</text>
        <text x={C[0] - 8} y={C[1] + 5} textAnchor="end">高 {h}</text>
      </g>
    );
  } else if (mode === 'surface') {
    const F = faces(l, w, h, 0);
    const b = bbox(corners(l, w, h), pr);
    const ox = W / 2 - u * (b.x0 + b.x1) / 2, oy = H / 2 + 6 + u * (b.y0 + b.y1) / 2;
    const S = P => { const [x, y] = pr(P); return [ox + u * x, oy - u * y]; };
    // 摊开后的位置：上下 / 前后 / 左右 三行
    const gx = 16, gy = 14;
    const u2 = Math.min(26, (W - 24 - gx) / (2 * Math.max(l, w)), (H - 20 - 2 * gy) / (w + 2 * h));
    const rows = [w, h, h], tot = (w + 2 * h) * u2 + 2 * gy;
    const slot = i => {
      const r = Math.floor(i / 2), side = i % 2, f = F[i];
      const top = (H - tot) / 2 + rows.slice(0, r).reduce((m, v) => m + v * u2 + gy, 0);
      const rw = f.a * u2, rh = f.b * u2, x0 = W / 2 + (side ? gx / 2 : -gx / 2 - rw);
      return [[x0, top + rh], [x0 + rw, top + rh], [x0 + rw, top], [x0, top]];
    };
    const order = F.map((f, i) => ({ f, i, d: pr(add(add(f.O, f.U, 0.5), f.V, 0.5))[2] })).sort((a, c) => c.d - a.d);
    for (const { f, i } of order) {
      const e = ease(clamp((t - i * 0.08) / 0.6, 0, 1));
      const from = quad(f).map(S), to = slot(i);
      const P4 = from.map((v, j) => [v[0] + (to[j][0] - v[0]) * e, v[1] + (to[j][1] - v[1]) * e]);
      const [fill, stroke] = PAIR[f.k];
      els.push(<polygon key={i} points={P4.map(v => f1(v[0]) + ',' + f1(v[1])).join(' ')} fill={fill} stroke={stroke} strokeWidth="1.8" strokeLinejoin="round" />);
      if (e > 0.98) {
        const cx = (to[0][0] + to[1][0]) / 2, cy = (to[0][1] + to[2][1]) / 2;
        els.push(<text key={'l' + i} x={cx} y={cy + 4} fontSize="12" fill={K.ink} textAnchor="middle">{`${f.n} ${f.a}×${f.b}=${f.a * f.b}`}</text>);
      } else if (t < 0.01 && (i === 0 || i === 2 || i === 5)) {
        const c = S(add(add(f.O, f.U, 0.5), f.V, 0.5));
        els.push(<text key={'l' + i} x={c[0]} y={c[1] + 5} fontSize="14" fill={K.ink} textAnchor="middle" fontWeight="600">{f.n}</text>);
      }
    }
    if (t < 0.01) {
      const A = S([l / 2, 0, 0]), B = S([l, w / 2, 0]), C = S([0, 0, h / 2]);
      labels = (
        <g fontSize="14" fill={K.ink}>
          <text x={A[0]} y={A[1] + 20} textAnchor="middle">长 {l}</text>
          <text x={B[0] + 8} y={B[1] + 16} textAnchor="start">宽 {w}</text>
          <text x={C[0] - 8} y={C[1] + 5} textAnchor="end">高 {h}</text>
        </g>
      );
    }
  } else {
    const F = faces(l, w, h, 90 * t);
    const all = F.flatMap(quad);
    const b = bbox(all, pr);
    const ox = W / 2 - u * (b.x0 + b.x1) / 2, oy = H / 2 + u * (b.y0 + b.y1) / 2;
    const S = P => { const [x, y] = pr(P); return [ox + u * x, oy - u * y]; };
    const order = F.map((f, i) => ({ f, i, d: pr(add(add(f.O, f.U, 0.5), f.V, 0.5))[2] })).sort((a, c) => c.d - a.d);
    for (const { f, i } of order) {
      const [fill, stroke] = PAIR[f.k];
      const g = [];
      for (let a = 0; a < f.nu; a++) for (let c = 0; c < f.nv; c++) {
        const P0 = add(add(f.O, f.U, a / f.nu), f.V, c / f.nv);
        const cell = [P0, add(P0, f.U, 1 / f.nu), add(add(P0, f.U, 1 / f.nu), f.V, 1 / f.nv), add(P0, f.V, 1 / f.nv)].map(S);
        g.push(<polygon key={a + '-' + c} points={cell.map(v => f1(v[0]) + ',' + f1(v[1])).join(' ')} fill={fill} fillOpacity="0.92" stroke={stroke} strokeOpacity="0.35" strokeWidth="0.8" />);
      }
      const out = quad(f).map(S);
      g.push(<polygon key="o" points={out.map(v => f1(v[0]) + ',' + f1(v[1])).join(' ')} fill="none" stroke={stroke} strokeWidth="2" strokeLinejoin="round" />);
      if (t > 0.9) { const c = S(add(add(f.O, f.U, 0.5), f.V, 0.5)); g.push(<text key="t" x={c[0]} y={c[1] + 4} fontSize="12" fontWeight="600" fill={K.ink} textAnchor="middle">{`${f.n} ${f.a}×${f.b}`}</text>); }
      els.push(<g key={i}>{g}</g>);
    }
  }

  const S6 = 2 * (l * w + l * h + w * h);
  let main, note;
  if (mode === 'volume') {
    if (vm === 'layer') { const k = clamp(Math.floor(t * h) + 1, 1, h); main = `一层 ${l * w} 个 × ${k} 层 = ${l * w * k}`; note = `一层 = 长 × 宽 = ${l} × ${w} = ${l * w}（底面积）`; }
    else if (vm === 'slice') { const k = clamp(Math.floor(t * l) + 1, 1, l); main = `一片 ${w * h} 个 × ${k} 片 = ${w * h * k}`; note = `一片 = 宽 × 高 = ${w} × ${h} = ${w * h}`; }
    else { main = `体积 = ${l} × ${w} × ${h} = ${l * w * h}`; note = l === w && w === h ? `正方体：棱长 × 棱长 × 棱长，一共 ${l * w * h} 个小正方体` : `长 × 宽 × 高：一共 ${l * w * h} 个小正方体`; }
  } else if (mode === 'surface') {
    main = `表面积 = (${l * w} + ${l * h} + ${w * h}) × 2 = ${S6}`;
    note = `上下 ${l}×${w}，前后 ${l}×${h}，左右 ${w}×${h}，每种 2 个`;
  } else {
    main = `6 个面：(${l * w} + ${l * h} + ${w * h}) × 2 = ${S6}`;
    note = l === w && w === h ? `正方体：6 个面一样大，12 条棱一样长，棱长和 = ${l} × 12 = ${12 * l}`
      : `相对的两个面一样大，展开后不挨着；棱长和 = (${l} + ${w} + ${h}) × 4 = ${4 * (l + w + h)}`;
  }

  const play = m => { setVm(m); go(1, Math.max(1200, (m === 'layer' ? h : l) * 450), true, 0); };
  return (
    <Frame>
      <Svg w={W} h={H} svgRef={svgRef}>
        <rect x="0" y="0" width={W} height={H} fill="transparent" onPointerDown={startRot} style={{ cursor: 'grab', touchAction: 'none' }} />
        <g style={{ pointerEvents: 'none' }}>{els}{labels}</g>
      </Svg>
      <Readout>{main}</Readout>
      <Note>{note}</Note>
      <Row>
        {mode === 'volume' && <Btn on={vm === 'layer'} onClick={() => play('layer')}>一层一层摞</Btn>}
        {mode === 'volume' && <Btn on={vm === 'slice'} onClick={() => play('slice')}>一片一片排</Btn>}
        {mode === 'surface' && <Btn on={t > 0.5} onClick={() => go(t > 0.5 ? 0 : 1, 2200)}>{t > 0.5 ? '合起来' : '摊开 6 个面'}</Btn>}
        {mode === 'net' && <Btn on={t > 0.5} onClick={() => go(t > 0.5 ? 0 : 1, 2400)}>{t > 0.5 ? '折回去' : '展开'}</Btn>}
        {mode !== 'net' && (view.az !== AZ0 || view.el !== EL0) && <Btn onClick={() => setView({ az: AZ0, el: EL0 })}>摆正</Btn>}
      </Row>
      <Slider label="长" value={l} min={1} max={maxD} onChange={v => setL(clamp(Math.round(v), 1, maxD))} />
      <Slider label="宽" value={w} min={1} max={maxD} onChange={v => setW(clamp(Math.round(v), 1, maxD))} />
      <Slider label="高" value={h} min={1} max={maxD} onChange={v => setH(clamp(Math.round(v), 1, maxD))} />
    </Frame>
  );
}
