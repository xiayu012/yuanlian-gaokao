'use client';
// 平均分：groups = 平均分成 k 份（每份几个），each = 每 k 个一份（能分几份）；有余数时剩下的单独放。
import { useCallback, useEffect, useRef, useState } from 'react';
import { Frame, Svg, Readout, Note, Row, Btn, Slider, K, num, clamp } from './common';

const W = 350, M = 8;
const int = (v, d, lo, hi) => { const x = Math.round(num(v, d)); return clamp(Number.isFinite(x) ? x : d, lo, hi); };
const ease = x => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);
const SIZES = [28, 24, 21, 18, 16, 14, 12, 10, 9, 8, 7, 6, 5];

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
// 一小堆点排成 cols 列
const shape = k => { const cols = k <= 5 ? Math.max(1, k) : Math.ceil(Math.sqrt(k)); return [cols, Math.ceil(Math.max(1, k) / cols)]; };

// 每 k 个一份：一组一圈
function Each({ n, k, t }) {
  const q = Math.floor(n / k), r = n % k, G = q + (r > 0 ? 1 : 0);
  const [cc, cr] = shape(k);
  let L = null;
  for (const s of SIZES) {
    const cw = cc * s + 8, ch = cr * s + 8, gx = Math.max(6, s * 0.4), gy = 18;
    const per = Math.max(1, Math.floor((W - 2 * M + gx) / (cw + gx)));
    const rows = Math.ceil(G / per);
    L = { s, cw, ch, gx, gy, per, rows, H: rows * (ch + gy) };
    if (L.H <= 300 && cw <= W - 2 * M) break;
  }
  const { s, cw, ch, gx, gy, per } = L;
  const circled = t >= 1 ? q : Math.min(q, Math.floor(t * (q + 1)));
  const perRow = Math.min(per, G), x0 = (W - (perRow * cw + (perRow - 1) * gx)) / 2;
  const out = [];
  for (let g = 0; g < G; g++) {
    const gxp = x0 + (g % per) * (cw + gx), gyp = 6 + Math.floor(g / per) * (ch + gy);
    const full = g < q, cnt = full ? k : r;
    const on = full && g < circled, rem = !full && t >= 1;
    out.push(
      <g key={g}>
        {full && <rect x={gxp} y={gyp} width={cw} height={ch} rx={Math.min(12, s * 0.6)} fill={on ? K.soft : 'none'} stroke={on ? K.acc : 'none'} strokeWidth="1.8" />}
        {!full && <rect x={gxp} y={gyp} width={cw} height={ch} rx={Math.min(12, s * 0.6)} fill="none" stroke={rem ? K.warm : 'none'} strokeWidth="1.5" strokeDasharray="4 4" />}
        {Array.from({ length: cnt }, (_, j) => (
          <circle key={j} cx={gxp + 4 + (j % cc) * s + s / 2} cy={gyp + 4 + Math.floor(j / cc) * s + s / 2} r={s * 0.34}
            fill={on ? K.acc : rem ? K.warm : K.mute} />
        ))}
        {!full && rem && <text x={gxp + cw / 2} y={gyp + ch + 13} fontSize="12" textAnchor="middle" fill={K.warm}>剩 {r}</text>}
      </g>
    );
  }
  return { svg: out, H: Math.max(40, L.H + 6), circled };
}

// 平均分成 k 份：一个一个轮流放进 k 个盒子
function Groups({ n, k, t }) {
  const q = Math.floor(n / k), r = n % k, D = k * q;
  const [bc, br] = shape(Math.max(1, q));
  const pc = Math.min(Math.max(n, 1), n <= 20 ? 10 : 20), pr = Math.ceil(n / pc);
  let L = null;
  for (const s of SIZES) {
    const bw = bc * s + 10, bh = br * s + 10, g = Math.max(6, s * 0.4);
    const per = Math.max(1, Math.floor((W - 2 * M + g) / (bw + g)));
    const rows = Math.ceil(k / per), pileH = pr * s;
    L = { s, bw, bh, g, per, rows, pileH, H: 20 + pileH + 16 + rows * (bh + g) };
    if (L.H <= 330 && pc * s <= W - 2 * M - 40) break;
  }
  const { s, bw, bh, g, per, pileH } = L;
  const px0 = (W - pc * s - (pc > 10 ? s / 2 : 0)) / 2, py0 = 22;
  const pile = i => [px0 + (i % pc) * s + s / 2 + (i % pc >= 10 ? s / 2 : 0), py0 + Math.floor(i / pc) * s + s / 2];
  const by0 = py0 + pileH + 16, perRow = Math.min(per, k), bx0 = (W - (perRow * bw + (perRow - 1) * g)) / 2;
  const box = b => [bx0 + (b % per) * (bw + g), by0 + Math.floor(b / per) * (bh + g)];
  const slot = i => { const b = i % k, sl = Math.floor(i / k), [x, y] = box(b); return [x + 5 + (sl % bc) * s + s / 2, y + 5 + Math.floor(sl / bc) * s + s / 2]; };
  const prog = t * D, done = Math.floor(prog), frac = ease(prog - done);
  const dots = [];
  for (let pi = 0; pi < n; pi++) {
    const i = n - 1 - pi; // 从堆的末尾开始分
    let x, y;
    if (pi < D && pi < done) [x, y] = slot(pi);
    else if (pi < D && pi === done) { const a = pile(i), b2 = slot(pi); x = a[0] + (b2[0] - a[0]) * frac; y = a[1] + (b2[1] - a[1]) * frac; }
    else [x, y] = pile(i);
    const left = pi >= D;
    dots.push(<circle key={pi} cx={x} cy={y} r={s * 0.34} fill={left && t >= 1 ? K.warm : pi < done ? K.acc : K.mute} />);
  }
  const svg = (
    <g>
      <text x={M} y={14} fontSize="12" fill={K.mute}>{t >= 1 ? (r ? `剩下 ${r} 个，不够每份再分 1 个` : '分完了') : '要分的'}</text>
      {Array.from({ length: k }, (_, b) => { const [x, y] = box(b); return <rect key={'b' + b} x={x} y={y} width={bw} height={bh} rx="8" fill="#fff" stroke={K.acc} strokeWidth="1.8" />; })}
      {dots}
    </g>
  );
  return { svg, H: Math.max(60, L.H), done: Math.min(done, D) };
}

export default function Share({ p }) {
  const q = p && typeof p === 'object' ? p : {};
  const n0 = int(q.n, 17, 0, 150);
  const k0 = int(q.k, 5, 1, 50);
  const [mode, setMode] = useState(q.mode === 'groups' ? 'groups' : 'each');
  const nMax = clamp(Math.max(50, n0 * 2), 50, 150);
  const kMax = mode === 'groups' ? clamp(Math.max(12, k0), 1, 24) : clamp(Math.max(12, k0 * 2), 1, 50);
  const [n, setN] = useState(n0);
  const [kk, setK] = useState(k0);
  const k = clamp(kk, 1, kMax);
  const [t, play, setT] = useAnim(1);
  const quo = Math.floor(n / k), rem = n % k;
  const view = mode === 'each' ? Each({ n, k, t }) : Groups({ n, k, t });
  const eq = `${n} ÷ ${k} = ${quo}${rem ? `……${rem}` : ''}`;
  let read, note;
  if (t < 1) {
    read = mode === 'each' ? `圈了 ${view.circled} 份` : `分出去 ${view.done} 个`;
    note = mode === 'each' ? `每 ${k} 个圈一份` : `每份轮流放 1 个`;
  } else {
    read = eq;
    if (n === 0) note = '一个也没有';
    else if (mode === 'each') note = quo === 0 ? `不够 ${k} 个，一份也圈不成` : rem ? `每 ${k} 个一份，分成 ${quo} 份，剩 ${rem} 个，不够再分一份` : `每 ${k} 个一份，正好分成 ${quo} 份`;
    else note = quo === 0 ? `不够每份分 1 个` : rem ? `平均分成 ${k} 份，每份 ${quo} 个，还剩 ${rem} 个` : `平均分成 ${k} 份，每份 ${quo} 个`;
  }
  const replay = () => (mode === 'each' ? play(clamp(quo * 380, 900, 4500)) : play(clamp(k * quo * 110, 900, 5500)));
  return (
    <Frame>
      <Svg w={W} h={view.H}>{view.svg}</Svg>
      <Readout>{read}</Readout>
      <Note>{note}</Note>
      <Row>
        <Btn on={mode === 'groups'} onClick={() => { setMode('groups'); setT(1); }}>平均分成几份</Btn>
        <Btn on={mode === 'each'} onClick={() => { setMode('each'); setT(1); }}>每几个一份</Btn>
        <Btn onClick={replay}>{mode === 'each' ? '圈一圈' : '平均分'}</Btn>
      </Row>
      <Slider label="总数" value={n} min={0} max={nMax} onChange={v => { setN(v); setT(1); }} />
      <Slider label={mode === 'each' ? '每份' : '份数'} value={k} min={1} max={kMax} onChange={v => { setK(v); setT(1); }} />
    </Frame>
  );
}
