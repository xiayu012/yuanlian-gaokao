'use client';
// sound：示波器上的声音波形。拖振幅看响度，拖频率看音调，换发声体看音色。
// 参数：A(1，屏上的格数) f(440 Hz)
import { useMemo, useState } from 'react';
import { K, num, clamp, fmt, Frame, Svg, Readout, Note, Row, Btn, Slider } from '../common';

const W = 340, H = 196, X0 = 20, X1 = 320, CY = 88, DIV = 30; // 横 10 格、竖 5 格，每格 30 像素
// 各次谐波的相对强弱（示意）：波形不同，音色就不同
const SRC = [
  { name: '音叉', h: [1] },
  { name: '钢琴', h: [1, 0.5, 0.25, 0.12] },
  { name: '小提琴', h: [1, -0.5, 0.4, -0.28, 0.2] },
];
const PEAK = SRC.map(s => { let m = 0; for (let i = 0; i < 720; i++) m = Math.max(m, Math.abs(s.h.reduce((a, c, k) => a + c * Math.sin(((k + 1) * i * Math.PI) / 360), 0))); return m; });
const wave = (src, u) => SRC[src].h.reduce((a, c, k) => a + c * Math.sin(2 * Math.PI * (k + 1) * u), 0) / PEAK[src];
const nice = v => { const p = 10 ** Math.floor(Math.log10(v)), m = v / p; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p; };
const sec = v => (v >= 1 ? `${fmt(v)} s` : v >= 1e-3 ? `${fmt(v * 1e3)} ms` : `${fmt(v * 1e6)} μs`);

function path(src, A, f, span) {
  let d = '';
  for (let i = 0; i <= 900; i++) { const x = X0 + ((X1 - X0) * i) / 900; d += `${i ? 'L' : 'M'}${x.toFixed(1)} ${(CY - A * DIV * wave(src, f * span * (i / 900))).toFixed(1)}`; }
  return d;
}

export default function Sound({ p }) {
  const q = p && typeof p === 'object' ? p : {};
  const A0 = clamp(num(q.A, 1), 0.2, 2.4), f0 = clamp(Math.round(num(q.f, 440)) || 440, 4, 1e6);
  const [A, setA] = useState(A0);
  const [f, setF] = useState(f0);
  const [src, setSrc] = useState(0);
  const div = nice(0.45 / f0), span = div * 10; // 每格时间按起始频率定一次，之后不变
  const st = Math.max(1, nice(f0 / 45)), lo = Math.max(1, Math.round(f0 / 4 / st) * st), hi = Math.max(lo + st, Math.round((f0 * 4) / st) * st);
  const base = useMemo(() => path(0, A0, f0, span), [A0, f0, span]);
  const cur = useMemo(() => path(src, A, f, span), [src, A, f, span]);
  const dA = A - A0, dF = f - f0, changed = Math.abs(dA) > 0.01 || Math.abs(dF) > 0.5 || src !== 0;
  const hear = f < 20 ? '低于 20 Hz，是次声波，人耳听不到' : f > 20000 ? '高于 20000 Hz，是超声波，人耳听不到' : null;
  const words = [Math.abs(dA) > 0.01 && `振幅${dA > 0 ? '大，响度大' : '小，响度小'}`, Math.abs(dF) > 0.5 && `频率${dF > 0 ? '高，音调高' : '低，音调低'}`, src !== 0 && '波形不同，音色不同'].filter(Boolean);
  return (
    <Frame>
      <Svg w={W} h={H}>
        <rect x={X0} y={CY - 2.5 * DIV} width={X1 - X0} height={5 * DIV} rx={4} fill="#fff" stroke={K.mute} strokeWidth={1.4} />
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => <line key={i} x1={X0 + i * DIV} x2={X0 + i * DIV} y1={CY - 2.5 * DIV} y2={CY + 2.5 * DIV} stroke={K.line} />)}
        {[-2, -1, 0, 1, 2].map(i => <line key={i} x1={X0} x2={X1} y1={CY + i * DIV} y2={CY + i * DIV} stroke={i ? K.line : K.mute} strokeWidth={i ? 1 : 1.3} />)}
        {changed && <path d={base} fill="none" stroke={K.mute} strokeWidth={1.5} strokeDasharray="4 4" />}
        <path d={cur} fill="none" stroke={K.acc} strokeWidth={2.6} strokeLinejoin="round" />
        <text x={X0} y={183} fontSize="13" fill={K.mute}>横向每格 {sec(div)}</text>
        <text x={X1} y={183} fontSize="13" fill={K.mute} textAnchor="end">屏上约 {fmt(f * span, 1)} 个周期</text>
      </Svg>
      <Readout>{`频率 ${fmt(f)} Hz，振幅 ${fmt(A)} 格`}</Readout>
      <Note>{hear || (words.length ? `比虚线：${words.join('；')}` : `每秒振动 ${fmt(f)} 次，振动一次用 ${sec(1 / f)}`)}</Note>
      <Slider label="振幅" value={A} min={0.2} max={2.4} step={0.1} onChange={setA} show={v => `${fmt(v)} 格`} />
      <Slider label="频率" value={f} min={lo} max={hi} step={st} onChange={setF} show={v => `${fmt(v)} Hz`} />
      <Row>{SRC.map((s, i) => <Btn key={s.name} on={src === i} onClick={() => setSrc(i)}>{s.name}</Btn>)}</Row>
    </Frame>
  );
}
