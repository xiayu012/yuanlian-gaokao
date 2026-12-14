'use client';
// 十格框：10 以内数的组成（split）、凑十法加法（add）、破十法减法（sub）。
import { useCallback, useEffect, useRef, useState } from 'react';
import { Frame, Svg, Readout, Note, Row, Btn, Slider, Handle, useDrag, K, num, clamp } from './common';

const W = 350;
const int = (v, d, lo, hi) => { const x = Math.round(num(v, d)); return clamp(Number.isFinite(x) ? x : d, lo, hi); };
const ease = x => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);
const lerp = (a, b, t) => a + (b - a) * t;

// 0→1 的动画进度，按钮触发，可重放；卸载时取消
function useAnim(init) {
  const [t, setT] = useState(init);
  const raf = useRef(0);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  const play = useCallback(ms => {
    cancelAnimationFrame(raf.current);
    const t0 = performance.now();
    const tick = now => { const v = Math.min(1, (now - t0) / ms); setT(v); if (v < 1) raf.current = requestAnimationFrame(tick); };
    setT(0); raf.current = requestAnimationFrame(tick);
  }, []);
  const set = useCallback(v => { cancelAnimationFrame(raf.current); setT(v); }, []);
  return [t, play, set];
}

// 两个 2×5 的十格框并排
const C = 30, FX = [20, 180], FY = 16;
const cell = g => { const f = Math.floor(g / 10), i = g % 10; return { x: FX[Math.min(f, 1)] + (i % 5) * C + C / 2, y: FY + Math.floor(i / 5) * C + C / 2 }; };
function Frames({ two }) {
  return (
    <g>
      {[0, 1].slice(0, two ? 2 : 1).map(f => (
        <g key={f}>
          <rect x={FX[f]} y={FY} width={5 * C} height={2 * C} fill="#fff" stroke={K.ink} strokeWidth="2" rx="3" />
          {[1, 2, 3, 4].map(i => <line key={'v' + i} x1={FX[f] + i * C} x2={FX[f] + i * C} y1={FY} y2={FY + 2 * C} stroke={K.mute} />)}
          <line x1={FX[f]} x2={FX[f] + 5 * C} y1={FY + C} y2={FY + C} stroke={K.mute} />
        </g>
      ))}
    </g>
  );
}
const Dot = ({ x, y, color, o = 1 }) => <circle cx={x} cy={y} r="11" fill={color} opacity={o} />;

function Add({ a0, b0 }) {
  const [a, setA] = useState(a0);
  const [b, setB] = useState(b0);
  const [t, play, setT] = useAnim(0);
  const sum = a + b, two = sum > 10;
  const fill = Math.min(b, 10 - a), rest = b - fill; // 凑十用的、剩下的
  const TY = 118, tx = j => W / 2 + (j - (b - 1) / 2) * 30;
  const go = () => play(600 + b * 220);
  return (
    <Frame>
      <Svg w={W} h={170}>
        <Frames two={two} />
        {Array.from({ length: a }, (_, i) => { const c = cell(i); return <Dot key={'a' + i} x={c.x} y={c.y} color={K.acc} />; })}
        {b > 0 && two && a < 10 && t < 1 && (
          <g fill="none" stroke={K.mute} strokeWidth="1.5" opacity={1 - t}>
            {fill > 0 && <path d={`M${tx(0) - 12} ${TY + 18} v6 H${tx(fill - 1) + 12} v-6`} />}
            {rest > 0 && <path d={`M${tx(fill) - 12} ${TY + 18} v6 H${tx(b - 1) + 12} v-6`} />}
            {fill > 0 && <text x={(tx(0) + tx(fill - 1)) / 2} y={TY + 40} fontSize="13" fill={K.ink} stroke="none" textAnchor="middle">凑十 {fill}</text>}
            {rest > 0 && <text x={(tx(fill) + tx(b - 1)) / 2} y={TY + 40} fontSize="13" fill={K.ink} stroke="none" textAnchor="middle">{rest}</text>}
          </g>
        )}
        {Array.from({ length: b }, (_, j) => {
          const st = j * (0.7 / Math.max(1, b)), k = ease(clamp((t - st) / 0.3, 0, 1));
          const c = cell(a + j);
          return <Dot key={'b' + j} x={lerp(tx(j), c.x, k)} y={lerp(TY, c.y, k)} color={K.warm} />;
        })}
        {t === 1 && (
          <g fontSize="14" textAnchor="middle" fill={K.ink}>
            <text x={FX[0] + 75} y={FY + 2 * C + 20}>{Math.min(sum, 10)}</text>
            {two && <text x={FX[1] + 75} y={FY + 2 * C + 20}>{sum - 10}</text>}
          </g>
        )}
      </Svg>
      <Readout>{a} + {b} = {t === 1 ? sum : '?'}</Readout>
      <Note>
        {t < 1 ? (two && a < 10 ? `先看 ${a} 还差 ${10 - a} 个满十` : '把橙点放进格子里')
          : two && a < 10 ? `${b} 分成 ${fill} 和 ${rest}：${a} + ${fill} = 10，10 + ${rest} = ${sum}`
            : sum === 10 ? '正好放满一个十格框' : `合起来是 ${sum}`}
      </Note>
      <Row>
        <Btn on={t === 0} onClick={go}>{two && a < 10 ? '凑十' : '放进去'}</Btn>
        <Btn onClick={() => setT(0)}>重来</Btn>
        <Btn onClick={() => { setA(Math.min(b, 10)); setB(a); }}>交换</Btn>
      </Row>
      <Slider label="绿点" value={a} min={0} max={10} onChange={setA} />
      <Slider label="橙点" value={b} min={0} max={10} onChange={setB} />
    </Frame>
  );
}

function Split({ a0, total0 }) {
  const [total, setTotal] = useState(total0);
  const [a, setA] = useState(Math.min(a0, total0));
  const [seen, setSeen] = useState(() => [Math.min(a0, total0)]);
  const svgRef = useRef(null);
  const tot = useRef(total); tot.current = total;
  const SC = 32, SX = (W - 10 * SC) / 2, SY = 18;
  const setPart = useCallback(v => {
    const k = clamp(v, 0, tot.current);
    setA(k);
    setSeen(s => (s.includes(k) ? s : [...s, k]));
  }, []);
  const onMove = useCallback((_, pt) => setPart(Math.round((pt.x - SX) / SC)), [setPart, SX]);
  const drag = useDrag(svgRef, onMove);
  const b = total - a, dx = SX + a * SC;
  const changeTotal = v => { setTotal(v); setA(x => Math.min(x, v)); setSeen([Math.min(a, v)]); };
  const found = [...new Set(seen.filter(v => v <= total))].sort((x, y) => x - y).map(v => `${v} 和 ${total - v}`);
  const BX = W / 2, BY = 118;
  return (
    <Frame>
      <Svg w={W} h={196} svgRef={svgRef}>
        <rect x={SX} y={SY} width={10 * SC} height={SC} fill="#fff" stroke={K.ink} strokeWidth="2" rx="3" />
        {Array.from({ length: 9 }, (_, i) => <line key={i} x1={SX + (i + 1) * SC} x2={SX + (i + 1) * SC} y1={SY} y2={SY + SC} stroke={K.mute} strokeWidth={i === 4 ? 2 : 1} />)}
        {Array.from({ length: total }, (_, i) => <circle key={i} cx={SX + i * SC + SC / 2} cy={SY + SC / 2} r="11.5" fill={i < a ? K.acc : K.warm} />)}
        <rect x={SX - 10} y={SY - 10} width={10 * SC + 20} height={SC + 20} fill="transparent" style={{ cursor: 'pointer', touchAction: 'none' }} onPointerDown={drag('d')} />
        <line x1={dx} x2={dx} y1={SY - 8} y2={SY + SC + 14} stroke={K.ink} strokeWidth="3" strokeLinecap="round" pointerEvents="none" />
        <Handle x={dx} y={SY + SC + 24} color={K.ink} onPointerDown={drag('d')} />
        <g stroke={K.line} strokeWidth="2">
          <line x1={BX} y1={BY} x2={BX - 60} y2={BY + 50} />
          <line x1={BX} y1={BY} x2={BX + 60} y2={BY + 50} />
        </g>
        <circle cx={BX} cy={BY} r="21" fill="#fff" stroke={K.ink} strokeWidth="2" />
        <circle cx={BX - 60} cy={BY + 50} r="21" fill={K.soft} stroke={K.acc} strokeWidth="2" />
        <circle cx={BX + 60} cy={BY + 50} r="21" fill={K.warmSoft} stroke={K.warm} strokeWidth="2" />
        <g fontSize="20" fontWeight="600" textAnchor="middle" fill={K.ink}>
          <text x={BX} y={BY + 7}>{total}</text>
          <text x={BX - 60} y={BY + 57}>{a}</text>
          <text x={BX + 60} y={BY + 57}>{b}</text>
        </g>
      </Svg>
      <Readout>{total} = {a} + {b}</Readout>
      <Note>拖动竖线换一种分法。已找到：{found.join('，')}</Note>
      <Slider label="一共" value={total} min={1} max={10} onChange={changeTotal} />
    </Frame>
  );
}

function Sub({ a0, b0 }) {
  const [a, setA] = useState(a0);
  const [b, setB] = useState(Math.min(b0, a0));
  const [t, play, setT] = useAnim(0);
  const two = a > 10, ones = two ? a - 10 : a;
  const brk = two && b > ones; // 个位不够减，破十
  // 被拿走的格子（全局编号），按动画顺序
  const gone = [];
  if (!two) for (let i = 0; i < b; i++) gone.push(a - 1 - i);
  else if (brk) { for (let i = 0; i < Math.min(b, 10); i++) gone.push(9 - i); for (let i = 0; i < b - 10; i++) gone.push(a - 1 - i); }
  else for (let i = 0; i < b; i++) gone.push(a - 1 - i);
  const when = new Map(gone.map((g, j) => [g, j]));
  const setAa = v => { setA(v); setB(x => Math.min(x, v, 10)); };
  return (
    <Frame>
      <Svg w={W} h={124}>
        <Frames two={two} />
        {Array.from({ length: a }, (_, i) => {
          const c = cell(i), j = when.get(i);
          const k = j === undefined ? 0 : clamp((t - j * (0.7 / Math.max(1, b))) / 0.3, 0, 1);
          return (
            <g key={i}>
              <circle cx={c.x} cy={c.y} r="11" fill={k > 0.5 ? '#fff' : K.acc} stroke={k > 0.5 ? K.warm : 'none'} strokeWidth="2" opacity={1 - 0.3 * k} />
              {k > 0 && <path d={`M${c.x - 7} ${c.y - 7} l14 14 M${c.x + 7} ${c.y - 7} l-14 14`} stroke={K.warm} strokeWidth="2.5" strokeLinecap="round" opacity={k} />}
            </g>
          );
        })}
        <g fontSize="14" textAnchor="middle" fill={K.ink}>
          <text x={FX[0] + 75} y={FY + 2 * C + 20}>{two ? 10 : a}</text>
          {two && <text x={FX[1] + 75} y={FY + 2 * C + 20}>{ones}</text>}
        </g>
      </Svg>
      <Readout>{a} − {b} = {t === 1 ? a - b : '?'}</Readout>
      <Note>
        {!two ? (t === 1 ? `拿走 ${b} 个，还剩 ${a - b} 个` : `从 ${a} 个里拿走 ${b} 个`)
          : brk ? (t === 1 ? `10 − ${b} = ${10 - b}，${10 - b} + ${ones} = ${a - b}` : `${a} 分成 10 和 ${ones}，${ones} 不够减 ${b}，从 10 里减`)
            : (t === 1 ? `${ones} − ${b} = ${ones - b}，10 + ${ones - b} = ${a - b}` : `${a} 分成 10 和 ${ones}，${ones} 够减 ${b}`)}
      </Note>
      <Row>
        <Btn on={t === 0} onClick={() => play(600 + b * 220)}>{brk ? '破十' : '拿走'}</Btn>
        <Btn onClick={() => setT(0)}>重来</Btn>
      </Row>
      <Slider label="被减数" value={a} min={1} max={20} onChange={setAa} />
      <Slider label="减数" value={b} min={0} max={Math.min(a, 10)} onChange={setB} />
    </Frame>
  );
}

export default function Tenframe({ p }) {
  const q = p && typeof p === 'object' ? p : {};
  const mode = ['add', 'split', 'sub'].includes(q.mode) ? q.mode : 'add';
  if (mode === 'split') {
    const a = int(q.a, 8, 0, 10), b = int(q.b, 5, 0, 10);
    const total = clamp(a + b, 1, 10);
    return <Split a0={Math.min(a, total)} total0={total} />;
  }
  if (mode === 'sub') {
    const a = int(q.a, 13, 1, 20);
    return <Sub a0={a} b0={int(q.b, 5, 0, Math.min(a, 10))} />;
  }
  return <Add a0={int(q.a, 8, 0, 10)} b0={int(q.b, 5, 0, 10)} />;
}
