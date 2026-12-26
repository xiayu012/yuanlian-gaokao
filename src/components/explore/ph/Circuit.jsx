'use client';
// circuit：直流电路图 + 电表示数，拖滑动变阻器的滑片。
// 参数：mode "single" 定值电阻串滑动变阻器 / "series" 两电阻串联 / "parallel" 并联 / "divider" 分压；
//       E(6 V) r(0 内阻) R1(10 Ω) R2(20 Ω，或变阻器最大值) show 可含 "power" "ui"
import { useCallback, useMemo, useRef, useState } from 'react';
import { K, num, clamp, Frame, Svg, Readout, Note, Row, Btn, Slider, Handle, useDrag } from '../common';

const W = 340;
const arr = v => (Array.isArray(v) ? v : typeof v === 'string' ? [v] : []);
// 三位有效数字，去掉多余的 0
const sg = (v, n = 3) => { if (!Number.isFinite(v) || Math.abs(v) < 1e-12) return '0'; const s = Number(v.toPrecision(n)); return (s < 0 ? '−' : '') + String(Math.abs(s)); };
const amp = i => (i > 0 && i < 0.01 ? `${sg(i * 1000)} mA` : `${sg(i)} A`);
const niceStep = (span, n) => { const q = span / n, p = 10 ** Math.floor(Math.log10(q)), m = q / p; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p; };

const wire = { fill: 'none', stroke: K.ink, strokeWidth: 1.6, strokeLinejoin: 'round' };
const T = ({ x, y, children, c = K.ink, a = 'middle', s = 14, b = 600 }) => (
  <text x={x} y={y} fontSize={s} fill={c} fontWeight={b} textAnchor={a} stroke="#fff" strokeWidth={3.5} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>{children}</text>
);
const Meter = ({ x, y, t, c = K.acc }) => (
  <g><circle cx={x} cy={y} r={14} fill="#fff" stroke={c} strokeWidth={2} /><text x={x} y={y + 5} fontSize="15" fontWeight="700" fill={c} textAnchor="middle">{t}</text></g>
);
const Res = ({ x, y, w = 60, fill = '#fff' }) => <rect x={x - w / 2} y={y - 9} width={w} height={18} fill={fill} stroke={K.ink} strokeWidth={1.8} />;
// 电流方向的小三角：朝 (dx,dy)
const Dir = ({ x, y, dx, dy, on }) => (on ? <polygon points={`${x + 7 * dx},${y + 7 * dy} ${x - 5 * dx - 5 * dy},${y - 5 * dy + 5 * dx} ${x - 5 * dx + 5 * dy},${y - 5 * dy - 5 * dx}`} fill={K.warm} /> : null);

// 电源（正极在左）和开关，画在 y=40 的导线上
function Top({ E, r, on }) {
  return (
    <g>
      <rect x={106} y={26} width={9} height={28} fill="#fff" />
      <line x1={106} x2={106} y1={27} y2={53} stroke={K.ink} strokeWidth={1.8} />
      <line x1={115} x2={115} y1={33} y2={47} stroke={K.ink} strokeWidth={4} />
      <T x={95} y={35} s={14}>+</T><T x={127} y={35} s={14}>−</T>
      <T x={110} y={17} s={14}>{r > 0 ? `E = ${sg(E)} V，r = ${sg(r)} Ω` : `电源 ${sg(E)} V`}</T>
      <rect x={208} y={34} width={34} height={12} fill="#fff" />
      <line x1={208} y1={40} x2={on ? 242 : 238} y2={on ? 40 : 23} stroke={K.ink} strokeWidth={2} />
      <circle cx={208} cy={40} r={3} fill={K.ink} /><circle cx={242} cy={40} r={3} fill={K.ink} />
      <T x={256} y={29} s={14}>S</T>
    </g>
  );
}

function solve(mode, E, r, R1, R2, x) {
  if (mode === 'series') { const I = E / (R1 + R2 + r); return { I, I1: I, I2: I, U1: I * R1, U2: I * R2, U: E - I * r, Rx: R2 }; }
  if (mode === 'parallel') { const Rp = (R1 * R2) / (R1 + R2), I = E / (Rp + r), U = I * Rp; return { I, I1: U / R1, I2: U / R2, U1: U, U2: U, U, Rx: R2 }; }
  if (mode === 'divider') { const a = x * R2, Rp = (a * R1) / (a + R1), I = E / (Rp + R2 - a + r), U1 = I * Rp; return { I, I1: U1 / R1, I2: 0, U1, U2: 0, U: E - I * r, Rx: a }; }
  const Rx = x * R2, I = E / (R1 + Rx + r); return { I, I1: I, I2: I, U1: I * R1, U2: I * Rx, U: E - I * r, Rx };
}

// 小坐标图：fns 画折线，pts 画点
function Plot({ xm, ym, xl, yl, children }) {
  const H = 156, L = 40, R = 14, TT = 20, B = 24;
  const X = v => L + (v / xm) * (W - L - R), Y = v => H - B - (v / ym) * (H - TT - B);
  const sx = niceStep(xm, 4), sy = niceStep(ym, 3), xs = [], ys = [];
  for (let v = sx; v <= xm * 0.93; v += sx) xs.push(v);
  for (let v = sy; v <= ym * 0.95; v += sy) ys.push(v);
  return (
    <Svg w={W} h={H}>
      {xs.map(v => <g key={'x' + v}><line x1={X(v)} x2={X(v)} y1={TT} y2={H - B} stroke={K.grid} /><text x={X(v)} y={H - 8} fontSize="13" fill={K.mute} textAnchor="middle">{sg(v)}</text></g>)}
      {ys.map(v => <g key={'y' + v}><line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} stroke={K.grid} /><text x={L - 5} y={Y(v) + 4} fontSize="13" fill={K.mute} textAnchor="end">{sg(v)}</text></g>)}
      <path d={`M ${L} ${TT - 6} V ${H - B} H ${W - R + 6}`} fill="none" stroke={K.mute} strokeWidth={1.5} />
      <T x={L + 6} y={13} a="start" s={13} c={K.ink}>{yl}</T>
      <T x={W - 8} y={H - B - 6} a="end" s={13} c={K.ink}>{xl}</T>
      {children(X, Y)}
    </Svg>
  );
}
const Dot = ({ x, y, c }) => <circle cx={x} cy={y} r={5.5} fill={c} stroke="#fff" strokeWidth={2} />;

export default function Circuit({ p = {} }) {
  p = p && typeof p === 'object' ? p : {};
  const mode = ['single', 'series', 'parallel', 'divider'].includes(p.mode) ? p.mode : 'single';
  const show = useMemo(() => arr(p.show), [p.show]);
  const E = clamp(num(p.E, 6), 0.1, 1e4), r = clamp(num(p.r, 0), 0, 1000);
  const R10 = clamp(num(p.R1, 10), 0.1, 1e5), R20 = clamp(num(p.R2, 20), 0.1, 1e5);
  const slide = mode === 'single' || mode === 'divider';
  const [R1, setR1] = useState(R10);
  const [R2, setR2] = useState(R20);
  const [x, setX] = useState(0.5); // 滑片位置 0（左）～1（右）
  const [on, setOn] = useState(true);
  const [tab, setTab] = useState(show.includes('ui') ? 'ui' : 'power');
  const svgRef = useRef(null);
  const [a0, a1] = mode === 'divider' ? [114, 226] : [190, 258];
  const onMove = useCallback((id, s) => setX(clamp(Math.round(((s.x - a0) / (a1 - a0)) * 50) / 50, 0, 1)), [a0, a1]);
  const drag = useDrag(svgRef, onMove);

  const S = on ? solve(mode, E, r, R1, R2, x) : { I: 0, I1: 0, I2: 0, U1: 0, U2: 0, U: E, Rx: mode === 'series' || mode === 'parallel' ? R2 : x * R2 };
  const { I, I1, I2, U1, U2, U, Rx } = S;
  const px = a0 + x * (a1 - a0), go = on && I > 0;
  const P1 = I1 * I1 * R1, P2 = mode === 'divider' ? 0 : I2 * I2 * Rx;
  const H = mode === 'divider' ? 242 : mode === 'parallel' ? 214 : 220;

  let pic;
  if (mode === 'single' || mode === 'series') {
    const s = mode === 'single', cx = s ? 224 : 243, b = s ? 172 : 199, c = s ? 314 : 287;
    pic = (
      <g>
        <path d={s ? `M 106 40 H 26 V 140 H 186 M 115 40 H 314 V 104 H ${px} V 120` : 'M 106 40 H 26 V 140 H 314 V 40 H 115'} {...wire} />
        <path d={`M 48 140 V 186 H 136 V 140`} {...wire} stroke={K.blue} strokeWidth={1.3} />
        <path d={s ? 'M 172 140 V 186 H 314 V 104' : `M ${b} 140 V 186 H ${c} V 140`} {...wire} stroke={K.blue} strokeWidth={1.3} />
        <Res x={92} y={140} fill={K.soft} />
        <Res x={cx} y={140} w={s ? 76 : 60} fill={s ? '#fff' : K.warmSoft} />
        {s && <rect x={187} y={132} width={Math.max(0, px - 187)} height={16} fill={K.warmSoft} />}
        {s && <g><polygon points={`${px},131 ${px - 5},120 ${px + 5},120`} fill={K.ink} /><T x={px - 18} y={97}>P</T></g>}
        <T x={92} y={124}>R₁ {sg(R1)} Ω</T>
        <T x={s ? 236 : cx} y={s ? 166 : 124} s={14}>{s ? `R₂ 接入 ${sg(Rx)} Ω` : `R₂ ${sg(R2)} Ω`}</T>
        <Meter x={26} y={88} t="A" /><T x={46} y={93} a="start" c={K.acc} s={16} b={700}>{amp(I)}</T>
        <Meter x={92} y={186} t="V" c={K.blue} /><T x={92} y={216} c={K.blue} s={16} b={700}>{sg(U1)} V</T>
        <Meter x={243} y={186} t="V" c={K.blue} /><T x={243} y={216} c={K.blue} s={16} b={700}>{sg(U2)} V</T>
        <Dir x={62} y={40} dx={-1} dy={0} on={go} /><Dir x={155} y={140} dx={1} dy={0} on={go} /><Dir x={314} y={70} dx={0} dy={-1} on={go} />
      </g>
    );
  } else if (mode === 'parallel') {
    pic = (
      <g>
        <path d="M 106 40 H 26 V 124 H 70 M 70 100 V 148 M 70 100 H 270 V 148 H 70 M 270 124 H 314 V 40 H 115" {...wire} />
        <path d="M 70 148 V 192 H 270 V 148" {...wire} stroke={K.blue} strokeWidth={1.3} />
        {[[70, 124], [270, 124]].map(([a, b]) => <circle key={a} cx={a} cy={b} r={3} fill={K.ink} />)}
        <Res x={215} y={100} fill={K.soft} /><Res x={215} y={148} fill={K.warmSoft} />
        <T x={215} y={86}>R₁ {sg(R1)} Ω</T><T x={215} y={134}>R₂ {sg(R2)} Ω</T>
        <Meter x={26} y={82} t="A" /><T x={45} y={82} a="start" c={K.acc} s={16} b={700}>{amp(I)}</T>
        <Meter x={104} y={100} t="A" /><T x={121} y={94} a="start" c={K.acc} s={15} b={700}>{amp(I1)}</T>
        <Meter x={104} y={148} t="A" /><T x={121} y={142} a="start" c={K.acc} s={15} b={700}>{amp(I2)}</T>
        <Meter x={150} y={192} t="V" c={K.blue} /><T x={171} y={186} a="start" c={K.blue} s={16} b={700}>{sg(U1)} V</T>
        <Dir x={62} y={40} dx={-1} dy={0} on={go} /><Dir x={48} y={124} dx={1} dy={0} on={go} /><Dir x={256} y={100} dx={1} dy={0} on={go} /><Dir x={256} y={148} dx={1} dy={0} on={go} /><Dir x={314} y={82} dx={0} dy={-1} on={go} />
      </g>
    );
  } else {
    pic = (
      <g>
        <path d={`M 106 40 H 26 V 100 H 110 M 230 100 H 314 V 40 H 115 M 60 100 V 186 H 290 V 160 H ${px} V 120`} {...wire} />
        <path d="M 138 186 V 222 H 222 V 186" {...wire} stroke={K.blue} strokeWidth={1.3} />
        <circle cx={60} cy={100} r={3} fill={K.ink} />
        <Res x={170} y={100} w={120} /><rect x={111} y={92} width={Math.max(0, px - 111)} height={16} fill={K.warmSoft} />
        <polygon points={`${px},109 ${px - 5},120 ${px + 5},120`} fill={K.ink} /><T x={px + 20} y={129}>P</T>
        <T x={170} y={82}>滑动变阻器 {sg(R2)} Ω</T>
        <Res x={180} y={186} fill={K.soft} /><T x={250} y={180}>R₁ {sg(R1)} Ω</T>
        <Meter x={95} y={186} t="A" /><T x={95} y={216} c={K.acc} s={16} b={700}>{amp(I1)}</T>
        <Meter x={180} y={222} t="V" c={K.blue} /><T x={232} y={228} a="start" c={K.blue} s={16} b={700}>{sg(U1)} V</T>
        <Dir x={62} y={40} dx={-1} dy={0} on={go} /><Dir x={88} y={100} dx={1} dy={0} on={go} /><Dir x={60} y={145} dx={0} dy={1} on={go && I1 > 0} /><Dir x={270} y={100} dx={1} dy={0} on={go} />
      </g>
    );
  }

  // —— 下面的图 ——
  const tabs = ['ui', 'power'].filter(k => show.includes(k)), cur = tabs.includes(tab) ? tab : tabs[0];
  let plot = null;
  if (cur === 'ui') {
    if (mode === 'single') {
      const Im = E / (R1 + r), full = r > 0 && E / r <= 6 * Im, xm = full ? (E / r) * 1.12 : Im * 1.3, ym = E * 1.25;
      plot = (
        <Plot xm={xm} ym={ym} xl="I/A" yl="U/V">{(X, Y) => {
          const ie = full ? E / r : xm, i1 = Math.min(xm, ym / R1);
          return (
            <g>
              <line x1={X(0)} y1={Y(E)} x2={X(ie)} y2={Y(Math.max(0, E - ie * r))} stroke={K.warm} strokeWidth={2.4} />
              <line x1={X(0)} y1={Y(0)} x2={X(i1)} y2={Y(i1 * R1)} stroke={K.acc} strokeWidth={2.4} />
              <line x1={X(I)} x2={X(I)} y1={Y(0)} y2={Y(U)} stroke={K.mute} strokeDasharray="4 3" />
              <Dot x={X(I)} y={Y(U)} c={K.warm} /><Dot x={X(I)} y={Y(U1)} c={K.acc} />
              <T x={X(0) + 8} y={Y(E) - 6} a="start" s={13} c={K.warm}>{r > 0 ? '路端电压 U = E − Ir' : '电源电压'}</T>
              <T x={W - 14} y={106} a="end" s={13} c={K.acc}>U₁ = IR₁</T>
            </g>
          );
        }}</Plot>
      );
    } else {
      const two = mode !== 'divider', iA = mode === 'divider' ? E / R1 : Math.max(I1, I2, E / (R1 + R2 + r)), xm = (iA || 1) * 1.3, ym = E * 1.2;
      const ln = (R, X, Y) => { const i = Math.min(xm, ym / R); return { x1: X(0), y1: Y(0), x2: X(i), y2: Y(i * R) }; };
      plot = (
        <Plot xm={xm} ym={ym} xl="I/A" yl="U/V">{(X, Y) => (
          <g>
            <line {...ln(R1, X, Y)} stroke={K.acc} strokeWidth={2.4} />
            {two && <line {...ln(R2, X, Y)} stroke={K.warm} strokeWidth={2.4} />}
            {mode === 'series' && <line x1={X(I)} x2={X(I)} y1={Y(0)} y2={Y(Math.max(U1, U2))} stroke={K.mute} strokeDasharray="4 3" />}
            {mode === 'parallel' && <line x1={X(0)} x2={X(Math.max(I1, I2))} y1={Y(U)} y2={Y(U)} stroke={K.mute} strokeDasharray="4 3" />}
            {on && <Dot x={X(I1)} y={Y(U1)} c={K.acc} />}{on && two && <Dot x={X(I2)} y={Y(U2)} c={K.warm} />}
          </g>
        )}</Plot>
      );
    }
  } else if (cur === 'power' && mode === 'single') {
    const f = R => { const i = E / (R1 + R + r); return i * i * R; };
    const Rm = R1 + r, pk = Rm <= R2 ? f(Rm) : f(R2);
    const pts = []; for (let i = 0; i <= 100; i++) pts.push((R2 * i) / 100);
    plot = (
      <Plot xm={R2 * 1.1} ym={pk * 1.25} xl="R₂/Ω" yl="P₂/W">{(X, Y) => (
        <g>
          <polyline points={pts.map(v => `${X(v).toFixed(1)},${Y(f(v)).toFixed(1)}`).join(' ')} fill="none" stroke={K.warm} strokeWidth={2.4} />
          {Rm <= R2 && <line x1={X(Rm)} x2={X(Rm)} y1={Y(0)} y2={Y(pk)} stroke={K.mute} strokeDasharray="4 3" />}
          {on && <Dot x={X(Rx)} y={Y(P2)} c={K.warm} />}
        </g>
      )}</Plot>
    );
  } else if (cur === 'power' && mode !== 'divider') {
    const PT = P1 + P2 || 1, w = 200;
    plot = (
      <Svg w={W} h={70}>
        {[['P₁', P1, K.acc], ['P₂', P2, K.warm]].map(([n, v, c], i) => (
          <g key={n}><T x={30} y={24 + i * 32} s={15} c={c}>{n}</T><rect x={46} y={10 + i * 32} width={w} height={18} rx={4} fill={K.grid} /><rect x={46} y={10 + i * 32} width={Math.max(0, (v / PT) * w)} height={18} rx={4} fill={c} /><T x={254} y={24 + i * 32} a="start" s={14}>{sg(v)} W</T></g>
        ))}
      </Svg>
    );
  }

  // —— 结论 ——
  let head, notes = [];
  const Un = r > 0 ? 'E' : 'U', rp = r > 0 ? ' + r' : '', rv = r > 0 ? ` + ${sg(r)}` : '';
  if (!on) { head = r > 0 ? `断开：I = 0，路端电压 = E = ${sg(E)} V` : '开关断开，电路中没有电流'; notes = [mode === 'parallel' ? '开关在干路上，两条支路都断电' : '电流为 0，电阻两端也没有电压']; }
  else if (mode === 'single' || mode === 'series') {
    head = `I = ${amp(I)}，U₁ = ${sg(U1)} V`;
    notes.push(`I = ${Un}/(R₁ + R₂${rp}) = ${sg(E)}/(${sg(R1)} + ${sg(Rx)}${rv})`);
    if (r > 0) notes.push(`路端电压 U = E − Ir = ${sg(U, 4)} V，电流越大，U 越小`);
    else notes.push(mode === 'single' ? '滑片右移：R₂ 变大，电流变小，U₁ 变小，U₂ 变大' : '电流处处相等，电压按电阻分配：U₁ : U₂ = R₁ : R₂');
  } else if (mode === 'parallel') {
    const ex = Math.abs(Number(I1.toPrecision(3)) + Number(I2.toPrecision(3)) - Number(I.toPrecision(3))) < 1e-9 * I;
    head = `干路 ${amp(I)} ${ex ? '=' : '≈'} ${amp(I1)} + ${amp(I2)}`;
    notes.push('两支路电压相等，电阻小的支路电流大：I₁ : I₂ = R₂ : R₁');
    if (r > 0) notes.push(`路端电压 U = E − Ir = ${sg(U, 4)} V`);
  } else {
    head = `R₁ 上：U = ${sg(U1)} V，I = ${amp(I1)}`;
    notes.push(`滑片从最左端向右移，R₁ 的电压从 0 增大到 ${sg((E * ((R1 * R2) / (R1 + R2))) / ((R1 * R2) / (R1 + R2) + r))} V`);
  }
  if (on && show.includes('power')) {
    notes.push(mode === 'divider' ? `R₁ 的功率 P = UI = ${sg(P1)} W` : `P₁ = ${sg(P1)} W，P₂ = ${sg(P2)} W${r > 0 ? `，电源总功率 EI = ${sg(E * I)} W` : ''}`);
    if (mode === 'single' && cur === 'power') notes.push(R1 + r <= R2 ? `R₂ = R₁${rp} = ${sg(R1 + r)} Ω 时，P₂ 最大` : `R₂ 的最大值小于 R₁${rp}，P₂ 随 R₂ 一直增大`);
  }
  const hi = v => Math.max(1, Number((v * 3).toPrecision(1)));
  return (
    <Frame>
      <Svg w={W} h={H} svgRef={svgRef}>
        {pic}
        <Top E={E} r={r} on={on} />
        {slide && <Handle x={px} y={mode === 'divider' ? 134 : 104} onPointerDown={drag('p')} color={K.warm} r={6} />}
      </Svg>
      {plot}
      <Readout>{head}</Readout>
      {notes.map((t, i) => <Note key={i}>{t}</Note>)}
      {slide ? <Slider label="滑片" value={x} min={0} max={1} step={0.02} onChange={setX} show={() => `${sg(Rx)} Ω`} /> : (
        <>
          <Slider label="R₁" value={R1} min={hi(R10) / 50} max={hi(R10)} step={hi(R10) / 50} onChange={setR1} show={v => `${sg(v)} Ω`} />
          <Slider label="R₂" value={R2} min={hi(R20) / 50} max={hi(R20)} step={hi(R20) / 50} onChange={setR2} show={v => `${sg(v)} Ω`} />
        </>
      )}
      <Row>
        <Btn on={!on} onClick={() => setOn(v => !v)}>{on ? '断开开关' : '闭合开关'}</Btn>
        {tabs.length > 1 && <Btn on={cur === 'ui'} onClick={() => setTab('ui')}>U-I 图</Btn>}
        {tabs.length > 1 && <Btn on={cur === 'power'} onClick={() => setTab('power')}>功率</Btn>}
      </Row>
    </Frame>
  );
}
