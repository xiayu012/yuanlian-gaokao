'use client';
// balls：两个用绝缘细线挂着的轻质小球，换它们带的电，看互相推开还是靠近。参数：a、b（1 正电 / -1 负电 / 0 不带电）
import { useState } from 'react';
import { K, num, clamp, Frame, Svg, Readout, Note, Row, Btn, Slider } from '../common';

const W = 340, H = 216, TOP = 26, LEN = 120, R = 15;
const COL = q => (q > 0 ? K.bad : q < 0 ? K.blue : K.mute);
const NAME = q => (q > 0 ? '正电' : q < 0 ? '负电' : '不带电');

export default function Balls({ p }) {
  p = p || {};
  const s0 = v => Math.sign(num(v, 1));
  const [a, setA] = useState(s0(p.a)), [b, setB] = useState(p.b === undefined ? -1 : s0(p.b));
  const [d, setD] = useState(5);
  const gap = 60 + d * 14, xa = W / 2 - gap / 2, xb = W / 2 + gap / 2; // 悬点间距
  // 力的强弱：都带电最强；一个带电、一个不带电也会吸引（弱一些）；离得越近越强
  const kind = a && b ? (a === b ? -1 : 1) : a || b ? 1 : 0;
  const near = clamp((5.4 / (d + 3.4)) ** 2, 0.15, 1.5), raw = kind * (a && b ? 1 : 0.5) * 24 * near;
  const dx = Math.min(raw, gap / 2 - R - 3); // 吸引时向中间偏，最近到快碰上
  const px = xa + dx, qx = xb - dx, y = TOP + Math.sqrt(LEN * LEN - dx * dx);
  const arrow = (x, dir) => <g><line x1={x} y1={y + 34} x2={x + dir * 24} y2={y + 34} stroke={K.warm} strokeWidth="2.8" /><polygon points={`${x + dir * 32},${y + 34} ${x + dir * 22},${y + 29} ${x + dir * 22},${y + 39}`} fill={K.warm} /></g>;
  const ball = (x, q) => (
    <g>
      <circle cx={x} cy={y} r={R} fill={q ? COL(q) : '#fff'} stroke={q ? COL(q) : K.mute} strokeWidth="2" />
      {q !== 0 && <path d={q > 0 ? `M${x - 7} ${y}h14M${x} ${y - 7}v14` : `M${x - 7} ${y}h14`} stroke="#fff" strokeWidth="2.8" />}
    </g>
  );
  return (
    <Frame>
      <Svg w={W} h={H}>
        <line x1={W / 2 - 150} x2={W / 2 + 150} y1={TOP} y2={TOP} stroke={K.ink} strokeWidth="3" />
        {[xa, xb].map(x => <line key={x} x1={x} x2={x} y1={TOP} y2={TOP + LEN} stroke={K.line} strokeDasharray="4 4" strokeWidth="1.5" />)}
        <line x1={xa} y1={TOP} x2={px} y2={y} stroke={K.ink} strokeWidth="1.5" />
        <line x1={xb} y1={TOP} x2={qx} y2={y} stroke={K.ink} strokeWidth="1.5" />
        {ball(px, a)}{ball(qx, b)}
        {kind !== 0 && <>{arrow(px, kind)}{arrow(qx, -kind)}</>}
      </Svg>
      <Readout>{kind < 0 ? '互相排斥，细线向外偏' : kind > 0 ? '互相吸引，细线向里偏' : '没有作用，细线竖直'}</Readout>
      <Note>{a && b ? (a === b ? `都带${NAME(a)}：同种电荷互相排斥` : '一正一负：异种电荷互相吸引') : a || b ? '带电的物体能吸引不带电的轻小物体' : '两个球都不带电'}</Note>
      <Row>
        <Btn onClick={() => setA(q => (q > 0 ? -1 : q < 0 ? 0 : 1))}>左球：{NAME(a)}</Btn>
        <Btn onClick={() => setB(q => (q > 0 ? -1 : q < 0 ? 0 : 1))}>右球：{NAME(b)}</Btn>
      </Row>
      <Slider label="距离" value={d} min={2} max={9} step={1} onChange={setD} show={v => (v <= 3 ? '近' : v >= 7 ? '远' : '中')} />
    </Frame>
  );
}
