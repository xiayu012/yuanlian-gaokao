'use client';
// 位值方块：小方块（一）、长条（十）、百板（百）、千块（千）。dec=1 时大方块看成 1，条是 0.1，小方块是 0.01。
// 点 + / − 添上或拿走一块；点一块可以拆成 10 个小一级的；“满十进一”把 10 个合成 1 个大一级的。
import { useState } from 'react';
import { Frame, Svg, Readout, Note, Row, Btn, Slider, K, num, clamp } from './common';

const W = 360, M = 6, GAP = 8;
const POW = [1, 10, 100, 1000];
const COL = [
  { s: K.warm, f: K.warmSoft }, // 一
  { s: K.acc, f: K.soft }, // 十
  { s: K.blue, f: K.blueSoft }, // 百
  { s: K.ink, f: K.grid }, // 千
];
const canon = (v, P) => Array.from({ length: P }, (_, i) => (i === P - 1 ? Math.floor(v / POW[i]) : Math.floor(v / POW[i]) % 10));
const total = c => c.reduce((s, x, i) => s + x * POW[i], 0);

// 一块的大小（宽、高），u 是小方块边长
function size(i, u) {
  if (i === 0) return [u, u];
  if (i === 1) return [u, 10 * u];
  if (i === 2) return [10 * u, 10 * u];
  const S = 10 * u * 0.72, d = S * 0.42; return [S + d, S + d];
}
function Piece({ i, u, x, y, onClick }) {
  const { s, f } = COL[i];
  const hit = onClick ? { onClick, style: { cursor: 'pointer' } } : {};
  if (i === 0) return <rect x={x} y={y} width={u} height={u} fill={f} stroke={s} strokeWidth="1.2" rx="1" />;
  if (i === 1) {
    return (
      <g {...hit}>
        <rect x={x} y={y} width={u} height={10 * u} fill={f} stroke={s} strokeWidth="1.2" />
        {Array.from({ length: 9 }, (_, k) => <line key={k} x1={x} x2={x + u} y1={y + (k + 1) * u} y2={y + (k + 1) * u} stroke={s} strokeWidth="0.5" opacity="0.6" />)}
      </g>
    );
  }
  if (i === 2) {
    const L = 10 * u;
    return (
      <g {...hit}>
        <rect x={x} y={y} width={L} height={L} fill={f} stroke={s} strokeWidth="1.2" />
        {Array.from({ length: 9 }, (_, k) => (
          <g key={k} stroke={s} strokeWidth="0.5" opacity="0.55">
            <line x1={x + (k + 1) * u} x2={x + (k + 1) * u} y1={y} y2={y + L} />
            <line y1={y + (k + 1) * u} y2={y + (k + 1) * u} x1={x} x2={x + L} />
          </g>
        ))}
      </g>
    );
  }
  const S = 10 * u * 0.72, d = S * 0.42, g = S / 10;
  return (
    <g {...hit} stroke={s} strokeLinejoin="round">
      <path d={`M${x} ${y + d} L${x + d} ${y} H${x + d + S} L${x + S} ${y + d}Z`} fill="#fff" strokeWidth="1.2" />
      <path d={`M${x + S} ${y + d} L${x + S + d} ${y} V${y + S} L${x + S} ${y + d + S}Z`} fill={K.line} strokeWidth="1.2" />
      <rect x={x} y={y + d} width={S} height={S} fill={f} strokeWidth="1.2" />
      {Array.from({ length: 9 }, (_, k) => (
        <g key={k} strokeWidth="0.4" opacity="0.5">
          <line x1={x + (k + 1) * g} x2={x + (k + 1) * g} y1={y + d} y2={y + d + S} />
          <line y1={y + d + (k + 1) * g} y2={y + d + (k + 1) * g} x1={x} x2={x + S} />
        </g>
      ))}
    </g>
  );
}

// 一列里各块的位置（相对列左上角）
function layout(i, n, u, w) {
  const [iw, ih] = size(i, u), out = [];
  if (i === 0) {
    for (let k = 0; k < n; k++) out.push([Math.floor(k / 5) * (u + 3) + (Math.floor(k / 10) ? 4 : 0), (k % 5) * (u + 3)]);
    return out;
  }
  const rows = n > 10 ? [10, n - 10] : [n];
  let y = 0;
  rows.forEach(cnt => {
    const step = cnt > 1 ? Math.min(iw + 4, (w - iw) / (cnt - 1)) : 0;
    const dy = i >= 2 && step < iw ? Math.min(4, (step * 0.5)) : 0; // 叠放时错开一点，能数清
    for (let k = 0; k < cnt; k++) out.push([k * step, y + k * dy]);
    y += ih + (cnt - 1) * dy + 10;
  });
  return out;
}

export default function Blocks({ p }) {
  const q = p && typeof p === 'object' ? p : {};
  const dec = q.dec === true || num(q.dec, 0) === 1;
  let max = Math.round(num(q.max, 999));
  if (!Number.isFinite(max)) max = 999;
  let n0 = num(q.n, 234);
  if (!Number.isFinite(n0)) n0 = 234;
  if (dec && !Number.isInteger(n0)) n0 = n0 * 100; // 1.35 → 135 个 0.01
  n0 = Math.max(0, Math.round(n0));
  if (n0 > max) max = 10 ** String(Math.min(n0, 9999)).length - 1;
  max = clamp(max, 1, 9999);
  n0 = Math.min(n0, max);
  const P = String(max).length;
  return <Blocks2 key={`${n0}-${max}-${dec}`} n0={n0} max={max} P={P} dec={dec} />;
}

function Blocks2({ n0, max, P, dec }) {
  const [c, setC] = useState(() => canon(n0, P));
  const [msg, setMsg] = useState('');
  const v = total(c);
  const top = P - 1;
  const NAME = dec ? ['0.01', '0.1', '1', '10'] : ['一', '十', '百', '千'];
  const PIECE = dec ? ['小方块', '条', '大方块', '十'] : ['小方块', '长条', '百板', '千块'];
  const show = x => (dec ? String(+(x / 100).toFixed(2)) : String(x));

  const add = i => {
    if (v + POW[i] > max) return setMsg(`最多到 ${show(max)}`);
    if (c[i] >= 19) return setMsg('太多了，先满十进一');
    setMsg(''); setC(c.map((x, k) => (k === i ? x + 1 : x)));
  };
  const sub = i => {
    if (c[i] > 0) { setMsg(''); return setC(c.map((x, k) => (k === i ? x - 1 : x))); }
    const j = c.findIndex((x, k) => k > i && x > 0);
    setMsg(j > 0 ? `${PIECE[i]}不够，先点一个${PIECE[j]}把它拆开` : '已经没有了');
  };
  const brk = i => {
    if (i < 1 || c[i] < 1) return;
    if (c[i - 1] > 9) return setMsg(`${PIECE[i - 1]}已经很多了，先满十进一`);
    setMsg(`1 个${PIECE[i]}拆成 10 个${PIECE[i - 1]}，数没变`);
    setC(c.map((x, k) => (k === i ? x - 1 : k === i - 1 ? x + 10 : x)));
  };
  const needCarry = c.some((x, i) => i < top && x >= 10);
  const carry = () => {
    if (!needCarry) return setMsg('每一位都不满十');
    const d = [...c];
    for (let i = 0; i < top; i++) while (d[i] >= 10) { d[i] -= 10; d[i + 1] += 1; }
    setMsg('满十个换成一个大一级的，数没变'); setC(d);
  };

  // 各列宽度和小方块边长
  const u = [16, 10, 7.5, 5.6][P - 1];
  const avail = W - 2 * M - (P - 1) * GAP;
  const wts = [[1], [0.32, 0.68], [0.22, 0.35, 0.43], [0.19, 0.26, 0.275, 0.275]][P - 1];
  const cols = []; // 从左（最高位）到右（个位）
  let x = M;
  for (let k = top; k >= 0; k--) { const w = avail * wts[k]; cols.push({ i: k, x, w }); x += w + GAP; }
  const HEAD = 22;
  const pos = cols.map(col => layout(col.i, c[col.i], u, col.w));
  const bodyH = Math.max(5 * (u + 3), ...cols.map((col, k) => {
    const [, ih] = size(col.i, u); const ps = pos[k];
    return ps.length ? Math.max(...ps.map(q => q[1])) + ih : 0;
  }));
  const yDig = HEAD + bodyH + 30, yBtn = yDig + 30, H = yBtn + 22;

  const parts = [];
  let lead = true;
  for (let k = top; k >= 0; k--) { if (lead && c[k] === 0 && k > 0) continue; lead = false; parts.push(`${c[k]}个${NAME[k]}`); }
  return (
    <Frame>
      <Svg w={W} h={H}>
        {cols.map((col, k) => {
          const { i } = col, cx = col.x + col.w / 2, [iw] = size(i, u);
          const ps = pos[k];
          const span = ps.length ? Math.max(...ps.map(q => q[0])) + iw : 0;
          const ox = i === 0 ? cx - span / 2 : col.x + Math.max(0, (col.w - span) / 2);
          return (
            <g key={i}>
              {k > 0 && <line x1={col.x - GAP / 2} x2={col.x - GAP / 2} y1={4} y2={yDig + 8} stroke={K.line} />}
              <text x={cx} y={15} fontSize="14" textAnchor="middle" fill={K.mute}>{dec ? NAME[i] : ['个位', '十位', '百位', '千位'][i]}</text>
              {ps.map(([px, py], j) => <Piece key={j} i={i} u={u} x={ox + px} y={HEAD + py} onClick={i > 0 ? () => brk(i) : undefined} />)}
              <text x={cx} y={yDig} fontSize="24" fontWeight="600" textAnchor="middle" fill={c[i] >= 10 ? K.warm : K.ink}>{c[i]}</text>
              {[-1, 1].map(sg => (
                <g key={sg} style={{ cursor: 'pointer' }} onClick={() => (sg > 0 ? add(i) : sub(i))}>
                  <circle cx={cx + sg * 17} cy={yBtn} r="19" fill="transparent" />
                  <circle cx={cx + sg * 17} cy={yBtn} r="13" fill="#fff" stroke={COL[i].s} strokeWidth="1.8" />
                  <path d={sg > 0 ? `M${cx + 17 - 6} ${yBtn} h12 M${cx + 17} ${yBtn - 6} v12` : `M${cx - 17 - 6} ${yBtn} h12`} stroke={COL[i].s} strokeWidth="2.2" strokeLinecap="round" />
                </g>
              ))}
            </g>
          );
        })}
      </Svg>
      <Readout>{parts.join('、')} = {show(v)}</Readout>
      <Note>{msg || (P > 1 ? `点一个${PIECE[1]}${P > 2 ? '或' + PIECE[2] : ''}，可以拆成 10 个小一级的` : '点 + 添上一个，点 − 拿走一个')}</Note>
      <Row>
        <Btn on={needCarry} onClick={carry}>满十进一</Btn>
        <Btn onClick={() => { setC(canon(n0, P)); setMsg(''); }}>复原</Btn>
      </Row>
      <Slider label="数" value={v} min={0} max={max} onChange={x => { setC(canon(x, P)); setMsg(''); }} show={show} />
    </Frame>
  );
}
