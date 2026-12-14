'use client';
// vectors：向量加减、数乘、数量积、投影、坐标。拖动 a、b 的终点（起点都在原点）。
// 参数：a([3,1]) b([1,2])；show 可含 "sum" "diff" "scale"(配 k) "dot" "proj" "coords"
import { useCallback, useId, useMemo, useRef, useState } from 'react';
import { K, num, clamp, fmt, round, Frame, Svg, Readout, Note, Slider, Handle, useDrag, plane, Axes } from './common';

const W = 340, H = 340;
const arr = v => (Array.isArray(v) ? v : typeof v === 'string' ? [v] : []);
const vec = (v, d) => (Array.isArray(v) && v.length >= 2 ? [num(v[0], d[0]), num(v[1], d[1])] : d);
const pt = v => `(${fmt(v[0])}, ${fmt(v[1])})`;
const len = v => Math.hypot(v[0], v[1]);
function rootStr(sq) {
  const r = Math.sqrt(sq);
  if (Math.abs(r - Math.round(r)) < 1e-9) return fmt(Math.round(r));
  if (Math.abs(sq - Math.round(sq)) < 1e-9) return `√${Math.round(sq)} ≈ ${fmt(r)}`;
  return `≈ ${fmt(r)}`;
}
// 括号里的负数：3×(−1)
const par = v => (v < 0 ? `(${fmt(v)})` : fmt(v));
const kname = k => (k === 1 ? 'a' : k === -1 ? '−a' : `${fmt(k)}a`);

function Arrow({ x1, y1, x2, y2, color, w = 2.6, dash, head = 11, op = 1 }) {
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy);
  if (L < 1.5) return <circle cx={x2} cy={y2} r={3} fill={color} opacity={op} />;
  const ux = dx / L, uy = dy / L, hb = Math.min(head, L * 0.5);
  const bx = x2 - ux * hb, by = y2 - uy * hb, hw = hb * 0.42;
  return (
    <g opacity={op}>
      <line x1={x1} y1={y1} x2={bx} y2={by} stroke={color} strokeWidth={w} strokeDasharray={dash} strokeLinecap="round" />
      <polygon points={`${x2},${y2} ${bx - uy * hw},${by + ux * hw} ${bx + uy * hw},${by - ux * hw}`} fill={color} />
    </g>
  );
}
// 向量名字：粗斜体字母，上面一个小箭头
function VName({ x, y, children, color, anchor = 'middle' }) {
  return (
    <text x={x} y={y} fontSize="16" fontWeight="700" fontStyle="italic" fill={color} textAnchor={anchor} style={{ paintOrder: 'stroke' }} stroke="#fff" strokeWidth={4} strokeLinejoin="round">{children}</text>
  );
}

export default function Vectors({ p = {} }) {
  const show = useMemo(() => arr(p.show), [p.show]);
  const has = k => show.includes(k);
  const a0 = vec(p.a, [3, 1]).map(v => Math.round(clamp(v, -20, 20) * 2) / 2);
  const b0 = vec(p.b, [1, 2]).map(v => Math.round(clamp(v, -20, 20) * 2) / 2);
  const k0 = clamp(Math.round(num(p.k, 2) * 2) / 2, -3, 3);

  // 坐标范围：按起始的 a、b（和要画的结果）定一次，拖动时不变
  const R = useMemo(() => {
    let m = Math.max(...a0.map(Math.abs), ...b0.map(Math.abs));
    if (has('sum')) m = Math.max(m, Math.abs(a0[0] + b0[0]), Math.abs(a0[1] + b0[1]));
    if (has('diff')) m = Math.max(m, Math.abs(a0[0] - b0[0]), Math.abs(a0[1] - b0[1]));
    if (has('scale')) m = Math.max(m, Math.abs(k0 * a0[0]), Math.abs(k0 * a0[1]));
    return clamp(Math.ceil(m) + 1, 4, 10);
  }, [JSON.stringify(a0), JSON.stringify(b0), k0, show.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const P = useMemo(() => plane(-R, R, -R, R, W, H, 22), [R]);

  const [v, setV] = useState({ a: a0.map(t => clamp(t, -R, R)), b: b0.map(t => clamp(t, -R, R)) });
  const [k, setK] = useState(k0);
  const svgRef = useRef(null);
  const clip = 'vc' + useId().replace(/[^a-zA-Z0-9_-]/g, '');

  const onMove = useCallback((id, s) => {
    const x = clamp(Math.round(P.ix(s.x)), -R, R), y = clamp(Math.round(P.iy(s.y)), -R, R);
    setV(o => (o[id][0] === x && o[id][1] === y ? o : { ...o, [id]: [x, y] }));
  }, [P, R]);
  const drag = useDrag(svgRef, onMove);

  const { a, b } = v;
  const X = P.X, Y = P.Y, ox = X(0), oy = Y(0);
  const s = [a[0] + b[0], a[1] + b[1]], df = [a[0] - b[0], a[1] - b[1]], ka = [k * a[0], k * a[1]];
  const dot = a[0] * b[0] + a[1] * b[1];
  const la = len(a), lb = len(b);
  const cos = la > 0 && lb > 0 ? clamp(dot / (la * lb), -1, 1) : null;
  const th = cos == null ? null : (Math.acos(cos) * 180) / Math.PI;
  const pr = la > 0 ? [(dot / (la * la)) * a[0], (dot / (la * la)) * a[1]] : null;

  // 名字放在箭头中点的一侧
  // 在 u 的 0.55 处，向左（sg=1）或向右（sg=−1）偏 off 像素
  const side = (u, sg, off = 14) => {
    const L = len(u) || 1, nx = (-u[1] / L) * sg, ny = (u[0] / L) * sg; // 数学坐标里的法向
    return [X(u[0] * 0.55 + (nx * off) / P.sx), Y(u[1] * 0.55 + (ny * off) / P.sy)];
  };
  const crs = a[0] * b[1] - a[1] * b[0], sa = crs >= 0 ? -1 : 1; // a 的名字放在背离 b 的一侧
  const tip = (u, off = 16) => {
    const L = len(u) || 1;
    return [X(u[0] + (u[0] / L) * (off / P.sx)), Y(u[1] + (u[1] / L) * (off / P.sy))];
  };

  // —— 说明 ——
  const lines = [];
  if (has('sum')) lines.push([`a + b = ${pt(s)}`, `横坐标相加：${par(a[0])} + ${par(b[0])} = ${fmt(s[0])}；纵坐标相加：${par(a[1])} + ${par(b[1])} = ${fmt(s[1])}`, '平行四边形的对角线就是 a + b']);
  if (has('diff')) lines.push([`a − b = ${pt(df)}`, `横、纵坐标分别相减`, '从 b 的终点指向 a 的终点']);
  if (has('scale')) {
    const dir = k > 0 ? `与 a 同向，长度是 a 的 ${fmt(k)} 倍` : k < 0 ? `与 a 反向，长度是 a 的 ${fmt(-k)} 倍` : '是零向量';
    lines.push([`${kname(k)} = ${pt(ka)}`, `k = ${fmt(k)}：${dir}`]);
  }
  if (has('dot')) {
    let rel = '';
    if (cos == null) rel = '有零向量，数量积为 0';
    else if (Math.abs(dot) < 1e-9) rel = 'a·b = 0 → a ⊥ b';
    else rel = dot > 0 ? 'a·b > 0 → 夹角是锐角' : 'a·b < 0 → 夹角是钝角';
    lines.push([`a·b = ${par(a[0])}×${par(b[0])} + ${par(a[1])}×${par(b[1])} = ${fmt(dot)}`,
      cos == null ? rel : `夹角 θ ≈ ${fmt(th, 1)}°，|a||b|cosθ = ${fmt(la, 2)}×${fmt(lb, 2)}×${par(round(cos, 2))} ≈ ${fmt(dot)}`, ...(cos == null ? [] : [rel])]);
  }
  if (has('proj')) {
    if (!pr) lines.push(['a 是零向量，没有投影', '']);
    else lines.push([`b 在 a 上的投影向量 = ${pt(pr.map(t => round(t, 2)))}`, `投影向量 = (a·b / |a|²) a = (${fmt(dot)} / ${fmt(round(la * la, 2))}) a`, `|b|cosθ = ${fmt(dot / la)}${dot < 0 ? '（与 a 反向）' : ''}`]);
  }
  if (has('coords') || !lines.length) {
    lines.push([`a = ${pt(a)}，b = ${pt(b)}`, `|a| = √(${par(a[0])}² + ${par(a[1])}²) = ${rootStr(a[0] ** 2 + a[1] ** 2)}`, `|b| = √(${par(b[0])}² + ${par(b[1])}²) = ${rootStr(b[0] ** 2 + b[1] ** 2)}`]);
  }

  const CA = K.acc, CB = K.blue, CS = K.warm, CD = K.ink, CK = K.acc2, CP = K.warm;

  // 夹角弧
  let arcEl = null;
  if (has('dot') && cos != null) {
    const r = 26, t1 = Math.atan2(-a[1], a[0]), t2 = Math.atan2(-b[1], b[0]);
    let d = t2 - t1; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    const x1 = ox + r * Math.cos(t1), y1 = oy + r * Math.sin(t1), x2 = ox + r * Math.cos(t1 + d), y2 = oy + r * Math.sin(t1 + d);
    const mid = t1 + d / 2;
    arcEl = Math.abs(th - 90) < 0.01 ? (
      <path d={`M ${ox + 12 * Math.cos(t1)} ${oy + 12 * Math.sin(t1)} L ${ox + 12 * Math.cos(t1) + 12 * Math.cos(t1 + d)} ${oy + 12 * Math.sin(t1) + 12 * Math.sin(t1 + d)} L ${ox + 12 * Math.cos(t1 + d)} ${oy + 12 * Math.sin(t1 + d)}`} fill="none" stroke={CS} strokeWidth={1.6} />
    ) : (
      <g>
        <path d={`M ${ox} ${oy} L ${x1} ${y1} A ${r} ${r} 0 0 ${d > 0 ? 1 : 0} ${x2} ${y2} Z`} fill={K.warmSoft} stroke={CS} strokeWidth={1.4} />
        <text x={ox + 40 * Math.cos(mid)} y={oy + 40 * Math.sin(mid) + 5} fontSize="14" fill={CS} fontWeight="600" textAnchor="middle">θ</text>
      </g>
    );
  }

  return (
    <Frame>
      <Svg w={W} h={H} svgRef={svgRef}>
        <defs><clipPath id={clip}><rect x={P.X(-R)} y={P.Y(R)} width={P.X(R) - P.X(-R)} height={P.Y(-R) - P.Y(R)} /></clipPath></defs>
        <rect x={0} y={0} width={W} height={H} fill="#fff" />
        <g pointerEvents="none">
          <Axes P={P} x0={-R} x1={R} y0={-R} y1={R} />
          <g clipPath={`url(#${clip})`}>
            {has('coords') && [[a, CA], [b, CB]].map(([u, c], i) => (
              <g key={i}>
                {u[0] !== 0 && u[1] !== 0 && <line x1={X(u[0])} y1={Y(u[1])} x2={X(u[0])} y2={oy} stroke={c} strokeWidth={1.2} strokeDasharray="4 4" />}
                {u[0] !== 0 && u[1] !== 0 && <line x1={X(u[0])} y1={Y(u[1])} x2={ox} y2={Y(u[1])} stroke={c} strokeWidth={1.2} strokeDasharray="4 4" />}
              </g>
            ))}
            {arcEl}
            {has('sum') && (
              <g>
                <Arrow x1={X(a[0])} y1={Y(a[1])} x2={X(s[0])} y2={Y(s[1])} color={CB} w={1.6} dash="5 4" op={0.7} />
                <Arrow x1={X(b[0])} y1={Y(b[1])} x2={X(s[0])} y2={Y(s[1])} color={CA} w={1.6} dash="5 4" op={0.7} />
                <Arrow x1={ox} y1={oy} x2={X(s[0])} y2={Y(s[1])} color={CS} w={3} />
                <VName x={tip(s)[0]} y={tip(s)[1] + 5} color={CS}>a+b</VName>
              </g>
            )}
            {has('diff') && (
              <g>
                <Arrow x1={X(b[0])} y1={Y(b[1])} x2={X(a[0])} y2={Y(a[1])} color={CD} w={2.6} />
                {(() => {
                  // 名字放在 a−b 中点、背离原点的一侧
                  const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], u = [a[0] - b[0], a[1] - b[1]], L = len(u) || 1;
                  let nx = -u[1] / L, ny = u[0] / L; if (nx * m[0] + ny * m[1] < 0) { nx = -nx; ny = -ny; }
                  return <VName x={X(m[0] + nx * (18 / P.sx))} y={Y(m[1] + ny * (18 / P.sy)) + 5} color={CD}>a−b</VName>;
                })()}
              </g>
            )}
            {has('scale') && (
              <g>
                <line x1={ox} y1={oy} x2={X(ka[0])} y2={Y(ka[1])} stroke={CK} strokeWidth={9} strokeOpacity={0.35} strokeLinecap="round" />
                <Arrow x1={ox} y1={oy} x2={X(ka[0])} y2={Y(ka[1])} color={CK} w={2} />
                {k !== 0 && <VName x={tip(ka, 20)[0]} y={tip(ka, 20)[1] + 5} color={CK}>{kname(k)}</VName>}
              </g>
            )}
            {has('proj') && pr && (
              <g>
                <line x1={X(-R * 3 * a[0] / la)} y1={Y(-R * 3 * a[1] / la)} x2={X(R * 3 * a[0] / la)} y2={Y(R * 3 * a[1] / la)} stroke={K.line} strokeWidth={1.2} />
                <line x1={X(b[0])} y1={Y(b[1])} x2={X(pr[0])} y2={Y(pr[1])} stroke={K.mute} strokeWidth={1.4} strokeDasharray="4 4" />
                <Arrow x1={ox} y1={oy} x2={X(pr[0])} y2={Y(pr[1])} color={CP} w={4} />
                {len([b[0] - pr[0], b[1] - pr[1]]) > 0.3 && len(pr) > 0.3 && (() => {
                  // 垂足处的直角记号（像素坐标里画）
                  const ux = (X(a[0]) - ox) / (la * P.sx), uy = (Y(a[1]) - oy) / (la * P.sx);
                  const wx = X(b[0]) - X(pr[0]), wy = Y(b[1]) - Y(pr[1]), wl = Math.hypot(wx, wy) || 1;
                  const q = 9, fx = X(pr[0]), fy = Y(pr[1]), sg = dot >= 0 ? -1 : 1;
                  return <path d={`M ${fx + sg * ux * q} ${fy + sg * uy * q} L ${fx + sg * ux * q + (wx / wl) * q} ${fy + sg * uy * q + (wy / wl) * q} L ${fx + (wx / wl) * q} ${fy + (wy / wl) * q}`} fill="none" stroke={K.mute} strokeWidth={1.3} />;
                })()}
              </g>
            )}
            <Arrow x1={ox} y1={oy} x2={X(a[0])} y2={Y(a[1])} color={CA} w={3} />
            <Arrow x1={ox} y1={oy} x2={X(b[0])} y2={Y(b[1])} color={CB} w={3} />
            {(la > 0) && <VName x={side(a, sa)[0]} y={side(a, sa)[1] + 5} color={CA}>a</VName>}
            {(lb > 0) && <VName x={side(b, -sa)[0]} y={side(b, -sa)[1] + 5} color={CB}>b</VName>}
            {has('coords') && <text x={clamp(tip(a, 22)[0], 30, W - 30)} y={clamp(tip(a, 22)[1] + 4, 14, H - 6)} fontSize="13" fill={CA} fontWeight="600" textAnchor="middle">{pt(a)}</text>}
            {has('coords') && <text x={clamp(tip(b, 22)[0], 30, W - 30)} y={clamp(tip(b, 22)[1] + 4, 14, H - 6)} fontSize="13" fill={CB} fontWeight="600" textAnchor="middle">{pt(b)}</text>}
          </g>
        </g>
        <Handle x={X(a[0])} y={Y(a[1])} color={CA} r={6} onPointerDown={drag('a')} />
        <Handle x={X(b[0])} y={Y(b[1])} color={CB} r={6} onPointerDown={drag('b')} />
      </Svg>

      <Readout>{lines[0][0]}</Readout>
      {lines[0].slice(1).filter(Boolean).map((t, i) => <Note key={'a' + i}>{t}</Note>)}
      {lines.slice(1).map((l, i) => (
        <div key={'l' + i}>
          <Note><b style={{ color: K.ink }}>{l[0]}</b></Note>
          {l.slice(1).filter(Boolean).map((t, j) => <Note key={j}>{t}</Note>)}
        </div>
      ))}
      {has('scale') && <Slider label="k" value={k} min={-3} max={3} step={0.5} onChange={setK} />}
      <Note>拖动 a、b 的终点</Note>
    </Frame>
  );
}
