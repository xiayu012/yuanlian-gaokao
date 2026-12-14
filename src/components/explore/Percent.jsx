'use client';
// 百格图：百分数、小数、分数互化。参数 p(35) show(["fraction","decimal"])
import { useCallback, useRef, useState } from 'react';
import { K, num, clamp, fmt, Frame, Svg, Readout, Note, Slider, useDrag } from './common';

const W = 340, C = 25, GX = (W - 10 * C) / 2, GY = 8, H = GY + 10 * C + 8;
const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };

// 竖排分数（HTML，放在读数里）
function Fr({ n, d }) {
  return (
    <span style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', verticalAlign: 'middle', lineHeight: 1.15, margin: '0 3px', fontSize: '0.9em' }}>
      <span>{n}</span>
      <span style={{ borderTop: '2px solid currentColor', padding: '0 3px' }}>{d}</span>
    </span>
  );
}

export default function Percent({ p }) {
  const q = p && typeof p === 'object' ? p : {};
  let p0 = num(q.p, 35); if (!Number.isFinite(p0)) p0 = 35;
  p0 = Math.round(clamp(p0, 0, 100) * 10) / 10;
  const show = Array.isArray(q.show) ? q.show.map(String) : typeof q.show === 'string' ? [q.show] : ['fraction', 'decimal'];
  const showF = show.includes('fraction'), showD = show.includes('decimal');

  const [v, setV] = useState(p0);
  const svgRef = useRef(null);
  const onMove = useCallback((id, pt) => {
    const col = Math.floor((pt.x - GX) / C), row = Math.floor((pt.y - GY) / C);
    if (pt.y < GY || row < 0) { setV(0); return; }
    if (row > 9) { setV(100); return; }
    if (pt.x < GX) { setV(row * 10); return; }
    setV(clamp(row * 10 + clamp(col, 0, 9) + 1, 0, 100));
  }, []);
  const drag = useDrag(svgRef, onMove);

  const cells = [];
  for (let i = 0; i < 100; i++) {
    const r = Math.floor(i / 10), c = i % 10;
    const fill = clamp(v - i, 0, 1); // 这一格涂了多少（允许半格）
    cells.push({ i, x: GX + c * C, y: GY + r * C, fill });
  }

  const vi = Math.round(v * 10) / 10;
  const isInt = Math.abs(vi - Math.round(vi)) < 1e-9;
  const g = isInt ? gcd(Math.round(vi), 100) : 1;
  const rows = Math.floor(vi / 10), rest = Math.round((vi - rows * 10) * 10) / 10;

  let main;
  if (!showF && !showD) main = `涂了 ${fmt(vi, 1)} 格`;
  else main = (
    <>
      {fmt(vi, 1)}%
      {showF && isInt && <> = <Fr n={Math.round(vi)} d={100} />{g > 1 && <> = {100 / g === 1 ? Math.round(vi) / g : <Fr n={Math.round(vi) / g} d={100 / g} />}</>}</>}
      {showF && !isInt && <> = <Fr n={fmt(vi, 1)} d={100} /></>}
      {showD && <> = {fmt(vi / 100, 3)}</>}
    </>
  );
  let note;
  if (!showF && !showD) note = `一共 100 格，还空 ${fmt(100 - vi, 1)} 格`;
  else {
    const parts = [];
    if (rows) parts.push(`${rows} 整行`);
    if (rest) parts.push(`${fmt(rest, 1)} 格`);
    note = (parts.length ? parts.join(' + ') + '。' : '') + (showD ? '一行 = 10% = 0.1，一格 = 1% = 0.01' : '一行 = 10%，一格 = 1%');
  }

  return (
    <Frame>
      <Svg w={W} h={H} svgRef={svgRef} style={{ touchAction: 'none' }}>
        <g onPointerDown={drag('g')} style={{ cursor: 'pointer', touchAction: 'none' }}>
          <rect x={GX} y={GY} width={10 * C} height={10 * C} fill="#fff" />
          {cells.map(c => (
            <g key={c.i}>
              {c.fill > 0 && <rect x={c.x} y={c.y} width={C * c.fill} height={C} fill={K.acc2} opacity="0.85" />}
              <rect x={c.x} y={c.y} width={C} height={C} fill="none" stroke={K.line} strokeWidth="1" />
            </g>
          ))}
          {/* 每 10 格一行，粗一点的行线 */}
          {Array.from({ length: 11 }, (_, k) => <line key={'h' + k} x1={GX} x2={GX + 10 * C} y1={GY + k * C} y2={GY + k * C} stroke={k % 10 === 0 ? K.ink : K.mute} strokeWidth={k % 10 === 0 ? 1.6 : 0.8} />)}
          <line x1={GX} x2={GX} y1={GY} y2={GY + 10 * C} stroke={K.ink} strokeWidth="1.6" />
          <line x1={GX + 10 * C} x2={GX + 10 * C} y1={GY} y2={GY + 10 * C} stroke={K.ink} strokeWidth="1.6" />
        </g>
      </Svg>
      <Readout>{main}</Readout>
      <Note>{note}</Note>
      <Slider label="涂色" value={vi} min={0} max={100} step={1} onChange={x => setV(x)} show={x => fmt(x, 1) + ' 格'} />
    </Frame>
  );
}
