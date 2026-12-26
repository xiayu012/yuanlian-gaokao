'use client';
// magnet：磁感线，拖小磁针看它停下来的方向（不计地磁场）。
// 参数：mode "bar" 条形磁铁 / "wire" 通电直导线（俯视截面） / "solenoid" 通电螺线管；I 1 或 -1（bar 时是调换磁极）
import { useCallback, useId, useMemo, useRef, useState } from 'react';
import { K, num, clamp, Frame, Svg, Readout, Note, Row, Btn, useDrag } from '../common';

const W = 340;
const T = ({ x, y, children, c = K.ink, a = 'middle', s = 15, b = 700 }) => (
  <text x={x} y={y} fontSize={s} fill={c} fontWeight={b} textAnchor={a} stroke="#fff" strokeWidth={3.5} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>{children}</text>
);
const CX = 170;
const CONF = { bar: { cy: 125, H: 250 }, wire: { cy: 130, H: 260 }, solenoid: { cy: 112, H: 262 } };
// 螺线管：正面的导线从 (TX[i], +a) 斜到 (TX[i]+d/2, −a)；算磁场时按竖直的一匝匝线圈算
const NT = 9, SD = 15, SA = 27, TX = Array.from({ length: NT }, (_, i) => (i - (NT - 1) / 2) * SD - SD / 4);
const BP = 54; // 条形磁铁的磁极到中心的距离

// 磁场方向和大小（x 向右，y 向上，原点在中心）；I=1：bar 的 N 极在左，wire 电流向外，solenoid 的 N 极在右
function field(mode, I, x, y) {
  if (mode === 'wire') { const r2 = x * x + y * y || 1; return [(-I * y) / r2, (I * x) / r2]; }
  if (mode === 'bar') {
    const f = (px, q) => { const dx = x - px, r3 = Math.max(1, Math.hypot(dx, y)) ** 3; return [(q * dx) / r3, (q * y) / r3]; };
    const a = f(-BP, I), b = f(BP, -I); return [a[0] + b[0], a[1] + b[1]];
  }
  let bx = 0, by = 0;
  const add = (px, py, i) => { const dx = x - px, dy = y - py, r2 = Math.max(4, dx * dx + dy * dy); bx += (-i * dy) / r2; by += (i * dx) / r2; };
  for (const t of TX) { add(t + SD / 4, SA, I); add(t + SD / 4, -SA, -I); }
  return [bx, by];
}
// 从 (x,y) 出发沿磁场（sg=1）或逆着磁场（sg=-1）描线
function trace(mode, x, y, sg, stop) {
  const o = [[x, y]];
  for (let k = 0; k < 900; k++) {
    const far = Math.hypot(x, y), h = clamp(far * 0.02, 1.6, 18) * sg;
    const n = (a, b) => { const v = field(mode, 1, a, b), l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
    const k1 = n(x, y), k2 = n(x + (k1[0] * h) / 2, y + (k1[1] * h) / 2);
    const px = x; x += k2[0] * h; y += k2[1] * h; o.push([x, y]);
    if (far > 1600 || stop(x, y, px)) break;
  }
  return o;
}
function linesOf(mode) {
  if (mode === 'wire') return [];
  if (mode === 'bar') return [12, 32, 54, 78, 104, 134, 164].flatMap(d => [d, -d]).map(d => { const a = (d * Math.PI) / 180; return trace('bar', -BP + 5 * Math.cos(a), 5 * Math.sin(a), 1, (x, y) => Math.hypot(x - BP, y) < 5); });
  return [0, 6, -6, 12, -12, 17, -17].map(y0 => {
    const st = (x, y, px) => px * x <= 0 && Math.abs(y) > SA + 4; // 在外侧转到正上（下）方就停，另一半由反向描线补上
    return trace('solenoid', 0, y0, -1, st).reverse().concat(trace('solenoid', 0, y0, 1, st).slice(1));
  });
}
const DIRS = ['右', '右上', '上', '左上', '左', '左下', '下', '右下'];

export default function Magnet({ p = {} }) {
  p = p && typeof p === 'object' ? p : {};
  const mode = ['bar', 'wire', 'solenoid'].includes(p.mode) ? p.mode : 'bar';
  const { cy, H } = CONF[mode];
  const [I, setI] = useState(num(p.I, 1) < 0 ? -1 : 1);
  const [c, setC] = useState(mode === 'wire' ? [62, 38] : mode === 'bar' ? [0, 62] : [-118, 40]);
  const svgRef = useRef(null), clip = 'mg' + useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const lines = useMemo(() => linesOf(mode), [mode]);
  const onMove = useCallback((id, s) => {
    let x = clamp(s.x, 18, W - 18) - CX, y = cy - clamp(s.y, 18, (mode === 'solenoid' ? 206 : H - 18));
    if (mode === 'bar' && Math.abs(x) < 82 && Math.abs(y) < 36) { if (Math.abs(x) > 68) x = Math.sign(x) * 82; else y = (y < 0 ? -1 : 1) * 36; }
    if (mode === 'wire') { const r = Math.hypot(x, y); if (r < 30) { const k = 30 / (r || 1); x = r ? x * k : 30; y *= k; } }
    if (mode === 'solenoid' && Math.abs(x) < 84) { const a = Math.abs(y), g = y < 0 ? -1 : 1; if (a > 10 && a < 46) y = g * (a < 27 ? 10 : 46); }
    setC([x, y]);
  }, [mode, cy, H]);
  const drag = useDrag(svgRef, onMove);

  const B = field(mode, I, c[0], c[1]), ang = Math.atan2(B[1], B[0]), name = DIRS[((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8];
  const X = x => CX + x, Y = y => cy - y;
  const head = (x, y, a, k) => <polygon key={k} transform={`translate(${X(x).toFixed(1)} ${Y(y).toFixed(1)}) rotate(${((-a * 180) / Math.PI).toFixed(1)})`} points="7,0 -5,-5 -5,5" fill={K.acc} />;
  const seen = q => Math.abs(q[0]) < W / 2 - 8 && Y(q[1]) > 8 && Y(q[1]) < H - 8;

  // 每条线上放箭头的位置
  const arrows = [];
  lines.forEach((l, i) => {
    const put = k => { const q = l[k]; if (!q || !seen(q)) return; const b = field(mode, I, q[0], q[1]); arrows.push(head(q[0], q[1], Math.atan2(b[1], b[0]), i + '-' + k)); };
    if (mode === 'bar') { const m = Math.round(l.length / 2); if (seen(l[m]) && Math.abs(l[m][1]) > 24) put(m); else { const a = l.findIndex(q => Math.hypot(q[0] + BP, q[1]) > 58); put(a); put(l.length - 1 - a); } }
    else { const out = l.map((q, k) => [q, k]).filter(([q]) => Math.abs(q[0]) > 76 && seen(q)); const R = out.filter(([q]) => q[0] > 98 && q[0] < 108)[0], Lf = out.filter(([q]) => q[0] < -98 && q[0] > -108)[0]; if (R) put(R[1]); if (Lf) put(Lf[1]); const tp = l.findIndex(q => Math.abs(q[0]) < 6 && Math.abs(q[1]) > SA + 8); if (tp >= 0 && Y(l[tp][1]) < 205) put(tp); }
  });

  let body = null, notes = [];
  if (mode === 'bar') {
    body = (
      <g>
        <rect x={X(-64)} y={Y(17)} width={64} height={34} fill={I > 0 ? K.bad : K.blue} /><rect x={X(0)} y={Y(17)} width={64} height={34} fill={I > 0 ? K.blue : K.bad} />
        {[[-44, I > 0 ? 'N' : 'S'], [44, I > 0 ? 'S' : 'N']].map(([x, t]) => <text key={x} x={X(x)} y={Y(0) + 7} fontSize="20" fontWeight="700" fill="#fff" textAnchor="middle">{t}</text>)}
      </g>
    );
    notes = ['外部磁感线从 N 极到 S 极；线越密，磁场越强', '小磁针 N 极的指向，就是该点的磁场方向'];
  } else if (mode === 'wire') {
    const rs = [26, 40, 62, 94];
    body = (
      <g>
        {rs.map(r => <circle key={r} cx={CX} cy={cy} r={r} fill="none" stroke={K.acc} strokeWidth={1.5} />)}
        {rs.flatMap((r, i) => [0.25, 1.25].map(k => { const a = (k + i * 0.12) * Math.PI; return head(r * Math.cos(a), r * Math.sin(a), a + (I * Math.PI) / 2, r + '-' + k); }))}
        <circle cx={CX} cy={cy} r={13} fill={K.warmSoft} stroke={K.warm} strokeWidth={2.4} />
        {I > 0 ? <circle cx={CX} cy={cy} r={4} fill={K.warm} /> : <path d={`M ${CX - 6} ${cy - 6} l 12 12 M ${CX + 6} ${cy - 6} l -12 12`} stroke={K.warm} strokeWidth={2.6} />}
        <T x={10} y={20} a="start" s={14} c={K.warm}>电流垂直纸面向{I > 0 ? '外' : '里'}</T>
      </g>
    );
    notes = [`磁感线是同心圆，${I > 0 ? '逆' : '顺'}时针；越靠近导线磁场越强`, '右手握导线，拇指指电流，四指指磁感线的方向'];
  } else {
    const bL = TX[0] - SD / 2, bR = TX[NT - 1] + SD / 2, by = 238;
    body = (
      <g>
        <rect x={X(-70)} y={Y(SA)} width={140} height={SA * 2} fill={K.grid} fillOpacity={0.5} stroke={K.mute} strokeWidth={1.2} />
        {TX.map(t => <line key={'b' + t} x1={X(t - SD / 2)} y1={Y(-SA)} x2={X(t)} y2={Y(SA)} stroke={K.warm} strokeOpacity={0.35} strokeWidth={1.6} strokeDasharray="3 3" />)}
      </g>
    );
    body = [body, (
      <g key="f">
        <path d={`M ${X(bL)} ${Y(-SA)} V ${by} H 162 M 172 ${by} H ${X(bR)} V ${Y(-SA)}`} fill="none" stroke={K.warm} strokeWidth={2.2} />
        {TX.map((t, i) => <g key={t}><line x1={X(t)} y1={Y(SA)} x2={X(t + SD / 2)} y2={Y(-SA)} stroke={K.warm} strokeWidth={2.6} />{i % 2 === 0 && <polygon transform={`translate(${X(t + SD / 4)} ${cy}) rotate(${I > 0 ? 82 : -98})`} points="7,0 -5,-5.5 -5,5.5" fill={K.warm} />}</g>)}
        <polygon transform={`translate(${X(bL)} 192) rotate(${I > 0 ? -90 : 90})`} points="7,0 -5,-5.5 -5,5.5" fill={K.warm} />
        <polygon transform={`translate(${X(bR)} 192) rotate(${I > 0 ? 90 : -90})`} points="7,0 -5,-5.5 -5,5.5" fill={K.warm} />
        <rect x={164} y={by - 15} width={6} height={30} fill="#fff" />
        <line x1={162} x2={162} y1={I > 0 ? by - 13 : by - 7} y2={I > 0 ? by + 13 : by + 7} stroke={K.ink} strokeWidth={I > 0 ? 1.8 : 4} />
        <line x1={172} x2={172} y1={I > 0 ? by - 7 : by - 13} y2={I > 0 ? by + 7 : by + 13} stroke={K.ink} strokeWidth={I > 0 ? 4 : 1.8} />
        <T x={149} y={by - 7}>{I > 0 ? '+' : '−'}</T><T x={186} y={by - 7}>{I > 0 ? '−' : '+'}</T>
        <T x={X(-82)} y={cy + 7} s={20} c={I > 0 ? K.blue : K.bad}>{I > 0 ? 'S' : 'N'}</T><T x={X(82)} y={cy + 7} s={20} c={I > 0 ? K.bad : K.blue}>{I > 0 ? 'N' : 'S'}</T>
      </g>
    )];
    notes = ['右手握螺线管，四指顺着电流，拇指指向 N 极', '外部从 N 到 S，内部从 S 到 N，磁感线闭合'];
  }
  const na = ((-ang * 180) / Math.PI).toFixed(1), px = X(c[0]), py = Y(c[1]);
  const pl = (
    <g clipPath={`url(#${clip})`}>
      {lines.map((l, i) => <polyline key={i} points={l.filter(q => Math.abs(q[0]) < 420 && Math.abs(q[1]) < 420).map(q => `${X(q[0]).toFixed(1)},${Y(q[1]).toFixed(1)}`).join(' ')} fill="none" stroke={K.acc} strokeWidth={1.5} />)}
      {arrows}
    </g>
  );
  return (
    <Frame>
      <Svg w={W} h={H} svgRef={svgRef}>
        <defs><clipPath id={clip}><rect x={0} y={0} width={W} height={H} /></clipPath></defs>
        {mode === 'solenoid' ? <>{body[0]}{pl}{body[1]}</> : <>{pl}{body}</>}
        <g style={{ cursor: 'grab', touchAction: 'none' }} onPointerDown={drag('c')}>
          <circle cx={px} cy={py} r={26} fill="transparent" />
          <circle cx={px} cy={py} r={16} fill="#fff" stroke={K.ink} strokeWidth={1.8} />
          <g transform={`translate(${px.toFixed(1)} ${py.toFixed(1)}) rotate(${na})`}><polygon points="13,0 0,-4.5 0,4.5" fill={K.bad} /><polygon points="-13,0 0,-4.5 0,4.5" fill={K.blue} /></g>
        </g>
      </Svg>
      <Readout>小磁针 N 极（红）指向{name}</Readout>
      {notes.map((t, i) => <Note key={i}>{t}</Note>)}
      <Row><Btn onClick={() => setI(-I)}>{mode === 'bar' ? '调换磁极' : '改变电流方向'}</Btn></Row>
      <Note>拖动小磁针</Note>
    </Frame>
  );
}
