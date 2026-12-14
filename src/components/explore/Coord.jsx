'use client';
// coord：平面直角坐标系。拖动点 P，看坐标、象限、对称点、平移、距离。
// 参数：x(3) y(2)；show 可含 "quadrant" "reflect" "translate"(配 dx dy) "distance"
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { K, num, clamp, fmt, Frame, Svg, Readout, Note, Row, Btn, Slider, Handle, useDrag, plane, Axes } from './common';

const W = 340, H = 340;
const pt = (x, y) => `(${fmt(x)}, ${fmt(y)})`;
const arr = v => (Array.isArray(v) ? v : typeof v === 'string' ? [v] : []);
const QN = ['', '第一象限', '第二象限', '第三象限', '第四象限'];
function quad(x, y) {
  if (x === 0 && y === 0) return 0;
  if (x === 0 || y === 0) return -1;
  return x > 0 ? (y > 0 ? 1 : 4) : (y > 0 ? 2 : 3);
}
// √(x²+y²) 的显示：完全平方给整数，否则 √n ≈ 小数
function rootStr(sq) {
  const r = Math.sqrt(sq);
  if (Math.abs(r - Math.round(r)) < 1e-9) return fmt(Math.round(r));
  if (Math.abs(sq - Math.round(sq)) < 1e-9) return `√${Math.round(sq)} ≈ ${fmt(r)}`;
  return `≈ ${fmt(r)}`;
}
function Arrow({ x1, y1, x2, y2, color, w = 2, dash, head = 9 }) {
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy);
  if (L < 1) return null;
  const ux = dx / L, uy = dy / L, hb = Math.min(head, L * 0.6);
  const bx = x2 - ux * hb, by = y2 - uy * hb;
  return (
    <g>
      <line x1={x1} y1={y1} x2={bx} y2={by} stroke={color} strokeWidth={w} strokeDasharray={dash} />
      <polygon points={`${x2},${y2} ${bx - uy * hb * 0.45},${by + ux * hb * 0.45} ${bx + uy * hb * 0.45},${by - ux * hb * 0.45}`} fill={color} />
    </g>
  );
}
function Dot({ x, y, color, r = 5, hollow }) {
  return <circle cx={x} cy={y} r={r} fill={hollow ? '#fff' : color} stroke={color} strokeWidth={2} />;
}
// 文字标签：靠近点，朝远离原点的方向放，且不出边
function Lab({ P, x, y, children, color = K.ink, dyBias = 0 }) {
  const px = P.X(x), py = P.Y(y);
  const sx = x >= 0 ? 1 : -1, sy = y >= 0 ? -1 : 1;
  const tx = clamp(px + sx * 8, 6, W - 6), ty = clamp(py + sy * 12 + dyBias + (sy > 0 ? 6 : 0), 12, H - 4);
  const anchor = px + sx * 8 > W - 70 ? 'end' : px + sx * 8 < 70 ? 'start' : sx > 0 ? 'start' : 'end';
  return <text x={tx} y={ty} fontSize="14" fontWeight="600" fill={color} textAnchor={anchor}>{children}</text>;
}

export default function Coord({ p = {} }) {
  const show = useMemo(() => arr(p.show), [p.show]);
  const has = k => show.includes(k);
  const x0 = Math.round(clamp(num(p.x, 3), -20, 20)), y0 = Math.round(clamp(num(p.y, 2), -20, 20));
  const dx0 = Math.round(clamp(num(p.dx, 3), -20, 20)), dy0 = Math.round(clamp(num(p.dy, 2), -20, 20));
  const tr = has('translate');
  // 坐标范围：对称，至少 ±6，能放下起始点（和平移后的点）
  const R = useMemo(() => {
    let m = Math.max(Math.abs(x0), Math.abs(y0));
    if (tr) m = Math.max(m, Math.abs(x0 + dx0), Math.abs(y0 + dy0), Math.abs(dx0), Math.abs(dy0));
    return clamp(Math.ceil(m) + 1, 6, 12);
  }, [x0, y0, dx0, dy0, tr]);
  const P = useMemo(() => plane(-R, R, -R, R, W, H, 22), [R]);

  const [pos, setPos] = useState({ x: clamp(x0, -R, R), y: clamp(y0, -R, R) });
  const [d, setD] = useState({ dx: clamp(dx0, -R, R), dy: clamp(dy0, -R, R) });
  const [ref, setRef] = useState('all'); // reflect：'x' | 'y' | 'o' | 'all'
  const [anim, setAnim] = useState(null); // 平移演示进度 0..1，null = 不显示
  const raf = useRef(0);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  // 平移时让 P 和 P′ 都在图里
  const fitX = (x, ddx) => clamp(x, Math.max(-R, -R - ddx), Math.min(R, R - ddx));
  const fitY = (y, ddy) => clamp(y, Math.max(-R, -R - ddy), Math.min(R, R - ddy));
  useEffect(() => { if (tr) setPos(q => ({ x: fitX(q.x, d.dx), y: fitY(q.y, d.dy) })); }, [d.dx, d.dy]); // eslint-disable-line react-hooks/exhaustive-deps

  const svgRef = useRef(null);
  const onMove = useCallback((id, s) => {
    let x = Math.round(P.ix(s.x)), y = Math.round(P.iy(s.y));
    x = clamp(x, -R, R); y = clamp(y, -R, R);
    if (tr) { x = fitX(x, d.dx); y = fitY(y, d.dy); }
    setPos(q => (q.x === x && q.y === y ? q : { x, y }));
    setAnim(null);
  }, [P, R, tr, d.dx, d.dy]); // eslint-disable-line react-hooks/exhaustive-deps
  const drag = useDrag(svgRef, onMove);

  const play = () => {
    cancelAnimationFrame(raf.current);
    const t0 = performance.now(), dur = 1600;
    const step = now => {
      const t = Math.min(1, (now - t0) / dur);
      setAnim(t);
      if (t < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  };

  const { x, y } = pos;
  const X = P.X, Y = P.Y;
  const q = quad(x, y);

  // —— 说明文字 ——
  const lines = []; // [主句, 补充]
  if (has('quadrant')) {
    if (q > 0) lines.push([`P${pt(x, y)} 在${QN[q]}`, `横坐标 ${x > 0 ? '> 0' : '< 0'}，纵坐标 ${y > 0 ? '> 0' : '< 0'}`]);
    else if (q === 0) lines.push([`P${pt(x, y)} 是原点`, '原点不属于任何象限']);
    else lines.push([`P${pt(x, y)} 在 ${y === 0 ? 'x' : 'y'} 轴上`, '坐标轴上的点不属于任何象限']);
  }
  const refl = { x: [x, -y], y: [-x, y], o: [-x, -y] };
  const reflName = { x: '关于 x 轴', y: '关于 y 轴', o: '关于原点' };
  const reflRule = { x: '横坐标不变，纵坐标互为相反数', y: '纵坐标不变，横坐标互为相反数', o: '横、纵坐标都互为相反数' };
  if (has('reflect')) {
    if (ref === 'all') {
      lines.push([`P${pt(x, y)} 的对称点`, ...['x', 'y', 'o'].map(k => `${reflName[k]}：${pt(...refl[k])}，${reflRule[k]}`)]);
    } else {
      lines.push([`P${pt(x, y)} → P′${pt(...refl[ref])}`, `${reflName[ref]}对称：${reflRule[ref]}`]);
    }
  }
  if (tr) {
    const hx = d.dx === 0 ? '左右不动' : `向${d.dx > 0 ? '右' : '左'}平移 ${Math.abs(d.dx)}：横坐标 ${d.dx > 0 ? '+' : '−'} ${Math.abs(d.dx)}`;
    const hy = d.dy === 0 ? '上下不动' : `向${d.dy > 0 ? '上' : '下'}平移 ${Math.abs(d.dy)}：纵坐标 ${d.dy > 0 ? '+' : '−'} ${Math.abs(d.dy)}`;
    lines.push([`${pt(x, y)} → ${pt(x + d.dx, y + d.dy)}`, hx, hy]);
  }
  if (has('distance')) {
    const sq = x * x + y * y;
    lines.push([`|OP| = √(${fmt(x)}² + ${fmt(y)}²) = ${rootStr(sq)}`, `P 到 x 轴的距离 = |${fmt(y)}| = ${Math.abs(y)}，到 y 轴的距离 = |${fmt(x)}| = ${Math.abs(x)}`]);
  }
  if (!lines.length) lines.push([`P${pt(x, y)}`, `横坐标是 ${fmt(x)}，纵坐标是 ${fmt(y)}`]);

  // 平移演示：先横着走，再竖着走
  let ghost = null;
  if (tr && anim != null) {
    const a = anim, h = Math.abs(d.dx), v = Math.abs(d.dy), tot = h + v || 1, s = a * tot;
    const gx = x + Math.sign(d.dx) * Math.min(s, h), gy = y + Math.sign(d.dy) * Math.max(0, s - h);
    ghost = { gx, gy };
  }

  const qx = q === 1 || q === 4 ? 0 : -R, qy = q === 1 || q === 2 ? R : 0;

  return (
    <Frame>
      <Svg w={W} h={H} svgRef={svgRef} style={{ touchAction: 'none' }}>
        <rect x={0} y={0} width={W} height={H} fill="#fff" onPointerDown={drag('P')} />
        {has('quadrant') && q > 0 && <rect x={X(qx)} y={Y(qy)} width={X(qx + R) - X(qx)} height={Y(qy - R) - Y(qy)} fill={K.soft} pointerEvents="none" />}
        <g pointerEvents="none">
          <Axes P={P} x0={-R} x1={R} y0={-R} y1={R} />
          <text x={X(R) - 2} y={Y(0) - 6} fontSize="13" fill={K.mute} textAnchor="end">x</text>
          <text x={X(0) + 6} y={Y(R) + 10} fontSize="13" fill={K.mute}>y</text>
          {has('quadrant') && [[1, 0.6 * R, 0.84 * R], [2, -0.6 * R, 0.84 * R], [3, -0.6 * R, -0.84 * R], [4, 0.6 * R, -0.84 * R]].map(([k, a, b]) => (
            <g key={k}>
              <text x={X(a)} y={Y(b)} fontSize="14" fill={q === k ? K.acc : K.mute} fontWeight={q === k ? 700 : 400} textAnchor="middle">{QN[k]}</text>
              <text x={X(a)} y={Y(b) + 17} fontSize="12" fill={q === k ? K.acc : K.mute} textAnchor="middle">{['', '(+, +)', '(−, +)', '(−, −)', '(+, −)'][k]}</text>
            </g>
          ))}

          {/* 到两轴的虚线 */}
          {x !== 0 && <line x1={X(x)} y1={Y(y)} x2={X(x)} y2={Y(0)} stroke={has('distance') ? K.blue : K.mute} strokeWidth={has('distance') ? 2 : 1.2} strokeDasharray="4 4" />}
          {y !== 0 && <line x1={X(x)} y1={Y(y)} x2={X(0)} y2={Y(y)} stroke={has('distance') ? K.warm : K.mute} strokeWidth={has('distance') ? 2 : 1.2} strokeDasharray="4 4" />}
          {!has('distance') && x !== 0 && <text x={X(x)} y={Y(0) + (y >= 0 ? 30 : -22)} fontSize="13" fontWeight="600" fill={K.acc} textAnchor="middle">{fmt(x)}</text>}
          {!has('distance') && y !== 0 && <text x={X(0) + (x >= 0 ? -24 : 24)} y={Y(y) + 4} fontSize="13" fontWeight="600" fill={K.acc} textAnchor="middle">{fmt(y)}</text>}

          {has('distance') && (x !== 0 || y !== 0) && (
            <g>
              <line x1={X(0)} y1={Y(0)} x2={X(x)} y2={Y(y)} stroke={K.acc} strokeWidth={2.5} />
              {x !== 0 && <text x={X(x) + (x > 0 ? 6 : -6)} y={(Y(y) + Y(0)) / 2 + 4} fontSize="13" fill={K.blue} fontWeight="600" textAnchor={x > 0 ? 'start' : 'end'}>{Math.abs(y)}</text>}
              {y !== 0 && <text x={(X(x) + X(0)) / 2} y={Y(y) + (y > 0 ? -7 : 16)} fontSize="13" fill={K.warm} fontWeight="600" textAnchor="middle">{Math.abs(x)}</text>}
            </g>
          )}

          {has('reflect') && ['x', 'y', 'o'].filter(k => ref === 'all' || ref === k).map(k => {
            const [rx, ry] = refl[k];
            return (
              <g key={k}>
                <line x1={X(x)} y1={Y(y)} x2={X(rx)} y2={Y(ry)} stroke={K.warm} strokeWidth={1.3} strokeDasharray="3 4" />
                <Dot x={X(rx)} y={Y(ry)} color={K.warm} />
                <Lab P={P} x={rx} y={ry} color={K.warm}>{ref === 'all' ? pt(rx, ry) : `P′${pt(rx, ry)}`}</Lab>
              </g>
            );
          })}

          {tr && (
            <g>
              {d.dx !== 0 && <Arrow x1={X(x)} y1={Y(y)} x2={X(x + d.dx)} y2={Y(y)} color={K.warm} w={1.6} dash="5 4" />}
              {d.dy !== 0 && <Arrow x1={X(x + d.dx)} y1={Y(y)} x2={X(x + d.dx)} y2={Y(y + d.dy)} color={K.warm} w={1.6} dash="5 4" />}
              {d.dx !== 0 && <text x={(X(x) + X(x + d.dx)) / 2} y={Y(y) + (d.dy > 0 ? 17 : -8)} fontSize="13" fill={K.warm} textAnchor="middle">{d.dx > 0 ? '右' : '左'} {Math.abs(d.dx)}</text>}
              {d.dy !== 0 && <text x={X(x + d.dx) + (d.dx >= 0 ? 7 : -7)} y={(Y(y) + Y(y + d.dy)) / 2 + 4} fontSize="13" fill={K.warm} textAnchor={d.dx >= 0 ? 'start' : 'end'}>{d.dy > 0 ? '上' : '下'} {Math.abs(d.dy)}</text>}
              {(d.dx !== 0 || d.dy !== 0) && <Dot x={X(x + d.dx)} y={Y(y + d.dy)} color={K.warm} />}
              {(d.dx !== 0 || d.dy !== 0) && <Lab P={P} x={x + d.dx} y={y + d.dy} color={K.warm}>{`P′${pt(x + d.dx, y + d.dy)}`}</Lab>}
              {ghost && <circle cx={X(ghost.gx)} cy={Y(ghost.gy)} r={7} fill={K.warm} opacity={0.85} />}
            </g>
          )}
          {!has('reflect') && !(tr && (d.dx || d.dy)) && <Lab P={P} x={x} y={y}>{`P${pt(x, y)}`}</Lab>}
          {(has('reflect') || (tr && (d.dx || d.dy))) && <Lab P={P} x={x} y={y}>P</Lab>}
        </g>
        <Handle x={X(x)} y={Y(y)} onPointerDown={drag('P')} />
      </Svg>

      <Readout>{lines[0][0]}</Readout>
      {lines[0].slice(1).map((t, i) => <Note key={'a' + i}>{t}</Note>)}
      {lines.slice(1).map((l, i) => (
        <div key={'l' + i}>
          <Note><b style={{ color: K.ink }}>{l[0]}</b></Note>
          {l.slice(1).map((t, j) => <Note key={j}>{t}</Note>)}
        </div>
      ))}

      {has('reflect') && (
        <Row>
          <Btn on={ref === 'x'} onClick={() => setRef('x')}>关于 x 轴</Btn>
          <Btn on={ref === 'y'} onClick={() => setRef('y')}>关于 y 轴</Btn>
          <Btn on={ref === 'o'} onClick={() => setRef('o')}>关于原点</Btn>
          <Btn on={ref === 'all'} onClick={() => setRef('all')}>全部</Btn>
        </Row>
      )}
      {tr && (
        <>
          <Slider label="右移" value={d.dx} min={-R} max={R} onChange={v => { setD(o => ({ ...o, dx: v })); setAnim(null); }} />
          <Slider label="上移" value={d.dy} min={-R} max={R} onChange={v => { setD(o => ({ ...o, dy: v })); setAnim(null); }} />
          <Row><Btn onClick={play}>演示平移</Btn></Row>
        </>
      )}
      <Note>拖动点 P（也可以直接点格子）</Note>
    </Frame>
  );
}
