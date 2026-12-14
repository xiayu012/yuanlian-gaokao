'use client';
// 统计图读图：同一组数据可以切换成条形图、折线图、扇形图。点一项看数值；条形图和折线图可以拖动改数据。
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Frame, Svg, Readout, Note, Row, Btn, Handle, useDrag, K, SERIES, num, clamp, round, fmt } from './common';

const W = 340;
const PAL = [K.acc, K.warm, K.blue, SERIES[3], K.acc2, K.bad, K.mute, K.ink];
const CHARTS = ['bar', 'line', 'pie'];
const DEF_C = ['故事书', '科普书', '漫画书', '诗歌'];
const DEF_V = [14, 9, 11, 4];

const fv = v => fmt(v, 4);
function niceStep(x) {
  if (!(x > 0)) return 1;
  const e = Math.floor(Math.log10(x)), f = x / 10 ** e;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * 10 ** e;
}
// 估计文字宽度（汉字 1 个字宽，英文数字约半个）
const tw = (s, fs) => [...String(s)].reduce((w, c) => w + (c.charCodeAt(0) > 255 ? 1 : 0.58), 0) * fs;

function parse(p) {
  let vs = Array.isArray(p.values) ? p.values.map(v => num(v, 0)).map(v => (Number.isFinite(v) ? clamp(v, -1e9, 1e9) : 0)) : null;
  let cs = Array.isArray(p.categories) ? p.categories.map(c => (c == null ? '' : String(c))) : null;
  if (!vs || !vs.length) { vs = cs && cs.length ? cs.map((_, i) => DEF_V[i % DEF_V.length]) : DEF_V; if (!cs || !cs.length) cs = DEF_C; }
  if (!cs || !cs.length) cs = vs.map((_, i) => String(i + 1));
  const n = clamp(Math.max(vs.length, 1), 1, 12);
  const cats = Array.from({ length: n }, (_, i) => (cs[i] !== undefined && cs[i] !== '' ? cs[i] : String(i + 1)).slice(0, 10));
  const vals = Array.from({ length: n }, (_, i) => (vs[i] !== undefined ? vs[i] : 0));
  return { cats, vals };
}

export default function Bars({ p }) {
  const P = p && typeof p === 'object' ? p : {};
  const { cats, vals: init } = useMemo(() => parse(P), [JSON.stringify([P.categories, P.values])]); // eslint-disable-line react-hooks/exhaustive-deps
  const n = cats.length;
  const [chart, setChart] = useState(CHARTS.includes(P.chart) ? P.chart : 'bar');
  const [vals, setVals] = useState(init);
  const [sel, setSel] = useState(-1);
  useEffect(() => { setVals(init); setSel(-1); }, [init]);
  useEffect(() => { if (CHARTS.includes(P.chart)) setChart(P.chart); }, [P.chart]);

  // 纵轴：按初始数据定，留出往上拖的空间
  const ax = useMemo(() => {
    const mx = Math.max(0, ...init), mn = Math.min(0, ...init);
    const span = mx - mn || 1;
    const st = niceStep(span * 1.15 / 5);
    const hi = Math.max(st, Math.ceil((mx + span * 0.15) / st - 1e-9) * st);
    const lo = mn < 0 ? Math.floor((mn - span * 0.15) / st + 1e-9) * st : 0;
    const allInt = init.every(v => Number.isInteger(v));
    const unit = allInt ? Math.max(1, niceStep(st / 20)) : niceStep(st / 20);
    return { lo, hi, st, unit };
  }, [init]);

  // ---------- 条形图 / 折线图的布局 ----------
  const fs = n > 8 ? 11 : 12;
  const x1 = W - 8;
  const maxW = Math.max(...cats.map(c => tw(c, fs)));
  let x0 = 10 + Math.max(...[ax.lo, ax.hi, ax.st].map(v => tw(fv(v), 11))) + 6;
  const rot = maxW > (x1 - x0) / n - 4;
  // 斜着写的类别名会往左伸，第一个不能伸出图外
  if (rot) x0 = Math.max(x0, 0.77 * maxW + 6 - (x1 - x0) / n / 2);
  const slot = (x1 - x0) / n;
  const bottom = rot ? Math.min(80, 16 + maxW * 0.7) : 24;
  const yT = 26, yB = 210;
  const Hxy = yB + bottom + 4;
  const Y = v => yB - (v - ax.lo) / (ax.hi - ax.lo) * (yB - yT);
  const Y0 = Y(clamp(0, ax.lo, ax.hi));
  const cxOf = i => x0 + slot * (i + 0.5);
  const snap = v => clamp(round(Math.round(v / ax.unit) * ax.unit, 8), ax.lo, ax.hi);

  const svgRef = useRef(null);
  const valsRef = useRef(vals); valsRef.current = vals;
  const start = useRef(null);
  const onMove = useCallback((id, pt) => {
    if (!start.current || start.current.id !== id) { start.current = { id, y: pt.y, v: valsRef.current[id] }; setSel(id); return; }
    const s = start.current;
    const nv = snap(s.v - (pt.y - s.y) / (yB - yT) * (ax.hi - ax.lo));
    setVals(a => (a[id] === nv ? a : a.map((v, i) => (i === id ? nv : v))));
  }, [ax]); // eslint-disable-line react-hooks/exhaustive-deps
  const drag = useDrag(svgRef, onMove);
  const down = i => e => { start.current = null; drag(i)(e); };
  const tap = i => () => setSel(s => (s === i ? -1 : i));

  const ticks = []; for (let t = ax.lo; t <= ax.hi + ax.st * 1e-6; t += ax.st) ticks.push(round(t, 8));

  const catLabel = (i, on) => {
    const x = cxOf(i), y = yB + 16;
    return rot
      ? <text key={'l' + i} x={x + 4} y={y - 4} fontSize={fs} textAnchor="end" transform={`rotate(-40 ${x + 4} ${y - 4})`} fill={on ? K.acc : K.ink} fontWeight={on ? 700 : 400}>{cats[i]}</text>
      : <text key={'l' + i} x={x} y={y} fontSize={fs} textAnchor="middle" fill={on ? K.acc : K.ink} fontWeight={on ? 700 : 400}>{cats[i]}</text>;
  };
  const axesXY = (
    <g>
      {ticks.map(t => (
        <g key={'t' + t}>
          <line x1={x0} x2={x1} y1={Y(t)} y2={Y(t)} stroke={t === 0 ? K.mute : K.grid} strokeWidth={t === 0 ? 1.5 : 1} />
          <text x={x0 - 5} y={Y(t) + 4} fontSize="11" textAnchor="end" fill={K.mute}>{fv(t)}</text>
        </g>
      ))}
      <line x1={x0} x2={x0} y1={yT - 6} y2={yB} stroke={K.mute} />
    </g>
  );
  const showVal = slot >= 20;

  let body = null, H = Hxy;
  if (chart === 'bar') {
    const bw = Math.min(44, slot * 0.62);
    body = (
      <g>
        {axesXY}
        {vals.map((v, i) => {
          const on = i === sel, x = cxOf(i), y = Y(v);
          return (
            <g key={i}>
              <rect x={x0 + slot * i} y={yT - 10} width={slot} height={yB - yT + 10 + bottom} fill={on ? K.soft : 'transparent'} rx="4" onClick={tap(i)} style={{ cursor: 'pointer' }} />
              <rect x={x - bw / 2} y={Math.min(y, Y0)} width={bw} height={Math.max(1, Math.abs(Y0 - y))} fill={on ? K.acc : K.acc2} fillOpacity={on ? 1 : 0.8} onClick={tap(i)} style={{ cursor: 'pointer' }} />
              {(showVal || on) && <text x={x} y={v >= 0 ? y - 13 : y + 22} fontSize={n > 8 ? 10 : 12} textAnchor="middle" fill={on ? K.acc : K.ink} fontWeight={on ? 700 : 400}>{fv(v)}</text>}
              {catLabel(i, on)}
            </g>
          );
        })}
        {vals.map((v, i) => <Handle key={'h' + i} x={cxOf(i)} y={Y(v)} r={4} color={i === sel ? K.acc : K.acc2} onPointerDown={down(i)} />)}
      </g>
    );
  } else if (chart === 'line') {
    const pts = vals.map((v, i) => `${cxOf(i)},${Y(v)}`).join(' ');
    body = (
      <g>
        {axesXY}
        {vals.map((_, i) => (
          <g key={'s' + i}>
            <rect x={x0 + slot * i} y={yT - 10} width={slot} height={yB - yT + 10 + bottom} fill={i === sel ? K.soft : 'transparent'} rx="4" onClick={tap(i)} style={{ cursor: 'pointer' }} />
            {catLabel(i, i === sel)}
          </g>
        ))}
        {sel > 0 && <line x1={cxOf(sel - 1)} x2={cxOf(sel)} y1={Y(vals[sel - 1])} y2={Y(vals[sel - 1])} stroke={K.warm} strokeDasharray="4 3" />}
        {sel > 0 && <line x1={cxOf(sel)} x2={cxOf(sel)} y1={Y(vals[sel - 1])} y2={Y(vals[sel])} stroke={K.warm} strokeWidth="2.5" />}
        <polyline points={pts} fill="none" stroke={K.acc} strokeWidth="2.5" strokeLinejoin="round" />
        {vals.map((v, i) => (showVal || i === sel) && <text key={'v' + i} x={cxOf(i)} y={Y(v) - 13} fontSize={n > 8 ? 10 : 12} textAnchor="middle" fill={i === sel ? K.acc : K.ink} fontWeight={i === sel ? 700 : 400}>{fv(v)}</text>)}
        {vals.map((v, i) => <Handle key={'h' + i} x={cxOf(i)} y={Y(v)} r={5} color={i === sel ? K.acc : K.acc2} onPointerDown={down(i)} />)}
      </g>
    );
  } else {
    // 扇形图：只用正数
    const pos = vals.map(v => Math.max(0, v));
    const tot = pos.reduce((s, v) => s + v, 0);
    const rowH = clamp(200 / n, 17, 26);
    H = Math.max(224, 16 + n * rowH);
    const pcx = 104, pcy = H / 2, r = 90;
    let a = 0;
    const secs = tot > 0 ? pos.map((v, i) => {
      const a0 = a; a += v / tot * 360; const a1 = a, am = (a0 + a1) / 2, rad = am * Math.PI / 180;
      const on = i === sel, off = on ? 8 : 0;
      const dx = off * Math.sin(rad), dy = -off * Math.cos(rad);
      const pt = t => [pcx + dx + r * Math.sin(t * Math.PI / 180), pcy + dy - r * Math.cos(t * Math.PI / 180)];
      const [sx, sy] = pt(a0), [ex, ey] = pt(a1);
      const d = a1 - a0 >= 359.99
        ? `M${pcx - r},${pcy} a${r},${r} 0 1,0 ${2 * r},0 a${r},${r} 0 1,0 ${-2 * r},0`
        : `M${pcx + dx},${pcy + dy} L${sx},${sy} A${r},${r} 0 ${a1 - a0 > 180 ? 1 : 0},1 ${ex},${ey} Z`;
      if (v <= 0) return null;
      return (
        <g key={i} onClick={tap(i)} style={{ cursor: 'pointer' }}>
          <path d={d} fill={PAL[i % PAL.length]} fillOpacity={i >= PAL.length ? 0.55 : on ? 1 : 0.85} stroke="#fff" strokeWidth="2" />
          {a1 - a0 >= 24 && <text x={pcx + dx + r * 0.62 * Math.sin(rad)} y={pcy + dy - r * 0.62 * Math.cos(rad) + 4} fontSize="12" fontWeight="700" textAnchor="middle" fill="#fff">{Math.round(v / tot * 100)}%</text>}
        </g>
      );
    }) : <circle cx={pcx} cy={pcy} r={r} fill="none" stroke={K.line} strokeWidth="2" />;
    const lx = 206, ly0 = H / 2 - n * rowH / 2 + rowH / 2;
    body = (
      <g>
        {secs}
        {cats.map((c, i) => {
          const on = i === sel, y = ly0 + i * rowH;
          return (
            <g key={'g' + i} onClick={tap(i)} style={{ cursor: 'pointer' }}>
              <rect x={lx - 4} y={y - rowH / 2 + 1} width={W - lx + 2} height={rowH - 2} rx="4" fill={on ? K.soft : 'transparent'} />
              <rect x={lx} y={y - 5} width={10} height={10} rx="2" fill={PAL[i % PAL.length]} fillOpacity={i >= PAL.length ? 0.55 : 1} />
              <text x={lx + 15} y={y + 4} fontSize={n > 8 ? 11 : 12} fill={on ? K.acc : K.ink} fontWeight={on ? 700 : 400}>{c.length > 6 ? c.slice(0, 6) : c}</text>
              <text x={W - 2} y={y + 4} fontSize={n > 8 ? 11 : 12} textAnchor="end" fill={K.mute}>{tot > 0 ? `${round(pos[i] / tot * 100, 1)}%` : ''}</text>
            </g>
          );
        })}
      </g>
    );
  }

  // ---------- 读数 ----------
  let read, note = null;
  const total = vals.reduce((s, v) => s + v, 0);
  const mxI = vals.indexOf(Math.max(...vals)), mnI = vals.indexOf(Math.min(...vals));
  if (chart === 'pie') {
    const pos = vals.map(v => Math.max(0, v)), tot = pos.reduce((s, v) => s + v, 0);
    if (tot <= 0) { read = '没有可画的数据'; note = '扇形图要用正数'; }
    else if (sel < 0) { read = `合计 ${fv(tot)}`; note = `${cats[mxI]} 占得最多：${round(pos[mxI] / tot * 100, 1)}%。点一块看它占多少`; }
    else {
      const q = pos[sel] / tot;
      read = `${cats[sel]}：${fv(pos[sel])} ÷ ${fv(tot)} ${Math.abs(round(q * 100, 1) - q * 100) < 1e-9 ? '=' : '≈'} ${round(q * 100, 1)}%`;
      note = `圆心角 = 360° × ${round(q * 100, 1)}% ${Math.abs(round(q * 360, 1) - q * 360) < 1e-9 ? '=' : '≈'} ${round(q * 360, 1)}°`;
    }
  } else if (chart === 'line') {
    if (sel < 0) {
      const d = vals[n - 1] - vals[0];
      read = `${cats[0]} → ${cats[n - 1]}：${fv(vals[0])} → ${fv(vals[n - 1])}`;
      let bi = -1, bd = 0;
      for (let i = 1; i < n; i++) { const dd = vals[i] - vals[i - 1]; if (Math.abs(dd) > Math.abs(bd)) { bd = dd; bi = i; } }
      note = n < 2 ? '点一个点看数值' : `${d === 0 ? '首尾一样' : `一共${d > 0 ? '增加' : '减少'} ${fv(Math.abs(d))}`}${bi > 0 ? `；变化最大：${cats[bi - 1]}→${cats[bi]}（${bd > 0 ? '+' : '−'}${fv(Math.abs(bd))}）` : ''}`;
    } else {
      read = `${cats[sel]}：${fv(vals[sel])}`;
      if (sel > 0) {
        const d = vals[sel] - vals[sel - 1];
        note = d === 0 ? `和 ${cats[sel - 1]} 一样，线是平的` : `比 ${cats[sel - 1]} ${d > 0 ? '增加' : '减少'} ${fv(Math.abs(d))}，线往${d > 0 ? '上' : '下'}走`;
      } else note = '这是第一个点';
    }
  } else {
    if (sel < 0) {
      read = `最多：${cats[mxI]} ${fv(vals[mxI])}`;
      note = n > 1 ? `最少：${cats[mnI]} ${fv(vals[mnI])}，相差 ${fv(vals[mxI] - vals[mnI])}；合计 ${fv(total)}` : '点一个条看数值';
    } else {
      read = `${cats[sel]}：${fv(vals[sel])}`;
      note = sel === mxI ? `最多，比最少的 ${cats[mnI]} 多 ${fv(vals[mxI] - vals[mnI])}` : `比最多的 ${cats[mxI]} 少 ${fv(vals[mxI] - vals[sel])}`;
    }
  }
  const changed = vals.some((v, i) => v !== init[i]);

  return (
    <Frame>
      <Svg w={W} h={H} svgRef={svgRef}>{body}</Svg>
      <Readout>{read}</Readout>
      {note && <Note>{note}</Note>}
      <Row>
        <Btn on={chart === 'bar'} onClick={() => setChart('bar')}>条形图</Btn>
        <Btn on={chart === 'line'} onClick={() => setChart('line')}>折线图</Btn>
        <Btn on={chart === 'pie'} onClick={() => setChart('pie')}>扇形图</Btn>
        {changed && <Btn onClick={() => { setVals(init); setSel(-1); }}>还原</Btn>}
      </Row>
    </Frame>
  );
}
