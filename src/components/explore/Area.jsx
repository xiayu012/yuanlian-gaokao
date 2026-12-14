'use client';
// 面积公式推导（剪拼）。shape：rect 长方形（铺方格）、para 平行四边形（沿高剪下三角形平移）、
// tri 三角形（两个一样的拼成平行四边形）、trap 梯形（两个一样的倒过来拼成平行四边形）、circle 圆（切成扇形拼成近似长方形）。
// 参数：a(6) b(4) h(3) r(3)。rect：a 长 b 宽；para/tri：a 底 h 高；trap：a 上底 b 下底 h 高；circle：r 半径。
import { useCallback, useEffect, useRef, useState } from 'react';
import { Frame, Svg, Readout, Note, Row, Btn, Slider, Handle, useDrag, K, num, clamp, fmt } from './common';

const W = 340;
const ease = k => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);

// 动画进度 t（0~1）。go(目标, 每走完 0→1 用的毫秒, 是否匀速)；可随时打断、重播。
export function useTween(init = 0) {
  const [t, setT] = useState(init);
  const tr = useRef(init), raf = useRef(0);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  const set = useCallback(v => { cancelAnimationFrame(raf.current); tr.current = v; setT(v); }, []);
  const go = useCallback((to, ms = 1400, linear = false, from) => {
    cancelAnimationFrame(raf.current);
    const a = from === undefined ? tr.current : from;
    const dist = Math.abs(to - a);
    tr.current = a; setT(a);
    if (dist < 1e-6) return;
    const dur = Math.max(60, ms * dist);
    let t0 = null;
    const step = now => {
      if (t0 === null) t0 = now;
      const k = Math.min(1, (now - t0) / dur);
      const v = a + (to - a) * (linear ? k : ease(k));
      tr.current = v; setT(v);
      if (k < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  }, []);
  return { t, go, set };
}

const pts = arr => arr.map(q => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(' ');

// ---------- 圆：切成 n 个扇形，一正一反拼成近似长方形（Circle 的 "sectors" 也用它） ----------
export function SectorMorph({ cx, cy, R, n, t, labels = true }) {
  const al = (2 * Math.PI) / n, half = n / 2, s = R * al;
  const wd = Math.PI * R + s / 2, x0 = cx - wd / 2, yT = cy - R / 2, yB = cy + R / 2;
  const c = Math.cos(al / 2) * R, si = Math.sin(al / 2) * R;
  const d = `M0 0L${c.toFixed(2)} ${(-si).toFixed(2)}A${R.toFixed(2)} ${R.toFixed(2)} 0 0 1 ${c.toFixed(2)} ${si.toFixed(2)}Z`;
  const out = [];
  for (let k = 0; k < n; k++) {
    const rho = ((k + 0.5) * 360) / n; // 屏幕上的方向（顺时针为正）
    let tx, ty, tr, up;
    if (k >= half) { const j = k - half; tx = x0 + (j + 1) * s; ty = yB; tr = 270; up = true; } // 弧在上，尖朝下
    else { const j = half - 1 - k; tx = x0 + j * s + s / 2; ty = yT; tr = 90; up = false; } // 弧在下，尖朝上
    const x = cx + (tx - cx) * t, y = cy + (ty - cy) * t, rot = rho + (tr - rho) * t;
    out.push(<path key={k} d={d} transform={`translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${rot.toFixed(2)})`}
      fill={up ? K.soft : K.warmSoft} stroke={up ? K.acc : K.warm} strokeWidth="1" strokeLinejoin="round" />);
  }
  return (
    <g>
      {out}
      {t < 0.02 && <circle cx={cx} cy={cy} r={R} fill="none" stroke={K.ink} strokeWidth="1.5" />}
      {t < 0.02 && <circle cx={cx} cy={cy} r={2.5} fill={K.ink} />}
      {labels && t > 0.97 && (
        <g fontSize="13" fill={K.ink}>
          <line x1={x0 + s / 2} x2={x0 + wd} y1={yT - 12} y2={yT - 12} stroke={K.acc} strokeWidth="1.5" />
          <line x1={x0 + s / 2} x2={x0 + s / 2} y1={yT - 17} y2={yT - 7} stroke={K.acc} strokeWidth="1.5" />
          <line x1={x0 + wd} x2={x0 + wd} y1={yT - 17} y2={yT - 7} stroke={K.acc} strokeWidth="1.5" />
          <text x={x0 + s / 4 + wd / 2} y={yT - 18} textAnchor="middle" fill={K.acc} fontWeight="600">长 ≈ 半个周长 = πr</text>
          <line x1={x0 - 10} x2={x0 - 10} y1={yT} y2={yB} stroke={K.warm} strokeWidth="1.5" />
          <text x={x0 - 14} y={cy + 5} textAnchor="end" fill={K.warm} fontWeight="600">r</text>
        </g>
      )}
    </g>
  );
}

// 圆的剪拼（不带 Frame，Circle 里也能直接用）
export function CircleCut({ r0 = 3 }) {
  const R0 = clamp(num(r0, 3), 0.5, 50);
  const step = R0 >= 2 ? 0.5 : 0.1;
  const rmin = Math.max(step, Math.round(R0 / 3 / step) * step), rmax = Math.max(rmin + step, Math.round((2 * R0) / step) * step);
  const [r, setR] = useState(() => clamp(Math.round(R0 / step) * step, rmin, rmax));
  const [n, setN] = useState(16);
  const { t, go } = useTween(0);
  const u = Math.min(318 / (1.125 * Math.PI * rmax), 210 / (2 * rmax));
  const H = Math.round(2 * rmax * u + 44);
  const R = r * u, cx = W / 2, cy = H / 2 + 6;
  const pr = 3.14 * r, area = 3.14 * r * r;
  const done = t > 0.97;
  return (
    <>
      <Svg w={W} h={H}><SectorMorph cx={cx} cy={cy} R={R} n={n} t={t} /></Svg>
      <Readout>{done ? `S ≈ πr × r = ${fmt(pr)} × ${fmt(r)} = ${fmt(area)}` : `S = πr² ≈ 3.14 × ${fmt(r)} × ${fmt(r)} = ${fmt(area)}`}</Readout>
      <Note>{done ? `长 ≈ πr = ${fmt(pr)}，宽 = r = ${fmt(r)}；切得越细，越像长方形` : `切成 ${n} 份，一正一反拼起来`}</Note>
      <Row>
        <Btn on={t > 0.5} onClick={() => go(t > 0.5 ? 0 : 1, 1600)}>{t > 0.5 ? '还原' : '剪拼'}</Btn>
        {[8, 16, 32].map(k => <Btn key={k} on={n === k} onClick={() => setN(k)}>{k} 份</Btn>)}
      </Row>
      <Slider label="r" value={r} min={rmin} max={rmax} step={step} onChange={v => setR(clamp(v, rmin, rmax))} />
    </>
  );
}

// ---------- 长方形：铺方格 ----------
function RectArea({ p }) {
  const a0 = clamp(Math.round(num(p.a, 6)), 1, 20), b0 = clamp(Math.round(num(p.b, 4)), 1, 15);
  const maxA = clamp(Math.max(10, a0 + 3), 1, 20), maxB = clamp(Math.max(6, b0 + 2), 1, 15);
  const u = Math.min(30, 296 / maxA, 200 / maxB);
  const XL = (W - maxA * u) / 2, YT = 26, H = Math.round(YT + maxB * u + 34);
  const [a, setA] = useState(a0), [b, setB] = useState(b0);
  const { t, go, set } = useTween(1);
  const svgRef = useRef(null);
  const onMove = useCallback((id, q) => {
    setA(clamp(Math.round((q.x - XL) / u), 1, maxA));
    setB(clamp(Math.round((q.y - YT) / u), 1, maxB));
  }, [XL, u, maxA, maxB]);
  const drag = useDrag(svgRef, onMove);
  const total = a * b, shown = t >= 1 ? total : Math.floor(t * total + 1e-9);
  const cells = [];
  for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) {
    const k = j * a + i, on = k < shown;
    cells.push(<rect key={k} x={XL + i * u + 1} y={YT + j * u + 1} width={u - 2} height={u - 2} rx="2"
      fill={on ? K.soft : '#fff'} stroke={on ? K.acc2 : K.line} strokeWidth="1" />);
  }
  const grid = [];
  for (let i = 0; i <= maxA; i++) grid.push(<line key={'v' + i} x1={XL + i * u} x2={XL + i * u} y1={YT} y2={YT + maxB * u} stroke={K.grid} />);
  for (let j = 0; j <= maxB; j++) grid.push(<line key={'h' + j} y1={YT + j * u} y2={YT + j * u} x1={XL} x2={XL + maxA * u} stroke={K.grid} />);
  const playing = t < 1;
  return (
    <>
      <Svg w={W} h={H} svgRef={svgRef}>
        {grid}
        {cells}
        <rect x={XL} y={YT} width={a * u} height={b * u} fill="none" stroke={K.acc} strokeWidth="2.5" />
        <text x={XL + (a * u) / 2} y={YT - 8} fontSize="14" fill={K.ink} textAnchor="middle">长 {a}</text>
        <text x={XL - 6} y={YT + (b * u) / 2 + 5} fontSize="14" fill={K.ink} textAnchor="end">宽 {b}</text>
        <Handle x={XL + a * u} y={YT + b * u} onPointerDown={drag('c')} />
      </Svg>
      <Readout>{playing ? `铺了 ${shown} 个` : `面积 = 长 × 宽 = ${a} × ${b} = ${total}`}</Readout>
      <Note>{`每行 ${a} 个，${b} 行；周长 = (${a} + ${b}) × 2 = ${2 * (a + b)}`}</Note>
      <Row>
        <Btn on={playing} onClick={() => go(1, Math.min(6000, total * 120), true, 0)}>一格一格铺</Btn>
        {playing && <Btn onClick={() => set(1)}>铺满</Btn>}
      </Row>
      <Slider label="长" value={a} min={1} max={maxA} onChange={v => setA(clamp(Math.round(v), 1, maxA))} />
      <Slider label="宽" value={b} min={1} max={maxB} onChange={v => setB(clamp(Math.round(v), 1, maxB))} />
    </>
  );
}

// ---------- 平行四边形 / 三角形 / 梯形 ----------
function PolyArea({ shape, p }) {
  const trap = shape === 'trap', tri = shape === 'tri', para = shape === 'para';
  const [a, setA] = useState(() => clamp(Math.round(num(p.a, 6)), trap ? 0 : 1, 14));
  const [b, setB] = useState(() => clamp(Math.round(num(p.b, 4)), 1, 14));
  const [h, setH] = useState(() => clamp(Math.round(num(p.h, 3)), 1, 10));
  const range = (a, b) => (para ? [0, a] : tri ? [-2, a + 2] : [-2, Math.max(b - a, 0) + 2]);
  const [sRaw, setS] = useState(() => {
    const A = clamp(Math.round(num(p.a, 6)), trap ? 0 : 1, 14), B = clamp(Math.round(num(p.b, 4)), 1, 14);
    const s = para ? Math.min(2, Math.max(1, Math.round(A / 3))) : tri ? Math.round(A / 3) : Math.round((B - A) / 2);
    const [lo, hi] = range(A, B); return clamp(s, lo, hi);
  });
  const [lo, hi] = range(a, b);
  const s = clamp(sRaw, lo, hi);
  const { t, go } = useTween(0);

  const ext0 = Math.min(0, lo), ext1 = para ? 2 * a : tri ? Math.max(a, 2 * a + 2) : a + b + Math.max(0, hi);
  const H = 250, baseY = H - 38;
  const u = Math.min(30, 316 / Math.max(1, ext1 - ext0), 168 / h);
  const ox = (W - (ext1 - ext0) * u) / 2 - ext0 * u;
  const X = x => ox + x * u, Y = y => baseY - y * u, P = q => [X(q[0]), Y(q[1])];

  const svgRef = useRef(null);
  const geo = useRef({}); geo.current = { ox, u, lo, hi };
  const onMove = useCallback((id, q) => {
    const g = geo.current; setS(clamp(Math.round((q.x - g.ox) / g.u), g.lo, g.hi));
  }, []);
  const drag = useDrag(svgRef, onMove);

  // 背景方格
  const grid = [];
  const gx0 = Math.ceil((8 - ox) / u), gx1 = Math.floor((W - 8 - ox) / u), gy1 = Math.floor((baseY - 14) / u);
  for (let i = gx0; i <= gx1; i++) grid.push(<line key={'v' + i} x1={X(i)} x2={X(i)} y1={Y(0)} y2={Y(gy1)} stroke={K.grid} />);
  for (let j = 0; j <= gy1; j++) grid.push(<line key={'h' + j} x1={X(gx0)} x2={X(gx1)} y1={Y(j)} y2={Y(j)} stroke={K.grid} />);

  const poly = para ? [[0, 0], [a, 0], [a + s, h], [s, h]] : tri ? [[0, 0], [a, 0], [s, h]] : [[0, 0], [b, 0], [s + a, h], [s, h]];
  const done = t > 0.97;
  let pieces;
  if (para) {
    const dx = a * t;
    const cut = [[0, 0], [s, 0], [s, h]].map(q => P([q[0] + dx, q[1]]));
    const rest = [[s, 0], [a, 0], [a + s, h], [s, h]].map(P);
    pieces = (
      <g>
        <polygon points={pts(rest)} fill={K.soft} stroke={K.acc} strokeWidth="2" strokeLinejoin="round" />
        {s > 0 && <polygon points={pts(cut)} fill={K.warmSoft} stroke={K.warm} strokeWidth="2" strokeLinejoin="round" />}
        {done && <rect x={X(s)} y={Y(h)} width={a * u} height={h * u} fill="none" stroke={K.acc} strokeWidth="2.5" />}
      </g>
    );
  } else {
    const M = tri ? [(a + s) / 2, h / 2] : [(b + s + a) / 2, h / 2];
    const G = poly.reduce((m, q) => [m[0] + q[0] / poly.length, m[1] + q[1] / poly.length], [0, 0]);
    const G2 = [2 * M[0] - G[0], 2 * M[1] - G[1]];
    const th = Math.PI * t, c = Math.cos(th), sn = Math.sin(th);
    const Gt = [G[0] + (G2[0] - G[0]) * t, G[1] + (G2[1] - G[1]) * t];
    const copy = poly.map(q => { const vx = q[0] - G[0], vy = q[1] - G[1]; return P([Gt[0] + c * vx - sn * vy, Gt[1] + sn * vx + c * vy]); });
    const base = tri ? a : a + b;
    pieces = (
      <g>
        <polygon points={pts(poly.map(P))} fill={K.soft} stroke={K.acc} strokeWidth="2" strokeLinejoin="round" />
        {t > 0.001 && <polygon points={pts(copy)} fill={K.warmSoft} fillOpacity={Math.min(1, t * 6)} stroke={K.warm} strokeOpacity={Math.min(1, t * 6)} strokeWidth="2" strokeLinejoin="round" />}
        {done && <polygon points={pts([[0, 0], [base, 0], [base + s, h], [s, h]].map(P))} fill="none" stroke={K.ink} strokeWidth="1.5" strokeDasharray="5 4" />}
      </g>
    );
  }

  // 高（虚线）
  const hx = trap ? (s >= 0 && s <= b ? s : s + a >= 0 && s + a <= b ? s + a : s) : s;
  const footOut = !para && (hx < 0 || hx > (tri ? a : b));
  const baseEnd = trap ? b : a;
  const labels = (
    <g fontSize="14" fill={K.ink}>
      {footOut && <line x1={X(hx < 0 ? hx : baseEnd)} x2={X(hx < 0 ? 0 : hx)} y1={Y(0)} y2={Y(0)} stroke={K.mute} strokeDasharray="4 4" />}
      <line x1={X(hx)} x2={X(hx)} y1={Y(h)} y2={Y(0)} stroke={para ? K.warm : K.blue} strokeWidth="1.8" strokeDasharray="6 4" />
      <polyline points={pts([[X(hx) + (hx > baseEnd ? -9 : 9), Y(0)], [X(hx) + (hx > baseEnd ? -9 : 9), Y(0) - 9], [X(hx), Y(0) - 9]])} fill="none" stroke={K.mute} />
      <text x={X(hx) + (hx > baseEnd / 2 ? 6 : -6)} y={Y(h / 2) + 5} textAnchor={hx > baseEnd / 2 ? 'start' : 'end'} fill={para ? K.warm : K.blue} fontWeight="600">高 {h}</text>
      {!(para && done) && <text x={X((trap ? b : a) / 2)} y={Y(0) + 20} textAnchor="middle">{trap ? `下底 ${b}` : `底 ${a}`}</text>}
      {trap && <text x={X(s + a / 2)} y={Y(h) - 8} textAnchor="middle">上底 {a}</text>}
      {trap && done && <text x={X(b + a / 2)} y={Y(0) + 20} textAnchor="middle" fill={K.warm}>上底 {a}</text>}
      {para && done && <text x={X(s + a / 2)} y={Y(0) + 20} textAnchor="middle" fill={K.acc} fontWeight="600">长 = 底 {a}</text>}
    </g>
  );

  let main, note;
  if (para) {
    main = done ? `长方形：${a} × ${h} = ${a * h}` : `面积 = 底 × 高 = ${a} × ${h} = ${a * h}`;
    note = done ? `长方形的长 = 底，宽 = 高，面积没变` : `斜着的边 ≈ ${fmt(Math.hypot(s, h))}，比高长，和面积无关`;
  } else if (tri) {
    main = done ? `${a} × ${h} = ${a * h}，${a * h} ÷ 2 = ${fmt(a * h / 2)}` : `面积 = 底 × 高 ÷ 2 = ${a} × ${h} ÷ 2 = ${fmt(a * h / 2)}`;
    note = done ? `两个一样的三角形拼成平行四边形：底 ${a}，高 ${h}` : '点“剪拼”：再拿一个一样的三角形';
  } else {
    main = done ? `(${a} + ${b}) × ${h} = ${(a + b) * h}，÷ 2 = ${fmt((a + b) * h / 2)}` : `(${a} + ${b}) × ${h} ÷ 2 = ${fmt((a + b) * h / 2)}`;
    note = a === 0 ? '上底是 0：变成了三角形，底 × 高 ÷ 2' : a === b ? '上底 = 下底：变成了平行四边形，底 × 高' :
      done ? `拼成平行四边形：底 ${a} + ${b} = ${a + b}，高 ${h}` : '面积 = (上底 + 下底) × 高 ÷ 2';
  }

  return (
    <>
      <Svg w={W} h={H} svgRef={svgRef}>
        {grid}
        {pieces}
        {labels}
        <Handle x={X(s)} y={Y(h)} onPointerDown={drag('s')} color={K.blue} />
      </Svg>
      <Readout>{main}</Readout>
      <Note>{note}</Note>
      <Row><Btn on={t > 0.5} onClick={() => go(t > 0.5 ? 0 : 1, 1500)}>{t > 0.5 ? '还原' : '剪拼'}</Btn></Row>
      {trap && <Slider label="上底" value={a} min={0} max={14} onChange={v => setA(clamp(Math.round(v), 0, 14))} />}
      {trap && <Slider label="下底" value={b} min={1} max={14} onChange={v => setB(clamp(Math.round(v), 1, 14))} />}
      {!trap && <Slider label="底" value={a} min={1} max={14} onChange={v => setA(clamp(Math.round(v), 1, 14))} />}
      <Slider label="高" value={h} min={1} max={10} onChange={v => setH(clamp(Math.round(v), 1, 10))} />
    </>
  );
}

export default function Area({ p }) {
  const q = p && typeof p === 'object' ? p : {};
  const shape = ['rect', 'para', 'tri', 'trap', 'circle'].includes(q.shape) ? q.shape : 'rect';
  return (
    <Frame>
      {shape === 'rect' ? <RectArea p={q} /> : shape === 'circle' ? <CircleCut r0={num(q.r, 3)} /> : <PolyArea key={shape} shape={shape} p={q} />}
    </Frame>
  );
}
