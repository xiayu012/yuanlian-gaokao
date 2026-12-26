'use client';
// field：点电荷的电场。画电场线（疏密表示强弱）、等势线；拖试探点看场强的大小、方向和各电荷场强的叠加。
// 参数：charges([{q,x,y}]，q 是相对电荷量) show(["lines","probe"]，可加 "equi")
// 场强用相对值：电荷量为 1 的点电荷在相距 1 格处的场强记作 1。
import { useCallback, useId, useMemo, useRef, useState } from 'react';
import { K, num, clamp, fmt, Frame, Svg, Readout, Note, Row, Btn, Handle, useDrag } from '../common';

const W = 340, H = 236, U = 32, CX = W / 2, CY = H / 2, BX = CX / U, BY = CY / U; // 每格 32 像素
const X = x => CX + x * U, Y = y => CY - y * U;
const halo = { paintOrder: 'stroke', stroke: '#fff', strokeWidth: 4, strokeLinejoin: 'round' };
const DEF = [{ q: 1, x: -2, y: 0 }, { q: -1, x: 2, y: 0 }];

function fieldAt(cs, x, y) {
  let ex = 0, ey = 0;
  for (const c of cs) { const dx = x - c.x, dy = y - c.y, r2 = dx * dx + dy * dy || 1e-9, r = Math.sqrt(r2); ex += (c.q * dx) / (r2 * r); ey += (c.q * dy) / (r2 * r); }
  return [ex, ey];
}
const potAt = (cs, x, y) => cs.reduce((s, c) => s + c.q / Math.max(1e-6, Math.hypot(x - c.x, y - c.y)), 0);

// 从 (x,y) 沿 sg·E 方向走一条线；far 表示走到了很远处
function trace(cs, x, y, sg, from) {
  const pts = [[x, y]];
  const dir = (a, b) => { const [ex, ey] = fieldAt(cs, a, b), L = Math.hypot(ex, ey); return L < 1e-7 ? null : [(sg * ex) / L, (sg * ey) / L]; };
  for (let i = 0; i < 900; i++) {
    const near = Math.min(...cs.map(c => Math.hypot(x - c.x, y - c.y)));
    const h = clamp(near * 0.12, 0.02, 4), d1 = dir(x, y); if (!d1) return { pts, far: false };
    const d2 = dir(x + (d1[0] * h) / 2, y + (d1[1] * h) / 2); if (!d2) return { pts, far: false };
    x += d2[0] * h; y += d2[1] * h; pts.push([x, y]);
    if (Math.hypot(x, y) > 80) return { pts, far: true };
    if (i > 4 && cs.some(c => c !== from && c.q * sg < 0 && Math.hypot(x - c.x, y - c.y) < 0.16)) return { pts, far: false };
  }
  return { pts, far: false };
}
const PER = 12; // 每单位电荷的电场线条数
function fieldLines(cs) {
  const out = [], total = cs.reduce((s, c) => s + Math.abs(c.q), 0), per = Math.max(2, 2 * Math.floor(Math.min(PER, 32 / total) / 2));
  const go = (c, sg, onlyFar) => {
    const n = Math.max(4, 2 * Math.round((per * Math.abs(c.q)) / 2));
    for (let i = 0; i < n; i++) {
      const a = (2 * Math.PI * (i + 0.5)) / n, r = trace(cs, c.x + 0.12 * Math.cos(a), c.y + 0.12 * Math.sin(a), sg, c);
      if (!onlyFar || r.far) out.push({ pts: r.pts, sg });
    }
  };
  const pos = cs.filter(c => c.q > 0);
  pos.forEach(c => go(c, 1, false));
  cs.filter(c => c.q < 0).forEach(c => go(c, -1, pos.length > 0)); // 来自无穷远的线
  return out.map(({ pts, sg }) => {
    const vis = pts.filter((q, i) => { const n = pts[i + 1] || q, m = pts[i - 1] || q; return [q, n, m].some(t => Math.abs(t[0]) < BX + 0.6 && Math.abs(t[1]) < BY + 0.6); });
    // 箭头：离起点约 1.2 格处
    let s = 0, ar = null;
    for (let i = 1; i < pts.length; i++) { s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (s > 1.2) { ar = [pts[i], sg * (pts[i][0] - pts[i - 1][0]), sg * (pts[i][1] - pts[i - 1][1])]; break; } }
    let d = '', prev = null;
    pts.forEach((q, i) => { if (!vis.includes(q)) { prev = null; return; } d += `${prev === i - 1 ? 'L' : 'M'}${X(q[0]).toFixed(1)} ${Y(q[1]).toFixed(1)}`; prev = i; });
    if (ar) { const L = Math.hypot(ar[1], ar[2]) || 1, ux = ar[1] / L, uy = -ar[2] / L, x = X(ar[0][0]), y = Y(ar[0][1]); ar = `${(x + ux * 6).toFixed(1)},${(y + uy * 6).toFixed(1)} ${(x - ux * 4 - uy * 4).toFixed(1)},${(y - uy * 4 + ux * 4).toFixed(1)} ${(x - ux * 4 + uy * 4).toFixed(1)},${(y - uy * 4 - ux * 4).toFixed(1)}`; }
    return { d, ar };
  });
}
// 等势线：相邻两条的电势差相同；用方格逐格连线
function equi(cs) {
  const nx = 85, ny = 59, V = [], gx = i => -BX + (2 * BX * i) / nx, gy = j => -BY + (2 * BY * j) / ny;
  for (let j = 0; j <= ny; j++) { V.push([]); for (let i = 0; i <= nx; i++) V[j].push(potAt(cs, gx(i), gy(j))); }
  const qm = Math.max(...cs.map(c => Math.abs(c.q))), st = 0.2 * qm;
  return [-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6].map(l => {
    const v = l * st; let d = '';
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], z = c.map(([a, b]) => V[b][a] - v), hit = [];
      for (let e = 0; e < 4; e++) { const f = (e + 1) % 4; if ((z[e] < 0) !== (z[f] < 0)) { const k = z[e] / (z[e] - z[f]); hit.push([gx(c[e][0]) + k * (gx(c[f][0]) - gx(c[e][0])), gy(c[e][1]) + k * (gy(c[f][1]) - gy(c[e][1]))]); } }
      for (let m = 0; m + 1 < hit.length; m += 2) d += `M${X(hit[m][0]).toFixed(1)} ${Y(hit[m][1]).toFixed(1)}L${X(hit[m + 1][0]).toFixed(1)} ${Y(hit[m + 1][1]).toFixed(1)}`;
    }
    return { l, d };
  }).filter(e => e.d);
}

function Arrow({ x, y, dx, dy, color, w = 3, dash }) {
  const L = Math.hypot(dx, dy);
  if (L < 2) return null;
  const ux = dx / L, uy = dy / L, hb = Math.min(11, L * 0.55), bx = x + dx - ux * hb, by = y + dy - uy * hb, hw = hb * 0.45;
  return (
    <g>
      <line x1={x} y1={y} x2={bx} y2={by} stroke={color} strokeWidth={w} strokeDasharray={dash} />
      <polygon points={`${x + dx},${y + dy} ${bx - uy * hw},${by + ux * hw} ${bx + uy * hw},${by - ux * hw}`} fill={color} />
    </g>
  );
}
const dirWord = (ex, ey) => {
  const a = ((Math.atan2(ey, ex) * 180) / Math.PI + 360) % 360;
  for (const [d, w] of [[0, '水平向右'], [90, '竖直向上'], [180, '水平向左'], [270, '竖直向下'], [360, '水平向右']]) if (Math.abs(a - d) < 1.5) return w;
  const h = a < 90 || a > 270 ? '右' : '左', v = a < 180 ? '上' : '下', t = Math.abs(((a + 90) % 180) - 90);
  return `${h}偏${v} ${Math.round(t)}°`;
};

export default function Field({ p }) {
  const q = p && typeof p === 'object' ? p : {};
  const cs = useMemo(() => {
    const r = (Array.isArray(q.charges) ? q.charges : []).filter(c => c && typeof c === 'object').map(c => ({ q: clamp(num(c.q, 1), -9, 9), x: clamp(num(c.x, 0), -4.6, 4.6), y: clamp(num(c.y, 0), -3, 3) })).filter(c => Math.abs(c.q) > 0.01).slice(0, 4);
    return r.length ? r : DEF;
  }, [q.charges]);
  const show = Array.isArray(q.show) ? q.show : typeof q.show === 'string' ? [q.show] : ['lines', 'probe'];
  const [on, setOn] = useState({ lines: show.includes('lines') || !show.includes('equi'), equi: show.includes('equi'), parts: false });
  const probe = show.includes('probe') || !show.length;
  const [sg, setSg] = useState(1);
  const qm = Math.max(...cs.map(c => Math.abs(c.q)));
  // 试探点不能贴到电荷上（点电荷公式在那里没有意义）
  const free = useCallback((x, y) => {
    x = clamp(x, -BX + 0.4, BX - 0.4); y = clamp(y, -BY + 0.4, BY - 0.4);
    for (let k = 0; k < 6; k++) for (const c of cs) { const r = Math.hypot(x - c.x, y - c.y), m = 0.85; if (r < m) { const a = r < 1e-6 ? Math.PI / 2 : Math.atan2(y - c.y, x - c.x); x = c.x + m * 1.001 * Math.cos(a); y = c.y + m * 1.001 * Math.sin(a); } }
    return [clamp(x, -BX + 0.4, BX - 0.4), clamp(y, -BY + 0.4, BY - 0.4)];
  }, [cs]);
  const [pt, setPt] = useState(() => { const gx = cs.reduce((s, c) => s + c.x, 0) / cs.length, gy = cs.reduce((s, c) => s + c.y, 0) / cs.length; return free(cs.length > 1 ? gx : gx + 2, cs.length > 2 ? gy : cs.length > 1 ? gy + 1.5 : gy + 1); });
  const svgRef = useRef(null), clip = 'fd' + useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const onMove = useCallback((id, s) => setPt(free(Math.round(((s.x - CX) / U) * 20) / 20, Math.round(((CY - s.y) / U) * 20) / 20)), [free]);
  const drag = useDrag(svgRef, onMove);
  const lines = useMemo(() => (on.lines ? fieldLines(cs) : []), [cs, on.lines]);
  const eq = useMemo(() => (on.equi ? equi(cs) : []), [cs, on.equi]);
  const [ex, ey] = fieldAt(cs, pt[0], pt[1]), E = Math.hypot(ex, ey), px = X(pt[0]), py = Y(pt[1]);
  const zero = E < 0.004 * qm, cap = 110; // 箭头长度正比于场强；太长时截到 cap
  const [sc] = useState(() => { const e = Math.hypot(...fieldAt(cs, pt[0], pt[1])); return e > 0.004 * qm ? clamp(45 / e, 60 / qm, 240 / qm) : 150 / qm; }); // 起始点的箭头约 45 像素，之后比例不变
  const cut = E * sc > cap, z = cut ? cap / (E * sc) : 1, vx = ex * sc * z, vy = -ey * sc * z;
  const tog = k => () => setOn(o => ({ ...o, [k]: !o[k] }));
  const phi = potAt(cs, pt[0], pt[1]);
  // 名字写在箭头尖外侧，出框就收回来
  const lab = (dx, dy, o = 14) => { const L = Math.hypot(dx, dy) || 1; return { x: clamp(px + dx + (dx / L) * o, 12, W - 12), y: clamp(py + dy + (dy / L) * o + 5, 14, H - 4) }; };
  const tight = Math.hypot(vx, vy) < 20;
  return (
    <Frame>
      <Svg w={W} h={H} svgRef={svgRef}>
        <defs><clipPath id={clip}><rect x={0} y={0} width={W} height={H} /></clipPath></defs>
        <g clipPath={`url(#${clip})`} pointerEvents="none">
          {eq.map(e => <path key={e.l} d={e.d} fill="none" stroke={K.blue} strokeWidth={e.l ? 1.1 : 1.8} opacity={0.65} />)}
          {lines.map((l, i) => <g key={i} opacity={0.75}><path d={l.d} fill="none" stroke={K.acc2} strokeWidth={1.3} />{l.ar && <polygon points={l.ar} fill={K.acc} />}</g>)}
          {cs.map((c, i) => (
            <g key={i}>
              <circle cx={X(c.x)} cy={Y(c.y)} r={12} fill={c.q > 0 ? K.bad : K.blue} />
              <path d={`M ${X(c.x) - 5} ${Y(c.y)} h 10${c.q > 0 ? ` M ${X(c.x)} ${Y(c.y) - 5} v 10` : ''}`} stroke="#fff" strokeWidth={2.4} />
              {(cs.length > 1 || Math.abs(c.q) !== 1) && <text x={X(c.x)} y={Y(c.y) + (c.y < -2.3 ? -17 : 27)} fontSize="13" fontWeight="600" fill={K.ink} textAnchor="middle" style={halo}>{`${c.q > 0 ? '+' : '−'}${Math.abs(c.q) === 1 ? '' : fmt(Math.abs(c.q))}q`}</text>}
            </g>
          ))}
          {probe && on.parts && cs.length > 1 && cs.map((c, i) => { const [a, b] = fieldAt([c], pt[0], pt[1]); const L = Math.hypot(a, b) || 1, s = a * ey - b * ex > 0 ? 1 : -1, l = { x: clamp(px + a * sc * z * 0.7 - (s * -b * 13) / L, 12, W - 12), y: clamp(py - b * sc * z * 0.7 - (s * -a * 13) / L + 5, 14, H - 4) }; return <g key={i}><Arrow x={px} y={py} dx={a * sc * z} dy={-b * sc * z} color={K.ink} w={1.8} dash="4 3" />{Math.hypot(a, b) * sc * z > 24 && <text {...l} fontSize="13" fill={K.ink} textAnchor="middle" style={halo}>E{'₁₂₃₄'[i]}</text>}</g>; })}
          {probe && !zero && <Arrow x={px} y={py} dx={vx} dy={vy} color={K.warm} w={3.4} />}
          {probe && !zero && <text {...lab(vx, vy, tight ? 26 : 13)} fontSize="15" fontWeight="700" fontStyle="italic" fill={K.warm} textAnchor="middle" style={halo}>E</text>}
          {probe && !zero && sg < 0 && <Arrow x={px} y={py} dx={-vx * 0.7} dy={-vy * 0.7} color="#8e44ad" w={2.6} />}
          {probe && !zero && sg < 0 && <text {...lab(-vx * 0.7, -vy * 0.7, tight ? 26 : 13)} fontSize="15" fontWeight="700" fontStyle="italic" fill="#8e44ad" textAnchor="middle" style={halo}>F</text>}
        </g>
        {probe && <Handle x={px} y={py} color={K.warm} r={5} onPointerDown={drag('p')} />}
      </Svg>
      {probe ? (
        <>
          <Readout>{zero ? 'E = 0：各电荷的场强互相抵消' : `E = ${fmt(E)}，方向${dirWord(ex, ey)}`}</Readout>
          <Note>{cut ? '这里场强太大，箭头没有按原比例画全' : on.equi ? `此处 φ = ${fmt(phi)}；电场线垂直等势线，指向低电势` : sg > 0 ? '以 q 在 1 格外的场强为 1；正电荷受力沿 E 方向' : '负试探电荷受力 F 与 E 反向，E 本身不变'}</Note>
        </>
      ) : <Note>{on.equi ? '相邻等势线电势差相等，越密的地方场强越大' : '电场线起于正电荷、止于负电荷，越密场强越大'}</Note>}
      <Row>
        <Btn on={on.lines} onClick={tog('lines')}>电场线</Btn>
        <Btn on={on.equi} onClick={tog('equi')}>等势线</Btn>
        {probe && cs.length > 1 && <Btn on={on.parts} onClick={tog('parts')}>叠加</Btn>}
        {probe && <Btn on={sg < 0} onClick={() => setSg(-sg)}>负电荷</Btn>}
      </Row>
    </Frame>
  );
}
