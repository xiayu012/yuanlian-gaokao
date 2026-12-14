'use client';
// 分数：意义、比较、等值、加减。参数 n(3) d(4) shape("bar"/"circle"/"set") n2 d2 maxD(12) mode("show"/"equal"/"add")
import { useEffect, useRef, useState } from 'react';
import { K, num, clamp, Frame, Svg, Readout, Note, Row, Btn, Slider } from './common';

const W = 360, BX = 56, BW = 292, BH = 34, GAPW = 6, GAPM = 22, TOP = 8;
const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
const lcm = (a, b) => (a / gcd(a, b)) * b;
const int = (v, d) => { const x = Math.round(num(v, d)); return Number.isFinite(x) ? x : d; };

// 读数里的竖排分数
function Fr({ n, d }) {
  return (
    <span style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', verticalAlign: 'middle', lineHeight: 1.15, margin: '0 3px', fontSize: '0.9em' }}>
      <span>{n}</span>
      <span style={{ borderTop: '2px solid currentColor', padding: '0 3px' }}>{d}</span>
    </span>
  );
}
// 化简后的写法：整数、带分数或最简分数
function Simple({ n, d, mixed = false }) {
  const g = gcd(n, d), a = n / g, b = d / g;
  if (b === 1) return <>{a}</>;
  if (mixed && a > b) return <>{Math.floor(a / b)}<Fr n={a % b} d={b} /></>;
  return <Fr n={a} d={b} />;
}
// SVG 里的竖排分数标签
function SvgFr({ x, y, n, d, color }) {
  const w = Math.max(String(n).length, String(d).length) * 9 + 8;
  return (
    <g>
      <text x={x} y={y - 5} fontSize="16" fontWeight="700" fill={color} textAnchor="middle">{n}</text>
      <line x1={x - w / 2} x2={x + w / 2} y1={y} y2={y} stroke={color} strokeWidth="2" />
      <text x={x} y={y + 17} fontSize="16" fontWeight="700" fill={color} textAnchor="middle">{d}</text>
    </g>
  );
}

const pt = (cx, cy, R, u) => [cx + R * Math.sin(2 * Math.PI * u), cy - R * Math.cos(2 * Math.PI * u)];
function sector(cx, cy, R, a, b) {
  if (b - a >= 1 - 1e-9) return `M${cx} ${cy - R} A${R} ${R} 0 1 1 ${cx - 0.01} ${cy - R} Z`;
  const [x1, y1] = pt(cx, cy, R, a), [x2, y2] = pt(cx, cy, R, b);
  return `M${cx} ${cy} L${x1} ${y1} A${R} ${R} 0 ${b - a > 0.5 ? 1 : 0} 1 ${x2} ${y2} Z`;
}

export default function Fraction({ p }) {
  const q = p && typeof p === 'object' ? p : {};
  const mode = ['show', 'equal', 'add'].includes(q.mode) ? q.mode : 'show';
  const shape = ['bar', 'circle', 'set'].includes(q.shape) ? q.shape : 'bar';
  const d0 = clamp(int(q.d, 4), 1, 24);
  const has2 = q.n2 != null || q.d2 != null;
  const d20 = clamp(int(q.d2, mode === 'add' ? d0 : 4), 1, 24);
  const n0 = clamp(int(q.n, 3), 0, 3 * d0);
  const n20 = clamp(int(q.n2, 1), 0, 3 * d20);
  const maxD = Math.max(clamp(int(q.maxD, 12), 2, 24), d0, has2 || mode === 'add' ? d20 : 1);
  const improper = n0 > d0 || (has2 && n20 > d20);

  const [n, setN] = useState(n0);
  const [d, setD] = useState(d0);
  const [n2, setN2] = useState(n20);
  const [d2, setD2] = useState(d20);
  const [D, setDD] = useState(() => (2 * d0 <= maxD ? 2 * d0 : gcd(n0, d0) > 1 ? d0 / gcd(n0, d0) : d0));
  const [join, setJoin] = useState(null); // null / '+' / '-'
  const [go, setGo] = useState(true); // 动画：false = 还在原来的位置
  const raf = useRef(0);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const nMax = dd => (improper ? Math.min(3 * dd, 36) : dd);
  const changeD = (setter, nset, nval) => v => { setter(v); if (nval > nMax(v)) nset(nMax(v)); };
  const tap = (which, k) => {
    if (which === 'n') setN(x => (x === k ? k - 1 : Math.min(k, nMax(d))));
    if (which === 'n2') setN2(x => (x === k ? k - 1 : Math.min(k, nMax(d2))));
  };
  const doJoin = o => {
    cancelAnimationFrame(raf.current);
    if (join === o) { setJoin(null); return; }
    setJoin(o); setGo(false);
    raf.current = requestAnimationFrame(() => { raf.current = requestAnimationFrame(() => setGo(true)); });
  };

  const second = mode === 'add' || has2;
  const v1 = n / d, v2 = n2 / d2;
  const C1 = K.acc, C2 = mode === 'equal' && !has2 ? K.blue : K.warm;

  // —— 要画的几条 ——
  const models = [];
  models.push({ key: 'm1', g: d, segs: [{ s: 0, e: v1, c: C1 }], label: [n, d], lc: C1, tap: 'n' });
  if (mode === 'equal' && !has2) {
    const k = (n * D) / d, ok = Math.abs(k - Math.round(k)) < 1e-9;
    models.push({ key: 'm2', g: D, segs: [{ s: 0, e: v1, c: C2 }], label: [ok ? Math.round(k) : '?', D], lc: C2, tap: null });
  } else if (second) {
    models.push({ key: 'm2', g: d2, segs: [{ s: 0, e: v2, c: C2 }], label: [n2, d2], lc: C2, tap: 'n2' });
  }
  const L = lcm(d, d2);
  const common = mode === 'add' && join && d !== d2 && L <= 60;
  if (common) { models[0].sub = L; models[1].sub = L; }
  if (mode === 'add' && join) {
    if (join === '+') models.push({ key: 'm3', g: L <= 60 ? L : 1, segs: [{ s: 0, e: v1, c: C1, from: 0 }, { s: v1, e: v1 + v2, c: C2, from: 1 }], label: null, sum: true });
    else if (v2 <= v1 + 1e-9) models.push({ key: 'm3', g: L <= 60 ? L : 1, segs: [{ s: 0, e: v1 - v2, c: C1, from: 0 }, { s: v1 - v2, e: v1, c: C2, gone: true }], label: null, sum: true });
  }
  models.forEach(m => { m.wholes = Math.max(1, Math.ceil(Math.max(...m.segs.map(s => s.e)) - 1e-9)); });

  // —— 尺寸 ——
  const wm = Math.max(...models.map(m => m.wholes));
  const R = Math.min(54, (BW - 14 * (wm - 1)) / (2 * wm));
  const CX0 = BX + (BW - (wm * 2 * R + (wm - 1) * 14)) / 2 + R;
  const gm = Math.max(...models.map(m => m.g));
  const rad = clamp((BW / gm) * 0.36, 4, 13), SP = Math.min(BW / gm, 2 * rad + 12);
  const rowH = m => (shape === 'bar' ? m.wholes * BH + (m.wholes - 1) * GAPW : shape === 'circle' ? 2 * R : m.wholes * (2 * rad + 10));
  let y = TOP;
  models.forEach(m => { m.y = y; y += rowH(m) + GAPM; });
  const H = y - GAPM + 8;
  const byKey = Object.fromEntries(models.map(m => [m.key, m]));

  // 一个整体（第 k 个）的位置
  const wholeBox = (m, k) => (shape === 'bar' ? { x: BX, y: m.y + k * (BH + GAPW) } : shape === 'circle' ? { cx: CX0 + k * (2 * R + 14), cy: m.y + R } : { x: BX, y: m.y + k * (2 * rad + 10) });

  // 动画：和的那条里的每一块，从上面原来的位置移下来
  const offset = (m, seg, s0, k) => {
    if (!m.sum || go || shape !== 'bar' || seg.gone) return null;
    const src = seg.from === 0 ? byKey.m1 : byKey.m2, base = seg.from === 0 ? 0 : v1;
    const u = s0 - base, k2 = Math.floor(u + 1e-9), x2 = BX + (u - k2) * BW, y2 = src.y + k2 * (BH + GAPW);
    const dst = wholeBox(m, k);
    return [x2 - (BX + (s0 - k) * BW), y2 - dst.y];
  };

  const drawModel = m => {
    const out = [];
    for (let k = 0; k < m.wholes; k++) {
      const B = wholeBox(m, k);
      const pieces = m.segs.map((sg, i) => ({ ...sg, i, a: Math.max(sg.s, k) - k, b: Math.min(sg.e, k + 1) - k })).filter(x => x.b - x.a > 1e-9);
      const animStyle = sg => {
        if (!m.sum) return undefined;
        const off = offset(m, sg, sg.a + k, k);
        if (shape !== 'bar') return { opacity: go ? 1 : 0, transition: 'opacity .7s ease' };
        return { transform: off ? `translate(${off[0]}px, ${off[1]}px)` : 'translate(0px, 0px)', transition: go ? 'transform .8s ease' : 'none' };
      };
      if (shape === 'bar') {
        out.push(<rect key={'bg' + k} x={B.x} y={B.y} width={BW} height={BH} fill="#fff" />);
        pieces.forEach(sg => out.push(
          <rect key={'s' + k + '_' + sg.i} x={B.x + sg.a * BW} y={B.y} width={(sg.b - sg.a) * BW} height={BH}
            fill={sg.gone ? '#fff' : sg.c} opacity={sg.gone ? 1 : 0.85} stroke={sg.gone ? sg.c : 'none'} strokeWidth={sg.gone ? 2 : 0} strokeDasharray={sg.gone ? '5 4' : undefined} style={animStyle(sg)} />
        ));
        if (m.sub) for (let j = 1; j < m.sub; j++) if ((j * m.g) % m.sub !== 0) out.push(<line key={'u' + k + '_' + j} x1={B.x + (j / m.sub) * BW} x2={B.x + (j / m.sub) * BW} y1={B.y} y2={B.y + BH} stroke={K.ink} strokeWidth="1" strokeDasharray="3 3" opacity="0.6" />);
        for (let j = 1; j < m.g; j++) out.push(<line key={'g' + k + '_' + j} x1={B.x + (j / m.g) * BW} x2={B.x + (j / m.g) * BW} y1={B.y} y2={B.y + BH} stroke={K.ink} strokeWidth="1.3" />);
        out.push(<rect key={'fr' + k} x={B.x} y={B.y} width={BW} height={BH} fill="none" stroke={K.ink} strokeWidth="1.8" />);
        if (m.tap) for (let j = 0; j < m.g; j++) out.push(<rect key={'t' + k + '_' + j} x={B.x + (j / m.g) * BW} y={B.y} width={BW / m.g} height={BH} fill="transparent" style={{ cursor: 'pointer' }} onClick={() => tap(m.tap, k * m.g + j + 1)} />);
      } else if (shape === 'circle') {
        const { cx, cy } = B;
        out.push(<circle key={'bg' + k} cx={cx} cy={cy} r={R} fill="#fff" />);
        pieces.forEach(sg => out.push(
          <path key={'s' + k + '_' + sg.i} d={sector(cx, cy, R, sg.a, sg.b)} fill={sg.gone ? '#fff' : sg.c} opacity={sg.gone ? 1 : 0.85} stroke={sg.gone ? sg.c : 'none'} strokeWidth={sg.gone ? 2 : 0} strokeDasharray={sg.gone ? '5 4' : undefined} style={animStyle(sg)} />
        ));
        if (m.sub) for (let j = 0; j < m.sub; j++) if ((j * m.g) % m.sub !== 0) { const [x1, y1] = pt(cx, cy, R, j / m.sub); out.push(<line key={'u' + k + '_' + j} x1={cx} y1={cy} x2={x1} y2={y1} stroke={K.ink} strokeWidth="1" strokeDasharray="3 3" opacity="0.6" />); }
        if (m.g > 1) for (let j = 0; j < m.g; j++) { const [x1, y1] = pt(cx, cy, R, j / m.g); out.push(<line key={'g' + k + '_' + j} x1={cx} y1={cy} x2={x1} y2={y1} stroke={K.ink} strokeWidth="1.3" />); }
        out.push(<circle key={'fr' + k} cx={cx} cy={cy} r={R} fill="none" stroke={K.ink} strokeWidth="1.8" />);
        if (m.tap) for (let j = 0; j < m.g; j++) out.push(<path key={'t' + k + '_' + j} d={sector(cx, cy, R, j / m.g, (j + 1) / m.g)} fill="transparent" style={{ cursor: 'pointer' }} onClick={() => tap(m.tap, k * m.g + j + 1)} />);
      } else {
        // 一组物体：每个整体一行，g 个圆片
        for (let j = 0; j < m.g; j++) {
          const u = k + (j + 0.5) / m.g;
          const sg = m.segs.find(x => u > x.s && u < x.e);
          const cx = B.x + (j + 0.5) * SP, cy = B.y + rad + 5;
          out.push(
            <circle key={'o' + k + '_' + j} cx={cx} cy={cy} r={rad} fill={sg && !sg.gone ? sg.c : '#fff'} fillOpacity={sg && !sg.gone ? 0.85 : 1}
              stroke={sg ? sg.c : K.ink} strokeWidth={sg && sg.gone ? 2 : 1.5} strokeDasharray={sg && sg.gone ? '4 3' : undefined}
              style={{ ...(m.sum ? { opacity: go ? 1 : 0, transition: 'opacity .7s ease' } : {}), ...(m.tap ? { cursor: 'pointer' } : {}) }}
              onClick={m.tap ? () => tap(m.tap, k * m.g + j + 1) : undefined} />
          );
          if (m.tap) out.push(<circle key={'t' + k + '_' + j} cx={cx} cy={cy} r={Math.max(rad + 4, 14)} fill="transparent" style={{ cursor: 'pointer' }} onClick={() => tap(m.tap, k * m.g + j + 1)} />);
        }
      }
    }
    // 左边的分数标签
    const cyL = m.y + rowH(m) / 2;
    if (m.label) out.push(<SvgFr key="lab" x={BX / 2 - 2} y={cyL + 1} n={m.label[0]} d={m.label[1]} color={m.lc} />);
    else if (m.sum) out.push(<text key="lab" x={BX / 2 - 2} y={cyL + 7} fontSize="22" fontWeight="700" fill={K.ink} textAnchor="middle">=</text>);
    return <g key={m.key}>{out}</g>;
  };

  // 并排比较时，涂色的边画一条虚线，便于对齐看
  const guides = [];
  if (shape === 'bar' && models.length >= 2 && mode !== 'add') {
    const yTop = models[0].y - 4, yBot = models[models.length - 1].y + rowH(models[models.length - 1]) + 4;
    [[v1, C1], [models[1].segs[0].e, C2]].forEach(([v, c], i) => {
      if (v > 1e-9 && v < 1 - 1e-9) guides.push(<line key={'gd' + i} x1={BX + v * BW} x2={BX + v * BW} y1={yTop} y2={yBot} stroke={c} strokeWidth="1.6" strokeDasharray="5 4" />);
    });
  }

  // —— 读数 ——
  const cmp = (a, b, c, e) => { const l = a * e, r = c * b; return l === r ? '=' : l < r ? '<' : '>'; };
  let main, note;
  const isSet = shape === 'set';
  const descr = (nn, dd) => (isSet ? `一共 ${dd} 个，涂了 ${nn} 个` : nn > dd ? `每个平均分成 ${dd} 份，涂了 ${nn} 份` : `平均分成 ${dd} 份，涂了 ${nn} 份`);
  if (mode === 'add') {
    const sign = join === '-' ? '−' : '+';
    const op = join || '+';
    if (!join) {
      main = <><Fr n={n} d={d} /> + <Fr n={n2} d={d2} /> = ?</>;
      note = d === d2 ? '每份一样大。点“相加”或“相减”' : '两条的每份不一样大。点“相加”或“相减”';
    } else if (op === '-' && v2 > v1 + 1e-9) {
      main = <><Fr n={n} d={d} /> − <Fr n={n2} d={d2} /></>;
      note = '减数比被减数大，不够减';
    } else {
      const a = n * (L / d), b = n2 * (L / d2), r = op === '+' ? a + b : a - b;
      main = d === d2
        ? <><Fr n={n} d={d} /> {sign} <Fr n={n2} d={d2} /> = <Fr n={r} d={L} />{gcd(r, L) > 1 && <> = <Simple n={r} d={L} /></>}</>
        : <><Fr n={n} d={d} /> {sign} <Fr n={n2} d={d2} /> = <Fr n={a} d={L} /> {sign} <Fr n={b} d={L} /> = <Fr n={r} d={L} />{gcd(r, L) > 1 && <> = <Simple n={r} d={L} /></>}</>;
      note = d === d2
        ? `每份都是 1/${d}，分母不变，分子${op === '+' ? '相加' : '相减'}：${n} ${sign} ${n2} = ${r}`
        : `先都分成 ${L} 份（通分），每份一样大，再${op === '+' ? '合起来' : '去掉'}数一数`;
    }
  } else if (mode === 'equal' && !has2) {
    const k = (n * D) / d, ok = Math.abs(k - Math.round(k)) < 1e-9;
    main = ok ? <><Fr n={n} d={d} /> = <Fr n={Math.round(k)} d={D} /></> : <><Fr n={n} d={d} /> = <Fr n="?" d={D} /></>;
    if (!ok) note = `分成 ${D} 份时，涂色的边落不到格线上`;
    else if (D === d) note = '分法一样';
    else if (D % d === 0) note = `每份再平均分成 ${D / d} 份：分子、分母都乘 ${D / d}`;
    else if (d % D === 0) note = `每 ${d / D} 份合成 1 份：分子、分母都除以 ${d / D}`;
    else note = '涂色部分一样长，大小不变';
  } else if (second) {
    const s = cmp(n, d, n2, d2);
    main = <><Fr n={n} d={d} /> {s} <Fr n={n2} d={d2} /></>;
    if (s === '=') note = '涂色部分一样多';
    else if (d === d2) note = `分母相同，每份一样大，涂的份数多的大`;
    else if (n === n2) note = `分子相同，分母越大，每份越小`;
    else note = '看涂色部分谁更长';
    if (isSet) note = `${descr(n, d)}；${descr(n2, d2)}`;
  } else {
    main = <><Fr n={n} d={d} />{n % d === 0 ? <> = {n / d}</> : n > d ? <> = <Simple n={n} d={d} mixed /></> : null}</>;
    note = descr(n, d) + (n > 0 && n <= d && !isSet ? `，有 ${n} 个 1/${d}` : '');
  }

  const lab = (base, two) => (isSet ? (base === 'n' ? '涂色' : '总数') : base === 'n' ? '分子' : '分母') + (two ? (two === 1 ? '①' : '②') : '');
  const pair = second && !(mode === 'equal' && !has2);

  return (
    <Frame>
      <Svg w={W} h={H}>
        {models.map(drawModel)}
        {guides}
      </Svg>
      <Readout>{main}</Readout>
      <Note>{note}</Note>
      <Slider label={lab('n', pair && 1)} value={n} min={0} max={nMax(d)} onChange={setN} />
      <Slider label={lab('d', pair && 1)} value={d} min={1} max={maxD} onChange={changeD(setD, setN, n)} />
      {pair && <Slider label={lab('n', 2)} value={n2} min={0} max={nMax(d2)} onChange={setN2} />}
      {pair && <Slider label={lab('d', 2)} value={d2} min={1} max={maxD} onChange={changeD(setD2, setN2, n2)} />}
      {mode === 'equal' && !has2 && <Slider label={isSet ? '分组' : '下面分成'} value={D} min={1} max={maxD} onChange={setDD} show={v => v + ' 份'} />}
      {mode === 'add' && (
        <Row>
          <Btn on={join === '+'} onClick={() => doJoin('+')}>相加</Btn>
          <Btn on={join === '-'} onClick={() => doJoin('-')}>相减</Btn>
        </Row>
      )}
    </Frame>
  );
}
