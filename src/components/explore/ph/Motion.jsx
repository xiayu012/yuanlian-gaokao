'use client';
// motion：直线运动。拖时间看小车位置，下面同步画 v-t 图（阴影面积 = 位移），可加 x-t 图、频闪点、第二辆车（追及）。
// 参数：x0(0) v0(2) a(1) T(6) show(["v"]，可加 "x" "strobe") b({x0,v0,a})
import { useCallback, useEffect, useRef, useState } from 'react';
import { K, num, clamp, fmt, Frame, Svg, Readout, Note, Slider, Btn, useDrag } from '../common';

const W = 340;
const list = v => (Array.isArray(v) ? v : typeof v === 'string' ? [v] : []);
// 固定小数位（动画时数字不跳宽），负号用 −
const fx = (v, k = 1) => { const r = Math.abs(v) < 0.5 / 10 ** k ? 0 : v; return (r < 0 ? '−' : '') + Math.abs(r).toFixed(k); };
function Arrow({ x1, y1, x2, y2, color = K.ink, w = 2.6, dash }) {
  const dx = x2 - x1, dy = y2 - y1; let L = Math.hypot(dx, dy);
  if (L < 2) return null;
  if (L < 9) { x2 = x1 + (dx / L) * 9; y2 = y1 + (dy / L) * 9; L = 9; } // 太短看不出方向：至少画一个箭头
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L, hb = Math.min(10, L * 0.55), hw = hb * 0.45, bx = x2 - ux * hb, by = y2 - uy * hb;
  return (
    <g>
      <line x1={x1} y1={y1} x2={bx} y2={by} stroke={color} strokeWidth={w} strokeDasharray={dash} />
      <polygon points={`${x2},${y2} ${bx - uy * hw},${by + ux * hw} ${bx + uy * hw},${by - ux * hw}`} fill={color} />
    </g>
  );
}
function Tx({ x, y, c = K.ink, a = 'middle', b, s = 14, children }) {
  return <text x={x} y={y} fontSize={s} fill={c} textAnchor={a} fontWeight={b ? 600 : 400} stroke="#fff" strokeWidth={3} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>{children}</text>;
}
// 播放钟：0→T，rate = 每秒真实时间走多少；停在起点，卸载时取消
function useClock(T, rate = 1) {
  const [t, setT] = useState(0);
  const [on, setOn] = useState(false);
  const cur = useRef(0);
  useEffect(() => {
    if (!on) return undefined;
    let id, last = null;
    const f = now => {
      if (last != null) {
        cur.current = Math.min(T, cur.current + Math.min(0.05, (now - last) / 1000) * rate);
        setT(cur.current);
        if (cur.current >= T) { setOn(false); return; }
      }
      last = now; id = requestAnimationFrame(f);
    };
    id = requestAnimationFrame(f);
    return () => cancelAnimationFrame(id);
  }, [on, T, rate]);
  const seek = v => { setOn(false); cur.current = clamp(v, 0, T); setT(cur.current); };
  const toggle = () => {
    if (on) { setOn(false); return; }
    if (cur.current >= T * 0.9999) { cur.current = 0; setT(0); }
    setOn(true);
  };
  return { t: Math.min(t, T), T, on, seek, toggle };
}
function Play({ c, unit = 's', k = 1 }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
      <Btn on={c.on} onClick={c.toggle}>{c.on ? '暂停' : c.t >= c.T * 0.9999 ? '重来' : '播放'}</Btn>
      <div style={{ flex: 1, minWidth: 0 }}><Slider label="时间" value={c.t} min={0} max={c.T} step={c.T / 200} onChange={c.seek} show={v => `${fx(v, k)} ${unit}`} /></div>
    </div>
  );
}
const nice = (span, n) => { const r = span / n, e = 10 ** Math.floor(Math.log10(r)), m = r / e; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * e; };
// 坐标图：l r t b 是像素边界，横轴 [0, x1]，纵轴取整到刻度
function mkPlot(l, r, t, b, x1, lo, hi, n = 4) {
  if (hi - lo < 1e-6) hi = lo + 1;
  const st = nice(hi - lo, n);
  lo = Math.floor(lo / st + 1e-9) * st; hi = Math.ceil(hi / st - 1e-9) * st;
  return { l, r, t, b, x1, lo, hi, st, X: v => l + (v / x1) * (r - l), Y: v => b - ((v - lo) / (hi - lo)) * (b - t) };
}
function Grid({ P, xl, yl, n = 6 }) {
  const sx = nice(P.x1, n), xs = [], ys = [];
  for (let i = 1; i * sx <= P.x1 * 1.0001; i++) xs.push(i * sx);
  for (let i = Math.round(P.lo / P.st); i * P.st <= P.hi + P.st * 0.01; i++) ys.push(i * P.st);
  const zero = P.Y(clamp(0, P.lo, P.hi));
  return (
    <g>
      {xs.map(v => <line key={'x' + v} x1={P.X(v)} x2={P.X(v)} y1={P.t} y2={P.b} stroke={K.grid} />)}
      {ys.map(v => <line key={'y' + v} x1={P.l} x2={P.r} y1={P.Y(v)} y2={P.Y(v)} stroke={K.grid} />)}
      <line x1={P.l} x2={P.r + 6} y1={zero} y2={zero} stroke={K.mute} strokeWidth="1.5" />
      <line x1={P.l} x2={P.l} y1={P.t - 5} y2={P.b} stroke={K.mute} strokeWidth="1.5" />
      {xs.map(v => <text key={'tx' + v} x={P.X(v)} y={P.b + 15} fontSize="13" fill={K.mute} textAnchor="middle">{fmt(v, 3)}</text>)}
      {ys.map(v => <text key={'ty' + v} x={P.l - 6} y={P.Y(v) + 4.5} fontSize="13" fill={K.mute} textAnchor="end">{fmt(v, 3)}</text>)}
      <text x={P.r + 10} y={P.b + 15} fontSize="13" fill={K.ink}>{xl}</text>
      <text x={P.l + 6} y={P.t - 6} fontSize="13" fill={K.ink}>{yl}</text>
    </g>
  );
}
const at = (c, t) => ({ x: c.x0 + c.v0 * t + (c.a * t * t) / 2, v: c.v0 + c.a * t });
function span(c, T) { // 0～T 内位置、速度的范围
  const tz = c.a !== 0 ? -c.v0 / c.a : -1, xs = [c.x0, at(c, T).x];
  if (tz > 0 && tz < T) xs.push(at(c, tz).x);
  return { x: xs, v: [c.v0, c.v0 + c.a * T] };
}
function Car({ x, y, color }) {
  return (
    <g>
      <path d={`M${x - 14} ${y - 4}v-7h5l4 -6h9l5 6h5v7z`} fill={color} />
      <circle cx={x - 7} cy={y - 3.5} r={3.5} fill={K.ink} /><circle cx={x + 7} cy={y - 3.5} r={3.5} fill={K.ink} />
    </g>
  );
}

export default function Motion({ p }) {
  const q = p || {};
  const show = q.show === undefined ? ['v'] : list(q.show);
  const T = clamp(num(q.T, 6), 0.5, 200);
  const car = (o, d) => ({ x0: clamp(num(o.x0, 0), -1e4, 1e4), v0: clamp(num(o.v0, d.v0), -200, 200), a: clamp(num(o.a, d.a), -50, 50) });
  const A0 = car(q, { v0: 2, a: 1 });
  const B = q.b && typeof q.b === 'object' ? car(q.b, { v0: 0, a: 0 }) : null;
  const [v0, setV0] = useState(A0.v0);
  const [a, setA] = useState(A0.a);
  const A = { x0: A0.x0, v0, a };
  const c = useClock(T, T / clamp(T, 3, 9));
  const t = c.t;

  // 坐标范围：初始参数和当前参数的并集，调参数时图像的陡缓变化看得出来
  const sp = [span(A0, T), span(A, T), ...(B ? [span(B, T)] : [])];
  const xsAll = sp.flatMap(o => o.x), vsAll = sp.flatMap(o => o.v);
  let xLo = Math.min(...xsAll), xHi = Math.max(...xsAll);
  if (xHi - xLo < 1) { xLo -= 1; xHi += 1; }
  const vLo = Math.min(0, ...vsAll), vHi = Math.max(0, ...vsAll);
  const vAbs = Math.max(-vLo, vHi, 1e-6);

  const road = B ? 88 : 56; // 路面的 y
  const sX = x => 46 + ((x - xLo) / (xHi - xLo)) * 248;
  const PV = mkPlot(44, 302, road + 44, road + 148, T, vLo, vHi === vLo ? vLo + 1 : vHi);
  const withX = show.includes('x');
  const PX = withX ? mkPlot(44, 302, PV.b + 38, PV.b + 128, T, xLo, xHi, 3) : null;
  const H = (PX || PV).b + 22;

  const svgRef = useRef(null);
  const { seek } = c;
  const drag = useDrag(svgRef, useCallback((id, s) => seek(((s.x - 44) / 258) * T), [seek, T]));

  const na = at(A, t), nb = B ? at(B, t) : null;
  const tz = a !== 0 ? -v0 / a : -1, cross = tz > 1e-9 && tz < t - 1e-9;
  const dx = na.x - A.x0;
  const st = nice(xHi - xLo, 6), ticks = [];
  for (let i = Math.ceil(xLo / st - 1e-9); i * st <= xHi + st * 1e-6; i++) ticks.push(i * st);
  const dt = nice(T, 8), dots = [];
  if (show.includes('strobe')) for (let i = 0; i * dt <= T + 1e-9; i++) dots.push(i * dt);

  const { X, Y } = PV;
  const poly = pts => pts.map(z => `${z[0]},${z[1]}`).join(' ');
  const curve = k => { let d = ''; for (let i = 0; i <= 60; i++) { const s = (T * i) / 60; d += `${i ? 'L' : 'M'}${PX.X(s).toFixed(1)} ${PX.Y(at(k, s).x).toFixed(1)}`; } return d; };

  // 追及：相对位置 D = x乙 − x甲
  let gapText = '', events = [];
  if (B) {
    const D0 = B.x0 - A.x0, dv = B.v0 - A.v0, da = B.a - A.a, D = nb.x - na.x;
    gapText = Math.abs(D) < 0.02 * Math.max(1, st / 10) ? '甲、乙在同一位置' : `${D > 0 ? '乙' : '甲'}在前，相距 ${fx(Math.abs(D), 1)} m`;
    const te = da !== 0 ? -dv / da : -1;
    if (te > 1e-6 && te <= T) {
      const De = D0 + dv * te + (da * te * te) / 2;
      events.push(`t = ${fmt(te)} s 速度相等${Math.abs(De) < 1e-6 ? '，恰好相遇' : De * da < 0 ? `，相距最远 ${fmt(Math.abs(De))} m` : `，相距最近 ${fmt(Math.abs(De))} m`}`);
    }
    let r = [];
    if (Math.abs(da) < 1e-12) { if (dv !== 0) r = [-D0 / dv]; }
    else { const q2 = dv * dv - 2 * da * D0; if (q2 > 1e-9) r = [(-dv - Math.sqrt(q2)) / da, (-dv + Math.sqrt(q2)) / da]; }
    r = r.filter(z => z > 1e-6 && z <= T + 1e-9).sort((m, n) => m - n);
    if (r.length) events.push(`t = ${r.map(z => fmt(z)).join(' s、')} s 相遇`);
    else if (!events.some(e => e.includes('相遇'))) events.push(`${fmt(T)} s 内没有相遇`);
  }
  const vm = Math.max(5, Math.ceil(Math.abs(A0.v0) * 1.5)), am = Math.max(2, Math.ceil(Math.abs(A0.a) * 1.5));
  const up = cross ? (v0 * tz) / 2 : dx, dn = cross ? (na.v * (t - tz)) / 2 : 0;

  return (
    <Frame>
      <Svg w={W} h={H} svgRef={svgRef}>
        {/* 路面 */}
        <line x1={8} x2={332} y1={road} y2={road} stroke={K.ink} strokeWidth="1.6" />
        {ticks.map(v => <g key={v}><line x1={sX(v)} x2={sX(v)} y1={road} y2={road + 4} stroke={K.ink} /><text x={sX(v)} y={road + 18} fontSize="13" fill={K.mute} textAnchor="middle">{fmt(v, 3)}</text></g>)}
        <text x={334} y={road + 18} fontSize="13" fill={K.ink} textAnchor="end">x/m</text>
        {B && <line x1={8} x2={332} y1={44} y2={44} stroke={K.line} strokeWidth="1.6" />}
        {dots.map(s => <circle key={'d' + s} cx={sX(at(A, s).x)} cy={road} r={3.6} fill={K.warm} opacity={s <= t + 1e-9 ? 1 : 0.4} />)}
        {B && dots.map(s => <circle key={'e' + s} cx={sX(at(B, s).x)} cy={44} r={3.6} fill={K.warm} opacity={s <= t + 1e-9 ? 1 : 0.4} />)}
        {[[A, na, road, K.acc, '甲'], ...(B ? [[B, nb, 44, K.blue, '乙']] : [])].map(([, n, y, col, nm]) => (
          <g key={nm}>
            <Car x={sX(n.x)} y={y} color={col} />
            <Arrow x1={sX(n.x)} y1={y - 24} x2={sX(n.x) + (n.v / vAbs) * 40} y2={y - 24} color={col} />
            <Tx x={sX(n.x) - (n.v < 0 ? -9 : 9)} y={y - 20} c={col} b s={13}>{B ? nm : 'v'}</Tx>
          </g>
        ))}
        {/* v-t 图 */}
        {B ? (
          (() => { const da = B.a - A.a, te = da !== 0 ? -(B.v0 - A.v0) / da : -1, c1 = te > 0 && te < t ? te : t;
            return (<g>
              <polygon points={poly([[X(0), Y(A.v0)], [X(c1), Y(at(A, c1).v)], [X(c1), Y(at(B, c1).v)], [X(0), Y(B.v0)]])} fill={K.soft} />
              {c1 < t && <polygon points={poly([[X(c1), Y(at(A, c1).v)], [X(t), Y(na.v)], [X(t), Y(nb.v)]])} fill={K.warmSoft} />}
            </g>); })()
        ) : cross ? (
          <g>
            <polygon points={poly([[X(0), Y(0)], [X(0), Y(v0)], [X(tz), Y(0)]])} fill={v0 > 0 ? K.soft : K.warmSoft} />
            <polygon points={poly([[X(tz), Y(0)], [X(t), Y(na.v)], [X(t), Y(0)]])} fill={na.v > 0 ? K.soft : K.warmSoft} />
          </g>
        ) : <polygon points={poly([[X(0), Y(0)], [X(0), Y(v0)], [X(t), Y(na.v)], [X(t), Y(0)]])} fill={v0 + na.v >= 0 ? K.soft : K.warmSoft} />}
        <Grid P={PV} xl="t/s" yl="v/(m/s)" />
        <line x1={X(0)} y1={Y(v0)} x2={X(T)} y2={Y(v0 + a * T)} stroke={K.acc} strokeWidth="2.4" />
        {B && <line x1={X(0)} y1={Y(B.v0)} x2={X(T)} y2={Y(B.v0 + B.a * T)} stroke={K.blue} strokeWidth="2.4" />}
        <line x1={X(t)} x2={X(t)} y1={PV.t} y2={PV.b} stroke={K.mute} strokeDasharray="4 4" />
        <circle cx={X(t)} cy={Y(na.v)} r={4.5} fill={K.acc} />
        {B && <circle cx={X(t)} cy={Y(nb.v)} r={4.5} fill={K.blue} />}
        {PX && (
          <g>
            <Grid P={PX} xl="t/s" yl="x/m" />
            <path d={curve(A)} fill="none" stroke={K.acc} strokeWidth="2.4" />
            {B && <path d={curve(B)} fill="none" stroke={K.blue} strokeWidth="2.4" />}
            <line x1={PX.X(t)} x2={PX.X(t)} y1={PX.t} y2={PX.b} stroke={K.mute} strokeDasharray="4 4" />
            <circle cx={PX.X(t)} cy={PX.Y(na.x)} r={4.5} fill={K.acc} />
            {B && <circle cx={PX.X(t)} cy={PX.Y(nb.x)} r={4.5} fill={K.blue} />}
          </g>
        )}
        <rect x={44} y={PV.t} width={258} height={(PX || PV).b - PV.t} fill="transparent" style={{ cursor: 'ew-resize', touchAction: 'none' }} onPointerDown={drag('t')} />
      </Svg>
      {B ? (
        <>
          <Readout>{gapText}</Readout>
          <Note>甲 {fx(na.v)} m/s，乙 {fx(nb.v)} m/s{PV && !p?.basic ? '；两线之间的面积 = 位移之差' : ''}</Note>
          {!p?.basic && <Note>{events.join('；')}</Note>}
        </>
      ) : (
        <>
          <Readout>v = {fx(na.v)} m/s，{p?.basic ? '路程' : '位移'} {fx(dx)} m</Readout>
          <Note>{p?.basic ? (t > 0.01 ? `从开始到现在的平均速度 ${fx(dx / t)} m/s` : '点播放，或拖动时间') : !PV ? '' : cross ? `两块面积 ${fx(Math.abs(up))}、${fx(Math.abs(dn))} m：相减得位移，相加得路程` : '阴影面积 = 位移'}{dots.length && !cross ? `；每隔 ${fmt(dt, 3)} s 一个点` : ''}</Note>
        </>
      )}
      <Play c={c} />
      {!B && <Slider label="v₀" value={v0} min={A0.v0 < 0 ? -vm : 0} max={vm} step={vm > 10 ? 1 : 0.5} onChange={setV0} show={v => `${fmt(v)} m/s`} />}
      {!B && <Slider label="a" value={a} min={-am} max={am} step={am > 5 ? 0.5 : 0.1} onChange={setA} show={v => `${fmt(v)} m/s²`} />}
    </Frame>
  );
}
