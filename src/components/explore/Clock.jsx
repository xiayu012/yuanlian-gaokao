'use client';
// 钟表：read 拖分针（或时针）看时间；elapsed 从开始时刻拖到结束时刻，看经过了多少时间。
import { useCallback, useRef, useState } from 'react';
import { Frame, Svg, Readout, Note, Row, Btn, Handle, useDrag, K, num, clamp } from './common';

const W = 340, CX = 170, CY = 146, R = 128;
const int = (v, d, lo, hi) => { const x = Math.round(num(v, d)); return clamp(Number.isFinite(x) ? x : d, lo, hi); };
const pad = v => String(v).padStart(2, '0');
const pt = (deg, len) => { const a = (deg * Math.PI) / 180; return [CX + len * Math.sin(a), CY - len * Math.cos(a)]; };
const mod = (v, m) => ((v % m) + m) % m;
const dur = d => { const h = Math.floor(d / 60), m = d % 60; return h ? (m ? `${h} 小时 ${m} 分` : `${h} 小时`) : `${m} 分`; };

function Face({ children }) {
  return (
    <g>
      <circle cx={CX} cy={CY} r={R} fill="#fff" stroke={K.ink} strokeWidth="2.5" />
      {children}
      {Array.from({ length: 60 }, (_, i) => {
        const big = i % 5 === 0, [x1, y1] = pt(i * 6, R - 4), [x2, y2] = pt(i * 6, R - (big ? 16 : 9));
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={big ? K.ink : K.mute} strokeWidth={big ? 2.5 : 1} />;
      })}
      {Array.from({ length: 12 }, (_, i) => { const [x, y] = pt((i + 1) * 30, R - 38); return <text key={i} x={x} y={y + 7} fontSize="20" fontWeight="600" textAnchor="middle" fill={K.ink}>{i + 1}</text>; })}
    </g>
  );
}
function Hands({ T, ghost, drag }) {
  const m = mod(T, 60), h = mod(T, 720) / 60;
  const [mx, my] = pt(m * 6, 113), [hx, hy] = pt(h * 30, 66);
  if (ghost) {
    return (
      <g stroke={K.mute} strokeLinecap="round" strokeDasharray="5 5" opacity="0.8">
        <line x1={CX} y1={CY} x2={hx} y2={hy} strokeWidth="5" />
        <line x1={CX} y1={CY} x2={mx} y2={my} strokeWidth="3" />
      </g>
    );
  }
  return (
    <g>
      <line x1={CX} y1={CY} x2={hx} y2={hy} stroke={K.ink} strokeWidth="7" strokeLinecap="round" />
      <line x1={CX} y1={CY} x2={mx} y2={my} stroke={K.acc} strokeWidth="4" strokeLinecap="round" />
      <circle cx={CX} cy={CY} r="6" fill={K.ink} />
      {drag && <Handle x={hx} y={hy} r={6} color={K.ink} onPointerDown={drag('h')} />}
      {drag && <Handle x={mx} y={my} color={K.acc} onPointerDown={drag('m')} />}
    </g>
  );
}
// 扇形：从 a0 度顺时针扫 sweep 度
function sector(a0, sweep, r) {
  if (sweep >= 359.9) return `M${CX - r} ${CY} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
  const [x0, y0] = pt(a0, r), [x1, y1] = pt(a0 + sweep, r);
  return `M${CX} ${CY} L${x0} ${y0} A${r} ${r} 0 ${sweep > 180 ? 1 : 0} 1 ${x1} ${y1}Z`;
}

export default function Clock({ p }) {
  const q = p && typeof p === 'object' ? p : {};
  const elapsed = q.mode === 'elapsed';
  const h = int(q.h, 3, 0, 24), m = int(q.m, 0, 0, 59);
  const step = int(q.step, 5, 1, 60);
  const Ts = h * 60 + m;
  let Te0 = q.h2 === undefined && q.m2 === undefined ? Ts + 30 : int(q.h2, h, 0, 24) * 60 + int(q.m2, 0, 0, 59);
  while (Te0 < Ts) Te0 += 720;
  Te0 = Math.min(Te0, Ts + 719);
  const use24 = h > 12 || (elapsed && Te0 > 13 * 60);
  const label = T => { const hh = Math.floor(mod(T, 1440) / 60); return use24 ? hh : (hh % 12 || 12); };
  const digital = T => `${label(T)}:${pad(mod(T, 60))}`;

  const [T, setT] = useState(elapsed ? Te0 : Ts);
  const tRef = useRef(T); tRef.current = T;
  const svgRef = useRef(null);
  const lo = elapsed ? Ts : -Infinity, hi = elapsed ? Ts + 719 : Infinity;
  const put = useCallback(v => { const c = clamp(v, lo, hi); tRef.current = c; setT(c); }, [lo, hi]);
  const onMove = useCallback((id, s) => {
    const dx = s.x - CX, dy = s.y - CY;
    if (dx * dx + dy * dy < 144) return;
    const ang = mod((Math.atan2(dx, -dy) * 180) / Math.PI, 360);
    const cur = tRef.current;
    if (id === 'm') {
      const mn = mod(Math.round(ang / 6 / step) * step, 60);
      let d = mn - mod(cur, 60);
      if (d > 30) d -= 60; if (d < -30) d += 60;
      if (d) put(cur + d);
    } else {
      const mm = mod(cur, 60), hh = mod(Math.round(ang / 30 - mm / 60), 12);
      let d = hh - mod(Math.floor(cur / 60), 12);
      if (d > 6) d -= 12; if (d < -6) d += 12;
      if (d) put(cur + d * 60);
    }
  }, [put, step]);
  const drag = useDrag(svgRef, onMove);

  const mm = mod(T, 60), hh = label(T);
  const el = T - Ts;
  let read, note;
  if (!elapsed) {
    read = mm === 0 ? `${hh} 时　${digital(T)}` : `${hh} 时 ${mm} 分　${digital(T)}`;
    const nx = label(T + 60);
    note = mm === 0 ? `分针指着 12，是 ${hh} 时整` : mm === 30 ? `分针指着 6，是 ${hh} 时半`
      : mm >= 50 ? `分针快到 12，快到 ${nx} 时了` : mm <= 10 ? `分针刚过 12，刚过 ${hh} 时`
        : mm % 5 === 0 ? `分针从 12 走了 ${mm / 5} 大格，${mm / 5} 个 5 分是 ${mm} 分` : `分针从 12 走了 ${mm} 小格，是 ${mm} 分`;
  } else {
    read = `${digital(Ts)} → ${digital(T)}　经过 ${dur(el)}`;
    const nextH = Math.floor(Ts / 60) * 60 + 60;
    if (T <= nextH || m === 0) {
      note = el % 60 === 0 || m === 0 ? `从 ${digital(Ts)} 到 ${digital(T)}，经过 ${dur(el)}`
        : `${mod(T, 60) || 60} − ${m} = ${el} 分${el % 5 === 0 ? `，分针走了 ${el / 5} 大格` : ''}`;
    } else {
      note = `先到整时：${digital(Ts)} 到 ${digital(nextH)} 是 ${nextH - Ts} 分，再到 ${digital(T)} 是 ${dur(T - nextH)}`;
    }
  }

  // 经过时间的时间线
  const TL = { x0: 24, x1: W - 24, y: 322 };
  const tx = v => TL.x0 + ((v - Ts) / Math.max(el, 1)) * (TL.x1 - TL.x0);
  const hours = [];
  for (let v = Math.floor(Ts / 60) * 60 + 60; v < T; v += 60) hours.push(v);
  const marks = [Ts, ...hours, T];
  return (
    <Frame>
      <Svg w={W} h={elapsed ? 356 : 286} svgRef={svgRef}>
        <Face>{elapsed && el > 0 && <path d={sector(m * 6, Math.min(el, 60) * 6, R - 2)} fill={K.soft} pointerEvents="none" />}</Face>
        {elapsed && <Hands T={Ts} ghost />}
        <Hands T={T} drag={drag} />
        {elapsed && (
          <g>
            <line x1={TL.x0} x2={TL.x1} y1={TL.y} y2={TL.y} stroke={K.line} strokeWidth="6" strokeLinecap="round" />
            {el > 0 && marks.slice(1).map((v, i) => {
              const a = marks[i], wide = tx(v) - tx(a) > 40 && (marks.length <= 5);
              return (
                <g key={v}>
                  <line x1={tx(a)} x2={tx(v)} y1={TL.y} y2={TL.y} stroke={i % 2 ? K.acc2 : K.acc} strokeWidth="6" />
                  {wide && <text x={(tx(a) + tx(v)) / 2} y={TL.y - 10} fontSize="12" textAnchor="middle" fill={K.ink}>{dur(v - a)}</text>}
                </g>
              );
            })}
            {marks.map((v, i) => (
              <g key={'k' + i}>
                <circle cx={tx(v)} cy={TL.y} r={i === 0 || i === marks.length - 1 ? 5 : 3.5} fill={i === 0 ? K.mute : i === marks.length - 1 ? K.acc : '#fff'} stroke={K.ink} strokeWidth={i === 0 || i === marks.length - 1 ? 0 : 1.5} />
                {(i === 0 || i === marks.length - 1 || (marks.length <= 6 && tx(v) - tx(marks[i - 1]) > 34 && tx(marks[i + 1]) - tx(v) > 34)) && el > 0 &&
                  <text x={tx(v)} y={TL.y + 22} fontSize="12" textAnchor={i === 0 ? 'start' : i === marks.length - 1 ? 'end' : 'middle'} fill={K.mute}>{digital(v)}</text>}
              </g>
            ))}
          </g>
        )}
      </Svg>
      <Readout>{read}</Readout>
      <Note>{note}</Note>
      <Row>
        <Btn onClick={() => put(tRef.current - step)}>−{step} 分</Btn>
        <Btn onClick={() => put(tRef.current + step)}>+{step} 分</Btn>
        <Btn onClick={() => put(tRef.current + 60)}>+1 小时</Btn>
        <Btn onClick={() => put(elapsed ? Te0 : Ts)}>复原</Btn>
      </Row>
    </Frame>
  );
}
