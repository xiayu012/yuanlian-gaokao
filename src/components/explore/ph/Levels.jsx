'use client';
// levels：氢原子能级 En = −13.6/n² eV，选跃迁看光子能量。参数 n(4) 初始能级。纵向间距是示意，能量值是真的。
import { useState } from 'react';
import { K, num, clamp, fmt, Frame, Svg, Readout, Note, Row, Btn, Slider } from '../common';

const W = 340, H = 198, L = 52, R = 272, INF = 7;
const YY = { 1: 184, 2: 132, 3: 98, 4: 76, 5: 56, 6: 36, 7: 15 };
const EN = n => (n >= INF ? 0 : -13.6 / (n * n));
const nm = n => (n >= INF ? '∞' : String(n));

function VArrow({ x, y1, y2, c, w = 2, op = 1 }) {
  const u = Math.sign(y2 - y1), hb = Math.min(9, Math.abs(y2 - y1) * 0.5);
  return <g opacity={op}><line x1={x} x2={x} y1={y1} y2={y2 - u * hb} stroke={c} strokeWidth={w} /><polygon points={`${x},${y2} ${x - hb / 2},${y2 - u * hb} ${x + hb / 2},${y2 - u * hb}`} fill={c} /></g>;
}

export default function Levels({ p }) {
  p = p || {};
  const n0 = clamp(Math.round(num(p.n, 4)), 1, 6);
  const [a, setA] = useState(n0);
  const [b, setB] = useState(n0 === 1 ? 2 : n0 === 2 ? 1 : 2);
  const [all, setAll] = useState(false);
  const dE = Math.abs(EN(a) - EN(b)), down = b < a, ion = b === INF;
  const lam = dE > 0 ? 1240 / dE : 0, nu = dE / 0.4136;
  const zone = lam < 400 ? '紫外线' : lam <= 760 ? '可见光' : '红外线';
  const pairs = []; for (let i = a; i > 1; i--) for (let j = i - 1; j >= 1; j--) pairs.push([i, j]);
  const cnt = (a * (a - 1)) / 2, gap = Math.min(26, 208 / Math.max(1, cnt));
  const lx = 162;

  let note;
  if (a === b) note = '再选另一个能级';
  else if (ion) note = `光子能量 ≥ ${fmt(dE)} eV 都能让它电离，多的变成电子动能`;
  else note = `ν ≈ ${fmt(nu)}×10¹⁴ Hz，λ ≈ ${fmt(lam, 0)} nm，${zone}`;
  return (
    <Frame>
      <Svg w={W} h={H}>
        {[1, 2, 3, 4, 5, 6, 7].map(n => {
          const on = n === a || n === b, c = n === a ? K.acc : n === b ? K.warm : K.ink;
          return (
            <g key={n} style={{ cursor: 'pointer' }} onClick={() => setB(n)}>
              <rect x={0} y={YY[n] - (n >= 3 ? 10 : 17)} width={W} height={n >= 3 ? 20 : 30} fill="transparent" />
              <line x1={L} x2={R} y1={YY[n]} y2={YY[n]} stroke={on ? c : K.mute} strokeWidth={on ? 2.8 : 1.4} strokeDasharray={n === INF ? '5 4' : undefined} />
              <text x={L - 6} y={YY[n] + 5} fontSize="13" fontWeight={on ? 700 : 400} fill={c} textAnchor="end">n={nm(n)}</text>
              <text x={R + 6} y={YY[n] + 5} fontSize="13" fontWeight={on ? 700 : 400} fill={c}>{fmt(EN(n))} eV</text>
            </g>
          );
        })}
        <g pointerEvents="none">
          {all && pairs.map(([i, j], k) => {
            const sel = i === a && j === b;
            return <VArrow key={i + '-' + j} x={lx + (k - (cnt - 1) / 2) * gap} y1={YY[i]} y2={YY[j]} c={sel ? K.warm : K.acc2} w={sel ? 3 : 1.8} op={sel ? 1 : 0.75} />;
          })}
          {(!all || b > a) && a !== b && <VArrow x={lx} y1={YY[a]} y2={YY[b]} c={down ? K.warm : K.blue} w={3} />}
          {!all && a !== b && Math.min(a, b) === 1 &&
            <text x={lx + 10} y={163} fontSize="14" fontWeight="600" fill={down ? K.warm : K.blue}>{fmt(dE)} eV</text>}
          {!all && Math.min(a, b) === 2 && a !== b && <text x={lx + 10} y={120} fontSize="14" fontWeight="600" fill={down ? K.warm : K.blue}>{fmt(dE)} eV</text>}
        </g>
      </Svg>
      <Readout>{a === b ? `停在 n=${a}` : `${nm(a)} → ${nm(b)}：${down ? '放出' : ion ? '电离至少要' : '吸收'} ${fmt(dE)} eV${ion ? '' : ' 光子'}`}</Readout>
      <Note>{note}</Note>
      {all && <Note>{a === 1 ? '基态不会自发放出光子' : `一群原子最多放出 ${cnt} 种光子，一个原子最多 ${a - 1} 种`}</Note>}
      <Slider label="从 n" value={a} min={1} max={6} step={1} onChange={z => setA(Math.round(z))} />
      <Slider label="到 n" value={b} min={1} max={7} step={1} onChange={z => setB(Math.round(z))} show={nm} />
      <Row><Btn on={all} onClick={() => setAll(v => !v)}>一群原子的全部谱线</Btn></Row>
    </Frame>
  );
}
