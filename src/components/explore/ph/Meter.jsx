'use client';
// meter：仪器读数。拖动看刻度怎么读，可以先遮住读数自己读。
// 参数：type（"vernier10" "vernier20" "vernier50" "micrometer" "ammeter3" "ammeter06" "voltmeter3" "voltmeter15" "ohm" "ruler" "thermo"）
//       value：游标卡尺、螺旋测微器用 mm，刻度尺用 cm，电表用 A / V，欧姆表用 Ω（真实阻值），温度计用 ℃
// 说明：explore 自己的 kind 已经占了 "kind" 这个名字，仪器种类写在 type 里（也认 tool、mode）。
import { useCallback, useId, useRef, useState } from 'react';
import { K, num, clamp, fmt, Frame, Svg, Readout, Note, Row, Btn, Slider, useDrag } from '../common';

const W = 340;
const TYPES = { vernier10: 23.4, vernier20: 11.55, vernier50: 22.36, micrometer: 5.693, ammeter3: 1.74, ammeter06: 0.36, voltmeter3: 2.25, voltmeter15: 8.5, ohm: 1200, ruler: 3.46, thermo: 23 };
const fd = (v, d) => { const t = Math.abs(v).toFixed(d); return (v < 0 && +t !== 0 ? '−' : '') + t; };
const T = ({ x, y, children, c = K.ink, a = 'middle', s = 14, b = 600, halo = true }) => (
  <text x={x} y={y} fontSize={s} fill={c} fontWeight={b} textAnchor={a} stroke={halo ? '#fff' : 'none'} strokeWidth={halo ? 3.5 : 0} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>{children}</text>
);
const Tick = ({ x, y1, y2, hot, w = 1 }) => <line x1={x} x2={x} y1={y1} y2={y2} stroke={hot === 'acc' ? K.acc2 : hot ? K.warm : K.ink} strokeWidth={hot ? w + 1 : w} />;
const range = (a, b) => { const o = []; for (let i = a; i <= b; i++) o.push(i); return o; };

// ———— 每种仪器：范围、步长、小数位 ————
function spec(t, v0) {
  if (t.startsWith('vernier')) {
    const n = +t.slice(7), prec = 1 / n, span = { 10: 20, 20: 28, 50: 56 }[n]; // 游标总长 n−1 mm
    const v = clamp(v0, 0, 150), start = Math.max(0, Math.min(Math.floor(v) - 3, 150));
    return { n, prec, span, start, lo: start, hi: Math.min(150, start + span - n), step: prec, dec: n === 10 ? 1 : 2, unit: 'mm' };
  }
  if (t === 'micrometer') { const v = clamp(v0, 0, 25), lo = Math.max(0, Math.floor(v) - 3); return { lo, hi: Math.min(25, lo + 6), step: 0.001, dec: 3, unit: 'mm' }; }
  if (t === 'ammeter3') return { full: 3, lo: 0, hi: 3, step: 0.01, dec: 2, unit: 'A', div: 0.1 };
  if (t === 'ammeter06') return { full: 0.6, lo: 0, hi: 0.6, step: 0.01, dec: 2, unit: 'A', div: 0.02 };
  if (t === 'voltmeter3') return { full: 3, lo: 0, hi: 3, step: 0.01, dec: 2, unit: 'V', div: 0.1 };
  if (t === 'voltmeter15') return { full: 15, lo: 0, hi: 15, step: 0.1, dec: 1, unit: 'V', div: 0.5 };
  if (t === 'ruler') { const len = clamp(Math.ceil(v0) + 1, 6, 20); return { len, lo: 0.1, hi: len - 0.4, step: 0.01, dec: 2, unit: 'cm' }; }
  if (t === 'thermo') {
    if (v0 >= 35 && v0 <= 42 && Math.abs(v0 - Math.round(v0)) > 1e-6) return { clin: true, lo: 35, hi: 42, step: 0.1, dec: 1, unit: '℃' };
    const lo = clamp(Math.floor((v0 - 15) / 10) * 10, -20, 70); return { lo, hi: lo + 40, step: 1, dec: 0, unit: '℃' };
  }
  return { lo: 1, hi: 1e5, step: 1, dec: 0, unit: 'Ω' };
}
const snap = (v, s) => clamp(Math.round(v / s.step) * s.step, s.lo, s.hi);

// ———— 游标卡尺 ————
function Vernier({ s, v, hide, grab, clip }) {
  const { n, prec, span, start } = s, px = 316 / span, x0 = 14, X = mm => x0 + (mm - start) * px;
  const k = Math.round(v / prec), mm = Math.floor(k / n), j = k - mm * n; // 主尺整毫米、游标第 j 条对齐
  const dv = (n - 1) / n, end = Math.min(150, start + span), Y = 80;
  const lab = i => (n === 50 ? (i % 5 === 0 ? String((i / 5) % 10) : null) : i % 5 === 0 ? String(i) : null);
  // 放大镜：以第 c 条游标线为中心，左右各 2.6 mm。遮住读数时故意偏开，不泄露答案
  const c = clamp(hide ? j + ((k * 7) % 3) - 1 : j, 0, n), cm = v + c * dv, zx = 60, ZX = m => 170 + (m - cm) * zx, zy = 188;
  return (
    <g>
      <T x={14} y={14} a="start" s={13} b={400} c={K.mute}>主尺（数字单位 cm）</T>
      <rect x={0} y={22} width={W} height={Y - 22} fill={K.grid} />
      <line x1={0} x2={W} y1={Y} y2={Y} stroke={K.ink} strokeWidth={1.2} />
      {range(start, end).map(m => {
        const big = m % 10 === 0, mid = m % 5 === 0;
        return <g key={m}><Tick x={X(m)} y1={Y} y2={Y - (big ? 26 : mid ? 20 : 13)} hot={hide ? false : m === mm + j ? true : m === mm ? 'acc' : false} />{big && <T x={X(m)} y={48} s={15} halo={false}>{m / 10}</T>}</g>;
      })}
      <g style={{ cursor: 'grab', touchAction: 'none' }} onPointerDown={grab}>
        <rect x={X(v) - 12} y={Y} width={(n - 1) * px + 24} height={44} fill="#fff" stroke={K.ink} strokeWidth={1.2} />
        {range(0, n).map(i => <g key={i}><Tick x={X(v + i * dv)} y1={Y} y2={Y + (i % 5 === 0 ? 17 : 11)} hot={!hide && i === j} />{lab(i) && <T x={X(v + i * dv)} y={Y + 33} s={13} halo={false}>{lab(i)}</T>}</g>)}
      </g>
      <defs><clipPath id={clip}><rect x={14} y={142} width={312} height={84} rx={10} /></clipPath></defs>
      <rect x={14} y={142} width={312} height={84} rx={10} fill="#fff" />
      <g clipPath={`url(#${clip})`}>
        <rect x={14} y={142} width={312} height={zy - 142} fill={K.grid} />
        {range(Math.max(0, Math.floor(cm - 3)), Math.min(150, Math.ceil(cm + 3))).map(m => <Tick key={m} x={ZX(m)} y1={zy - 26} y2={zy} w={1.6} hot={!hide && Math.abs(m - (v + j * dv)) < 1e-6} />)}
        <line x1={14} x2={326} y1={zy} y2={zy} stroke={K.ink} strokeWidth={1.2} />
        {range(Math.max(0, c - 3), Math.min(n, c + 3)).map(i => <g key={i}><Tick x={ZX(v + i * dv)} y1={zy} y2={zy + 16} w={1.6} hot={!hide && i === j} /><T x={ZX(v + i * dv)} y={zy + 32} s={13} halo={false} c={!hide && i === j ? K.warm : K.ink}>{i}</T></g>)}
      </g>
      <rect x={14} y={142} width={312} height={84} rx={10} fill="none" stroke={K.line} strokeWidth={1.5} />
      <T x={26} y={158} a="start" s={13} b={400} c={K.mute} halo={false}>放大看：上主尺，下游标（第几条线）</T>
    </g>
  );
}

// ———— 螺旋测微器 ————
function Micro({ v, hide, grab }) {
  const cy = 98, px = 15, ws = v <= 10 ? 0 : Math.ceil((v - 10) / 5) * 5, X = m => 34 + (m - ws) * px, ex = X(v);
  const half = Math.floor(v * 2 + 1e-7), d = (v - half * 0.5) / 0.01, R = 80;
  const js = range(Math.ceil(d - 9.5), Math.floor(d + 9.5));
  return (
    <g>
      <rect x={ws > 0 ? 0 : 14} y={cy - 30} width={ex - (ws > 0 ? 0 : 14)} height={60} fill={K.grid} stroke={K.ink} strokeWidth={1.2} />
      <line x1={ws > 0 ? 0 : 14} x2={ex} y1={cy} y2={cy} stroke={K.ink} strokeWidth={1.4} />
      {range(Math.max(0, ws - 2), Math.floor(v + 1e-7)).map(m => <g key={m}><Tick x={X(m)} y1={cy} y2={cy - (m % 5 === 0 ? 13 : 9)} w={1.2} />{m % 5 === 0 && ex - X(m) > 5 && <T x={X(m)} y={cy - 16} s={13} halo={false}>{m}</T>}</g>)}
      {range(Math.max(0, ws - 2), Math.floor(v - 0.5 + 1e-7)).map(m => <Tick key={'h' + m} x={X(m + 0.5)} y1={cy} y2={cy + 9} w={1.2} hot={!hide && half % 2 === 1 && m * 2 + 1 === half} />)}
      <g style={{ cursor: 'grab', touchAction: 'none' }} onPointerDown={grab}>
        <polygon points={`${ex},${cy - R} ${ex + 44},${cy - R - 8} ${W},${cy - R - 8} ${W},${cy + R + 8} ${ex + 44},${cy + R + 8} ${ex},${cy + R}`} fill="#fff" stroke={K.ink} strokeWidth={1.4} />
        <line x1={ex + 44} x2={ex + 44} y1={cy - R - 8} y2={cy + R + 8} stroke={K.line} strokeWidth={1.5} />
        {js.map(j => {
          const th = ((j - d) * 7.2 * Math.PI) / 180, y = cy - R * Math.sin(th), m = ((j % 50) + 50) % 50;
          return <g key={j}><line x1={ex} x2={ex + (m % 5 === 0 ? 16 : 10)} y1={y} y2={y} stroke={K.ink} strokeWidth={1.2} />{m % 5 === 0 && Math.abs(th) < 1.3 && <T x={ex + 20} y={y + 5} a="start" s={13} halo={false}>{m}</T>}</g>;
        })}
        {!hide && <line x1={ex} x2={ex + 17} y1={cy} y2={cy} stroke={K.warm} strokeWidth={1.4} strokeDasharray="3 2" />}
        <T x={Math.min(ex + 96, W - 44)} y={cy + 5} s={13} b={400} c={K.mute} halo={false}>可动刻度</T>
      </g>
      {ex > 80 && <T x={ws > 0 ? 8 : 16} y={cy + 48} a="start" s={13} b={400} c={K.mute}>固定刻度</T>}
    </g>
  );
}

// ———— 指针表 ————
const CX = 170, CY = 176, RA = 138, A0 = 145, AS = 110; // 弧从 145° 到 35°
const pol = (r, f) => { const a = ((A0 - AS * f) * Math.PI) / 180; return [CX + r * Math.cos(a), CY - r * Math.sin(a)]; };
const arcP = r => { const [a, b] = pol(r, 0), [c, d] = pol(r, 1); return `M ${a} ${b} A ${r} ${r} 0 0 1 ${c} ${d}`; };
const RTick = ({ f, len, w = 1.2 }) => { const [a, b] = pol(RA, f), [c, d] = pol(RA - len, f); return <line x1={a} y1={b} x2={c} y2={d} stroke={K.ink} strokeWidth={w} />; };
function Dial({ f, grab, unit, children }) {
  const [nx, ny] = pol(RA - 3, f);
  return (
    <g>
      <rect x={8} y={2} width={W - 16} height={222} rx={16} fill="#fff" stroke={K.line} strokeWidth={2} />
      <path d={arcP(RA)} fill="none" stroke={K.ink} strokeWidth={1.4} />
      {children}
      <T x={52} y={172} s={26} b={700}>{unit}</T>
      <line x1={CX} y1={CY} x2={nx} y2={ny} stroke={K.bad} strokeWidth={1.8} />
      <circle cx={CX} cy={CY} r={8} fill={K.ink} />
      <path d={arcP(RA - 20)} fill="none" stroke="transparent" strokeWidth={76} pointerEvents="stroke" style={{ cursor: 'grab', touchAction: 'none' }} onPointerDown={grab} />
    </g>
  );
}
function Panel({ t, s, v, grab }) {
  const am = t.startsWith('am'), up = am ? ['0', '1', '2', '3'] : ['0', '5', '10', '15'], dn = am ? ['0', '0.2', '0.4', '0.6'] : ['0', '1', '2', '3'];
  const useUp = am ? s.full === 3 : s.full === 15, term = am ? ['0.6', '3'] : ['3', '15'], used = String(s.full);
  return (
    <Dial f={v / s.full} grab={grab} unit={s.unit}>
      {range(0, 30).map(i => <RTick key={i} f={i / 30} len={i % 10 === 0 ? 17 : i % 5 === 0 ? 13 : 8} w={i % 10 === 0 ? 1.8 : 1.1} />)}
      {range(0, 3).map(i => { const [a, b] = pol(RA + 13, i / 3), [c, d] = pol(RA - 30, i / 3); return <g key={i}><T x={a} y={b + 5} s={15} c={useUp ? K.ink : K.mute} b={useUp ? 700 : 400}>{up[i]}</T><T x={c} y={d + 5} s={14} c={useUp ? K.mute : K.ink} b={useUp ? 400 : 700}>{dn[i]}</T></g>; })}
      {['−', ...term].map((x, i) => { const on = i === 0 || x === used, a = 90 + i * 80; return <g key={x}><circle cx={a} cy={205} r={6} fill={on ? K.acc : '#fff'} stroke={on ? K.acc : K.mute} strokeWidth={2} /><T x={a + 12} y={210} a="start" s={14} c={on ? K.ink : K.mute}>{x}</T></g>; })}
    </Dial>
  );
}
const R0 = 15; // 欧姆表表盘的中值
const of = d => R0 / (R0 + d);
const OT = [...range(0, 20).map(i => i / 2), ...range(11, 20), ...range(11, 20).map(i => i * 2), 45, 50, 60, 70, 80, 90, 100, 150, 200, 300, 400, 500];
function Ohm({ d, mult, grab }) {
  return (
    <Dial f={of(d)} grab={grab} unit="Ω">
      {OT.map(x => <RTick key={x} f={of(x)} len={[0, 5, 10, 15, 20, 30, 40, 50, 100, 200, 500].includes(x) ? 15 : 8} w={1.1} />)}<RTick f={0} len={15} />
      {[0, 5, 10, 15, 20, 30, 50, 100].map(x => { const [a, b] = pol(RA + 14, of(x)); return <T key={x} x={a} y={b + 5} s={14} b={600}>{x}</T>; })}
      <T x={pol(RA + 14, 0)[0]} y={pol(RA + 14, 0)[1] + 6} s={18}>∞</T>
      <T x={CX} y={212} s={15} c={K.acc}>选择开关：×{mult === 1000 ? '1k' : mult}</T>
    </Dial>
  );
}

// ———— 刻度尺 ————
function Ruler({ s, v, hide, grab, clip }) {
  const px = 304 / s.len, X = c => 18 + c * px, Y = 72, zx = 43, base = Math.floor(v * 10 + 1e-6), cm = base + 0.5, ZX = m => 170 + (m - cm) * zx, zy = 176;
  return (
    <g>
      <g style={{ cursor: 'grab', touchAction: 'none' }} onPointerDown={grab}>
        <rect x={X(0)} y={18} width={Math.max(1, v * px)} height={Y - 18} fill={K.soft} stroke={K.acc} strokeWidth={1.4} />
        <rect x={X(v) - 24} y={6} width={48} height={Y - 6} fill="transparent" />
      </g>
      <rect x={6} y={Y} width={W - 12} height={56} fill="#fff" stroke={K.ink} strokeWidth={1.2} />
      <T x={W - 12} y={Y + 51} a="end" s={13} b={400} c={K.mute} halo={false}>单位 cm</T>
      {range(0, s.len * 10).map(i => <Tick key={i} x={X(i / 10)} y1={Y} y2={Y + (i % 10 === 0 ? 19 : i % 5 === 0 ? 14 : 9)} w={i % 10 === 0 ? 1.3 : 0.9} />)}
      {range(0, s.len).filter(i => s.len <= 14 || i % 2 === 0).map(i => <T key={i} x={X(i)} y={Y + 33} s={13} halo={false}>{i}</T>)}
      <defs><clipPath id={clip}><rect x={14} y={136} width={312} height={84} rx={10} /></clipPath></defs>
      <rect x={14} y={136} width={312} height={84} rx={10} fill="#fff" />
      <g clipPath={`url(#${clip})`}>
        <rect x={0} y={150} width={ZX(v * 10)} height={zy - 150} fill={K.soft} /><line x1={ZX(v * 10)} x2={ZX(v * 10)} y1={150} y2={zy} stroke={K.acc} strokeWidth={2} />
        <line x1={14} x2={326} y1={zy} y2={zy} stroke={K.ink} strokeWidth={1.2} />
        {range(Math.max(0, base - 4), base + 5).map(m => <g key={m}><Tick x={ZX(m)} y1={zy} y2={zy + (m % 10 === 0 ? 24 : m % 5 === 0 ? 20 : 14)} w={1.6} hot={!hide && m === base} />{(!hide || m % 10 === 0) && (m === base || m === base + 1 || m % 10 === 0) && <T x={ZX(m)} y={zy + 38} s={13} halo={false} c={!hide && m === base ? K.warm : K.ink}>{fd(m / 10, 1)}</T>}</g>)}
      </g>
      <rect x={14} y={136} width={312} height={84} rx={10} fill="none" stroke={K.line} strokeWidth={1.5} />
      <T x={318} y={153} a="end" s={13} b={400} c={K.mute}>末端放大</T>
    </g>
  );
}

// ———— 温度计 ————
function Thermo({ s, v, hide, grab }) {
  const top = 22, H = 220, py = H / (s.hi - s.lo), Y = t => top + H - (t - s.lo) * py, x = 170, n = Math.round((s.hi - s.lo) / s.step), big = 10, y = Y(v);
  return (
    <g>
      <rect x={x - 34} y={6} width={58} height={244} rx={14} fill="#fff" stroke={K.line} strokeWidth={2} />
      <rect x={x + 4} y={12} width={8} height={252} rx={4} fill={K.grid} stroke={K.mute} strokeWidth={1} />
      <circle cx={x + 8} cy={268} r={12} fill={K.bad} />
      <rect x={x + 5} y={y} width={6} height={262 - y} fill={K.bad} />
      {range(0, n).map(i => { const t = s.lo + i * s.step, b = i % big === 0, yy = Y(t); return <g key={i}><line x1={x + 1} x2={x + 1 - (b ? 16 : i % 5 === 0 ? 12 : 7)} y1={yy} y2={yy} stroke={K.ink} strokeWidth={b ? 1.4 : 0.9} />{b && <T x={x - 40} y={yy + 5} a="end" s={14}>{fd(t, 0)}</T>}</g>; })}
      <T x={x - 78} y={18} s={14} c={K.mute}>℃</T>
      <line x1={x + 14} x2={W - 74} y1={y} y2={y} stroke={K.acc} strokeWidth={1.4} strokeDasharray="5 4" />
      <T x={W - 8} y={y + 5} a="end" s={14} c={K.acc}>视线相平</T>
      {!hide && <T x={x + 34} y={y - 7} a="start" s={15} c={K.bad} b={700}>{fd(v, s.dec)}</T>}
      <rect x={x - 34} y={6} width={150} height={256} fill="transparent" style={{ cursor: 'grab', touchAction: 'none' }} onPointerDown={grab} />
    </g>
  );
}

const ohmRound = d => { const q = d < 20 ? 0.1 : d < 100 ? 1 : 10; return Math.round(d / q) * q; };
const twoSig = v => Number(v.toPrecision(2));

export default function Meter({ p = {} }) {
  p = p && typeof p === 'object' ? p : {};
  const t0 = [p.type, p.tool, p.mode, p.kind].find(k => typeof k === 'string' && k in TYPES) || 'vernier10';
  const raw0 = num(p.value, TYPES[t0]), raw = Number.isFinite(raw0) && p.value !== '' && !Array.isArray(p.value) ? raw0 : TYPES[t0];
  const v00 = t0 === 'ruler' ? clamp(raw > 20 ? raw / 10 : raw, 0.1, 19.6) : t0 === 'thermo' ? clamp(raw, -20, 110) : raw;
  const [t, setT] = useState(t0);
  const [v, setV] = useState(() => (t0 === 'ohm' ? clamp(raw, 1, 1e5) : snap(v00, spec(t0, v00))));
  const [mult, setMult] = useState(() => (v <= 50 ? 1 : v <= 500 ? 10 : v <= 5000 ? 100 : 1000));
  const [hide, setHide] = useState(false);
  const svgRef = useRef(null), st = useRef(null), clip = 'mt' + useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const s = spec(t, v00), dial = /meter(3|06|15)$/.test(t);
  const live = useRef(null); live.current = { v, s, t, mult };

  const onMove = useCallback((id, q) => {
    const { v: cur, s: sp, t: ty, mult: mu } = live.current;
    if (id === 'dial' || id === 'ohm') {
      const a = (Math.atan2(CY - q.y, q.x - CX) * 180) / Math.PI, f = clamp((A0 - (a < -90 ? a + 360 : a)) / AS, 0, 1);
      if (id === 'dial') setV(snap(f * sp.full, sp));
      else setV(clamp(twoSig(Math.max(0.1, R0 / Math.max(f, 0.001) - R0) * mu), 1, 1e5));
      return;
    }
    if (!st.current) st.current = { q, v: cur };
    const dx = q.x - st.current.q.x, dy = q.y - st.current.q.y;
    const per = ty.startsWith('vernier') ? dx / (316 / sp.span) : ty === 'micrometer' ? dx / 60 + dy / 1000 : ty === 'ruler' ? dx / (304 / sp.len) : (-dy * (sp.hi - sp.lo)) / 220;
    setV(snap(st.current.v + per, sp));
  }, []);
  const drag = useDrag(svgRef, onMove);
  const grab = id => e => { st.current = null; drag(id)(e); };

  let pic, H = 226, head, notes = [];
  if (t.startsWith('vernier')) {
    const k = Math.round(v / s.prec), mm = Math.floor(k / s.n), j = k - mm * s.n;
    pic = <Vernier s={s} v={v} hide={hide} grab={grab('m')} clip={clip} />; H = 230;
    head = `${mm} mm + ${j} × ${fd(s.prec, s.dec)} mm = ${fd(v, s.dec)} mm`;
    notes = [`主尺读游标 0 刻度线左边最近的整毫米：${mm} mm`, `游标第 ${j} 条线和主尺刻度对齐；${s.n} 分度，不估读`];
  } else if (t === 'micrometer') {
    const half = Math.floor(v * 2 + 1e-7) / 2, d = (v - half) / 0.01;
    pic = <Micro v={v} hide={hide} grab={grab('m')} />; H = 196;
    head = `${fd(half, 1)} + ${fd(Math.max(0, v - half), 3)} = ${fd(v, 3)} mm`;
    notes = [half % 1 ? '下方的半毫米线已经露出，固定刻度要加 0.5 mm' : '下方新的半毫米线还没露出，固定刻度读整毫米', `可动刻度 ${fd(Math.max(0, d), 1)} 格 × 0.01 mm（估读到十分之一格）`];
  } else if (dial) {
    pic = <Panel t={t} s={s} v={v} grab={grab('dial')} />; H = 228;
    head = `读数 ${fd(v, s.dec)} ${s.unit}`;
    const kk = Math.floor(v / s.div + 1e-6);
    notes = [`量程 ${s.full} ${s.unit}，分度值 ${s.div} ${s.unit}；指针过了 ${kk} 小格（${fd(kk * s.div, s.div === 0.02 ? 2 : 1)} ${s.unit}）`,
      s.div === 0.1 ? `估读到分度值的下一位：0.01 ${s.unit}` : s.div === 0.02 ? '分度值 0.02，估读到同一位：0.01 A（半格）' : '分度值 0.5，估读到同一位：0.1 V（五分之一格）'];
  } else if (t === 'ohm') {
    const d = v / mult, f = of(d), rd = ohmRound(d);
    pic = <Ohm d={d} mult={mult} grab={grab('ohm')} />; H = 228;
    const far = d > 500;
    head = far ? '指针几乎指到 ∞，读不准' : `${fmt(rd, 1)} × ${mult} Ω = ${fmt(rd * mult, 1)} Ω`;
    notes = [f < 0.2 ? (mult < 1000 ? '指针偏角太小：换更大的倍率' : '指针偏角太小，已经是最大倍率') : f > 0.8 ? (mult > 1 ? '指针偏角太大：换更小的倍率' : '指针偏角太大，已经是最小倍率') : '指针在中间附近，读数比较准', '刻度左密右疏，右端是 0；每次换倍率都要重新欧姆调零'];
  } else if (t === 'ruler') {
    const base = Math.floor(v * 10 + 1e-6), e = Math.round(v * 100 - base * 10);
    pic = <Ruler s={s} v={v} hide={hide} grab={grab('m')} clip={clip} />; H = 224;
    head = `${fd(v, 2)} cm = ${fd(v * 10, 1)} mm`;
    notes = [`分度值 1 mm：准确读出 ${fd(base / 10, 1)} cm，再估读 ${fd(e / 100, 2)} cm`, e === 0 ? '末端正对刻度线，估读位也要写 0' : '估读到分度值的下一位'];
  } else {
    pic = <Thermo s={s} v={v} hide={hide} grab={grab('m')} />; H = 284;
    head = `${fd(v, s.dec)} ℃`;
    notes = [`分度值 ${s.step} ℃，视线与液柱的液面相平`, v < 0 ? `液面在 0 刻度线下方，从 0 往下数，读作零下 ${fd(-v, 0)} 摄氏度` : s.clin ? '体温计可以离开人体读数' : '读数时玻璃泡不能离开被测物体'];
  }
  if (hide) { head = '先自己读一读'; notes = []; }
  const ohm = t === 'ohm', step = t === 'micrometer' ? 0.001 : s.step, bt = d => setV(snap(v + d * step, s));
  const swap = nt => { const a = spec(t, v), b = spec(nt, v); setV(snap((v / a.full) * b.full, b)); setT(nt); };
  const pair = t.startsWith('am') ? ['ammeter06', 'ammeter3'] : t.startsWith('volt') ? ['voltmeter3', 'voltmeter15'] : null;
  return (
    <Frame>
      <Svg w={W} h={H} svgRef={svgRef}>{pic}</Svg>
      <Readout>{head}</Readout>
      {notes.map((x, i) => <Note key={i}>{x}</Note>)}
      {ohm ? <Slider label="被测电阻" value={Math.log10(v)} min={0} max={5} step={0.01} onChange={x => setV(clamp(twoSig(10 ** x), 1, 1e5))} show={() => (hide ? '？' : `${fmt(v)} Ω`)} />
        : <Slider label={t.startsWith('vernier') ? '移动游标' : t === 'micrometer' ? '转动' : t === 'thermo' ? '温度' : t === 'ruler' ? '长度' : '指针'} value={v} min={s.lo} max={s.hi} step={t === 'micrometer' ? 0.01 : s.step} onChange={x => setV(snap(x, s))} show={x => (hide ? '？' : fd(x, s.dec))} />}
      <Row>
        {ohm && [1, 10, 100, 1000].map(m => <Btn key={m} on={mult === m} onClick={() => setMult(m)}>×{m === 1000 ? '1k' : m}</Btn>)}
        {!ohm && <Btn onClick={() => bt(-1)}>−{fd(step, s.dec)}</Btn>}
        {!ohm && <Btn onClick={() => bt(1)}>+{fd(step, s.dec)}</Btn>}
        {pair && pair.map(k => <Btn key={k} on={t === k} onClick={() => t !== k && swap(k)}>{spec(k, 0).full} {s.unit}</Btn>)}
        <Btn on={hide} onClick={() => setHide(h => !h)}>{hide ? '看读数' : '遮住读数'}</Btn>
      </Row>
    </Frame>
  );
}
