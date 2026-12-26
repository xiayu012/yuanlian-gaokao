'use client';
// mirror：平面镜成像（侧视，镜面竖直）。拖物体改变物距，看像距、像高和光路。
// 参数：d(3 cm，物体到镜面的距离)
import { useCallback, useRef, useState } from 'react';
import { K, num, clamp, fmt, Frame, Svg, Readout, Note, Row, Btn, Slider, Handle, useDrag } from '../common';

const W = 340, H = 206, CX = 170, BY = 160, U = 22; // 每格 1 cm = 22 像素
const X = x => CX + x * U, Y = y => BY - y * U;

function Arrow({ x1, y1, x2, y2, color, w = 2.4, head = 10, dash }) {
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy);
  if (L < 1) return null;
  const ux = dx / L, uy = dy / L, hb = Math.min(head, L * 0.6), bx = x2 - ux * hb, by = y2 - uy * hb, hw = hb * 0.45;
  return (
    <g>
      <line x1={x1} y1={y1} x2={bx} y2={by} stroke={color} strokeWidth={w} strokeDasharray={dash} />
      <polygon points={`${x2},${y2} ${bx - uy * hw},${by + ux * hw} ${bx + uy * hw},${by - ux * hw}`} fill={color} />
    </g>
  );
}
// 光线中段的小箭头
function Mid({ a, b, at = 0.55, color }) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, x = a[0] + dx * at, y = a[1] + dy * at;
  if (L < 26) return null;
  return <polygon points={`${x + ux * 5},${y + uy * 5} ${x - ux * 4 - uy * 4},${y - uy * 4 + ux * 4} ${x - ux * 4 + uy * 4},${y - uy * 4 - ux * 4}`} fill={color} />;
}

export default function Mirror({ p }) {
  const q = p && typeof p === 'object' ? p : {};
  const [d, setD] = useState(clamp(Math.round(num(q.d, 3) * 2) / 2, 0.5, 6));
  const [h, setH] = useState(2);
  const [rays, setRays] = useState(true);
  const svgRef = useRef(null);
  const onMove = useCallback((id, s) => setD(clamp(Math.round(((CX - s.x) / U) * 2) / 2, 0.5, 6)), []);
  const drag = useDrag(svgRef, onMove);
  const eye = [-6.5, 5.6];
  // 从像顶端 A′ 连到眼睛，和镜面的交点就是反射点
  const pts = [-0.28, 0.28].map(o => { const ex = eye[0] + 0.25, ey = eye[1] + o; const k = d / (d - ex); return { e: [X(ex), Y(ey)], m: [X(0), Y(h + (ey - h) * k)] }; });
  const A = [X(-d), Y(h)], B = [X(d), Y(h)];
  const flag = (s, x) => <path d={`M ${X(x)} ${Y(h * 0.62)} l ${s * 11} ${5} l ${-s * 11} ${5} Z`} fill={s > 0 ? K.acc : K.warm} opacity={s > 0 ? 1 : 0.65} />;
  return (
    <Frame>
      <Svg w={W} h={H} svgRef={svgRef}>
        <g pointerEvents="none">
          {Array.from({ length: 15 }, (_, i) => i - 7).map(i => <line key={'v' + i} x1={X(i)} x2={X(i)} y1={Y(6.5)} y2={BY} stroke={K.grid} />)}
          {[1, 2, 3, 4, 5, 6].map(i => <line key={'h' + i} x1={X(-7)} x2={X(7)} y1={Y(i)} y2={Y(i)} stroke={K.grid} />)}
          <line x1={X(-7)} x2={X(7)} y1={BY} y2={BY} stroke={K.mute} strokeWidth={1.4} />
          <line x1={CX} x2={CX} y1={Y(6.7)} y2={BY + 8} stroke={K.ink} strokeWidth={3} />
          {Array.from({ length: 12 }, (_, i) => <line key={i} x1={CX + 2} x2={CX + 9} y1={Y(6.4) + i * 12.4} y2={Y(6.4) + i * 12.4 - 7} stroke={K.mute} strokeWidth={1.2} />)}
          <text x={CX + 16} y={Y(6.2) + 4} fontSize="13" fill={K.mute}>平面镜</text>
          {rays && pts.map((r, i) => (
            <g key={i}>
              <line x1={A[0]} y1={A[1]} x2={r.m[0]} y2={r.m[1]} stroke={K.blue} strokeWidth={1.8} />
              <line x1={r.m[0]} y1={r.m[1]} x2={r.e[0]} y2={r.e[1]} stroke={K.blue} strokeWidth={1.8} />
              <line x1={r.m[0]} y1={r.m[1]} x2={B[0]} y2={B[1]} stroke={K.blue} strokeWidth={1.4} strokeDasharray="4 4" />
              <Mid a={A} b={r.m} color={K.blue} /><Mid a={r.m} b={r.e} at={0.5} color={K.blue} />
            </g>
          ))}
          {rays && (
            <g>
              <path d={`M ${X(eye[0]) + 7} ${Y(eye[1]) + 10} Q ${X(eye[0]) + 9} ${Y(eye[1])} ${X(eye[0]) + 7} ${Y(eye[1]) - 10} M ${X(eye[0]) - 9} ${Y(eye[1])} L ${X(eye[0]) + 9} ${Y(eye[1]) + 10} M ${X(eye[0]) - 9} ${Y(eye[1])} L ${X(eye[0]) + 9} ${Y(eye[1]) - 10}`} fill="none" stroke={K.ink} strokeWidth={1.8} strokeLinecap="round" />
              <text x={X(eye[0]) - 9} y={Y(eye[1]) + 26} fontSize="13" fill={K.mute}>眼睛</text>
            </g>
          )}
          <Arrow x1={X(-d)} y1={BY} x2={A[0]} y2={A[1]} color={K.acc} w={3.4} head={12} />
          {flag(1, -d)}
          <g opacity={0.85}><Arrow x1={X(d)} y1={BY} x2={B[0]} y2={B[1]} color={K.warm} w={3} head={12} dash="5 4" />{flag(-1, d)}</g>
          {/* 物距、像距 */}
          {[-1, 1].map(s => (
            <g key={s}>
              <line x1={X(s * d)} x2={X(s * d)} y1={BY + 3} y2={BY + 20} stroke={K.mute} strokeWidth={1} />
              <line x1={X(s * d)} x2={CX} y1={BY + 14} y2={BY + 14} stroke={s < 0 ? K.acc : K.warm} strokeWidth={2} />
              <text x={CX + s * Math.max((d * U) / 2, 26)} y={BY + 34} fontSize="14" fontWeight="600" fill={s < 0 ? K.acc : K.warm} textAnchor="middle">{fmt(d)} cm</text>
            </g>
          ))}
          <text x={B[0] + 9} y={B[1] - 3} fontSize="15" fontWeight="600" fill={K.warm} style={{ paintOrder: 'stroke' }} stroke="#fff" strokeWidth={4}>A′</text>
          <text x={A[0] - 13} y={A[1] + 18} fontSize="15" fontWeight="600" fill={K.acc} textAnchor="end" style={{ paintOrder: 'stroke' }} stroke="#fff" strokeWidth={4}>A</text>
        </g>
        <Handle x={A[0]} y={A[1]} r={5} onPointerDown={drag('o')} />
      </Svg>
      <Readout>{`像距 = 物距 = ${fmt(d)} cm，虚像`}</Readout>
      <Note>{rays ? `像高 = 物高 = ${fmt(h)} cm；反射光线反向延长交于 A′` : `像高 = 物高 = ${fmt(h)} cm；像与物的连线垂直镜面`}</Note>
      <Slider label="物距" value={d} min={0.5} max={6} step={0.5} onChange={setD} show={v => `${fmt(v)} cm`} />
      <Slider label="物高" value={h} min={1} max={3} step={0.5} onChange={setH} show={v => `${fmt(v)} cm`} />
      <Row><Btn on={rays} onClick={() => setRays(!rays)}>看光路</Btn></Row>
    </Frame>
  );
}
