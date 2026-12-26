'use client';
// lens：薄透镜成像。拖物体改变物距，画三条特殊光线和它们（或反向延长线）的交点。
// 参数：f(10 cm) u(30 cm) type("convex" 凸 / "concave" 凹)
import { useCallback, useId, useRef, useState } from 'react';
import { K, num, clamp, fmt, round, Frame, Svg, Readout, Note, Row, Btn, Slider, Handle, useDrag } from '../common';

const W = 340, H = 226, CX = 170, CY = 113, PF = 40, HO = 28; // 一倍焦距画 40 像素，物高 28 像素
const halo = { paintOrder: 'stroke', stroke: '#fff', strokeWidth: 4, strokeLinejoin: 'round' };

function Arrow({ x, y, color, dash, w = 3.4 }) { // 从主光轴竖直画到 y
  const L = Math.abs(y - CY), s = Math.sign(CY - y) || 1, hb = Math.min(11, L * 0.6);
  if (L < 0.8) return <circle cx={x} cy={CY} r={2.5} fill={color} />;
  return (
    <g>
      <line x1={x} y1={CY} x2={x} y2={y + s * hb} stroke={color} strokeWidth={w} strokeDasharray={dash} />
      <polygon points={`${x},${y} ${x - hb * 0.5},${y + s * hb} ${x + hb * 0.5},${y + s * hb}`} fill={color} />
    </g>
  );
}
function Tip({ a, b, at, color }) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
  if (L < 24) return null;
  const ux = dx / L, uy = dy / L, x = a[0] + dx * at, y = a[1] + dy * at;
  return <polygon points={`${x + ux * 5},${y + uy * 5} ${x - ux * 4 - uy * 4},${y - uy * 4 + ux * 4} ${x - ux * 4 + uy * 4},${y - uy * 4 - ux * 4}`} fill={color} />;
}

export default function Lens({ p }) {
  const q = p && typeof p === 'object' ? p : {};
  const f = clamp(Math.abs(num(q.f, 10)) || 10, 0.1, 1000), st = f / 20;
  const snap = useCallback(v => round(clamp(Math.round(v / st) * st, 0.3 * f, 4 * f), 4), [f, st]);
  const [u, setU] = useState(() => snap(num(q.u, 3 * f)));
  const [type, setType] = useState(q.type === 'concave' ? 'concave' : 'convex');
  const svgRef = useRef(null), clip = 'ln' + useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const onMove = useCallback((id, s) => setU(snap(((CX - s.x) / PF) * f)), [snap, f]);
  const drag = useDrag(svgRef, onMove);
  const convex = type === 'convex', k = PF / f, U = u * k; // 像素
  const none = convex && Math.abs(u - f) < st / 2;
  const F = convex ? f : -f;
  const v = none ? null : (u * F) / (u - F), m = none ? null : Math.abs(v / u), real = !none && v > 0; // 1/u + 1/v = 1/f
  const ox = CX - U, oy = CY - HO;
  const ix = none ? 0 : CX + v * k, iy = none ? 0 : CY + (v / u) * HO;
  // 三条光线：打在透镜上的高度 hy（像素 y），出射方向斜率 sl（屏幕坐标 dy/dx）
  const list = [{ hy: oy, sl: HO / (F * k), c: K.blue }, { hy: CY, sl: HO / U, c: K.warm }];
  const den = U - F * k; // 过物方焦点（凹透镜：指向另一侧焦点）的光线
  if (Math.abs(den) > 1e-6) { const hy = CY + (HO * F * k) / den; if (Math.abs(hy - CY) < 100) list.push({ hy, sl: 0, c: K.acc }); }
  const xr = W + 20, away = !none && (ix > W - 4 || ix < 4 || iy < 4 || iy > H - 4);
  const word = none ? '' : `${real ? '倒立' : '正立'}、${Math.abs(m - 1) < 0.005 ? '等大' : m > 1 ? '放大' : '缩小'}的${real ? '实像' : '虚像'}`;
  const zone = !convex ? '' : Math.abs(u - 2 * f) < st / 2 ? 'u = 2f' : u > 2 * f ? 'u > 2f' : none ? 'u = f' : u > f ? 'f < u < 2f' : 'u < f';
  const use = Math.abs(u - 2 * f) < st / 2 ? '可用来测焦距' : u > 2 * f ? '照相机、眼睛' : u > f ? '投影仪' : '放大镜';
  const lh = 98;
  return (
    <Frame>
      <Svg w={W} h={H} svgRef={svgRef}>
        <defs><clipPath id={clip}><rect x={0} y={0} width={W} height={H} /></clipPath></defs>
        <g clipPath={`url(#${clip})`} pointerEvents="none">
          <line x1={0} x2={W} y1={CY} y2={CY} stroke={K.mute} strokeWidth={1.3} />
          {/* 透镜 */}
          <path d={convex ? `M ${CX} ${CY - lh} Q ${CX + 17} ${CY} ${CX} ${CY + lh} Q ${CX - 17} ${CY} ${CX} ${CY - lh} Z` : `M ${CX - 9} ${CY - lh} Q ${CX + 3} ${CY} ${CX - 9} ${CY + lh} L ${CX + 9} ${CY + lh} Q ${CX - 3} ${CY} ${CX + 9} ${CY - lh} Z`} fill={K.blueSoft} stroke={K.blue} strokeWidth={1.4} opacity={0.9} />
          {list.map((r, i) => (
            <g key={i}>
              <line x1={ox} y1={oy} x2={CX} y2={r.hy} stroke={r.c} strokeWidth={1.9} />
              <line x1={CX} y1={r.hy} x2={xr} y2={r.hy + r.sl * (xr - CX)} stroke={r.c} strokeWidth={1.9} />
              <Tip a={[ox, oy]} b={[CX, r.hy]} at={0.6} color={r.c} /><Tip a={[CX, r.hy]} b={[CX + 90, r.hy + r.sl * 90]} at={0.35} color={r.c} />
              {!none && !real && <line x1={CX} y1={r.hy} x2={ix} y2={iy} stroke={r.c} strokeWidth={1.4} strokeDasharray="4 4" />}
              {none && <line x1={CX} y1={r.hy} x2={-20} y2={r.hy - r.sl * (CX + 20)} stroke={r.c} strokeWidth={1.2} strokeDasharray="4 4" />}
              {!convex && i === 2 && <line x1={CX} y1={r.hy} x2={CX + PF} y2={CY} stroke={r.c} strokeWidth={1.2} strokeDasharray="4 4" />}
            </g>
          ))}
          {[-2, -1, 1, 2].map(i => (
            <g key={i}>
              <circle cx={CX + i * PF} cy={CY} r={3.2} fill={K.ink} />
              <text x={CX + i * PF + (convex && i > 0 ? 12 : i < 0 ? -4 : 6)} y={i < 0 ? CY + 18 : convex ? CY - 8 : CY - 21} fontSize="13" fill={K.ink} textAnchor="middle" style={halo}>{Math.abs(i) === 2 ? '2F' : 'F'}</text>
            </g>
          ))}
          {!none && <Arrow x={ix} y={iy} color={K.warm} dash={real ? undefined : '5 4'} />}
          {!none && !away && <text x={ix + (real ? 0 : convex ? -14 : 6)} y={real ? Math.min(iy + 17, H - 4) : convex ? Math.max(iy + 4, 14) : CY + 17} fontSize="14" fontWeight="600" fill={K.warm} textAnchor="middle" style={halo}>像</text>}
          <Arrow x={ox} y={oy} color={K.acc} />
          {away && <text x={W - 6} y={16} fontSize="13" fill={K.warm} textAnchor="end" style={halo}>像在画面外</text>}
        </g>
        <Handle x={ox} y={oy} r={4} onPointerDown={drag('o')} />
        <text x={ox} y={oy - 14} fontSize="14" fontWeight="600" fill={K.acc} textAnchor="middle" style={halo} pointerEvents="none">物</text>
      </Svg>
      <Readout>{none ? 'u = f：不成像，折射光互相平行' : `${word}，像距 ${fmt(Math.abs(v), 1)} cm`}</Readout>
      <Note>{none ? `u = ${fmt(u)} cm，物体在焦点上` : `${zone ? `${zone}，` : ''}像高是物高的 ${fmt(m)} 倍${convex ? `（${use}）` : '，像和物在同侧'}`}</Note>
      <Slider label="物距 u" value={u} min={round(0.3 * f, 4)} max={round(4 * f, 4)} step={round(st, 4)} onChange={x => setU(snap(x))} show={x => `${fmt(x)} cm`} />
      <Row>
        <Btn on={convex} onClick={() => setType('convex')}>凸透镜</Btn>
        <Btn on={!convex} onClick={() => setType('concave')}>凹透镜</Btn>
      </Row>
    </Frame>
  );
}
