'use client';
import { useId, useMemo, useRef, useState } from 'react';
import s from './widgets.module.css';
import { keyed, Submit, UndoBtn, useMode, svgPoint, cx, COLORS as K } from './common';
import { gridConfig, fout, fnum, evalF } from '@/lib/widgets.mjs';

// 网格 / 坐标系作图：点一下吸附到格点（或题目给的特殊点），像 GeoGebra 一样用点来构造
const C = 40, PAD = 30;
const TOOL = {
  point: { label: '点', icon: <circle cx="12" cy="12" r="4.5" fill="currentColor" stroke="none" /> },
  segment: { label: '线段', icon: <><path d="M5 19 19 5" /><circle cx="5" cy="19" r="2.4" fill="currentColor" /><circle cx="19" cy="5" r="2.4" fill="currentColor" /></> },
  line: { label: '直线', icon: <><path d="M2 22 22 2" /><circle cx="9" cy="15" r="2.4" fill="currentColor" /><circle cx="15" cy="9" r="2.4" fill="currentColor" /></> },
  ray: { label: '射线', icon: <><path d="M5 19 22 2" /><circle cx="5" cy="19" r="2.4" fill="currentColor" /></> },
  polygon: { label: '多边形', icon: <path d="M12 4 20 19H4Z" strokeLinejoin="round" /> },
};
const keyOf = p => `${p[0]},${p[1]}`;
const canon = p => [fout(p[0]), fout(p[1])];

function fromValue(v) {
  if (!v) return [];
  const o = [];
  (v.points || []).forEach(p => o.push({ t: 'point', p: canon(p) }));
  (v.segments || []).forEach(p => o.push({ t: 'segment', p: p.map(canon) }));
  (v.lines || []).forEach(p => o.push({ t: 'line', p: p.map(canon) }));
  (v.rays || []).forEach(p => o.push({ t: 'ray', p: p.map(canon) }));
  (v.polygons || []).forEach(p => o.push({ t: 'polygon', p: p.map(canon) }));
  return o;
}
const toValue = objs => ({
  points: objs.filter(o => o.t === 'point').map(o => o.p),
  segments: objs.filter(o => o.t === 'segment').map(o => o.p),
  lines: objs.filter(o => o.t === 'line').map(o => o.p),
  rays: objs.filter(o => o.t === 'ray').map(o => o.p),
  polygons: objs.filter(o => o.t === 'polygon').map(o => o.p),
});

// 过一串点的平滑曲线（Catmull-Rom），只用于显示
function smooth(ps) {
  if (ps.length < 2) return '';
  let d = `M${ps[0].x},${ps[0].y}`;
  if (ps.length === 2) return `${d}L${ps[1].x},${ps[1].y}`;
  for (let i = 0; i < ps.length - 1; i++) {
    const p0 = ps[i - 1] || ps[i], p1 = ps[i], p2 = ps[i + 1], p3 = ps[i + 2] || p2;
    d += `C${p1.x + (p2.x - p0.x) / 6},${p1.y + (p2.y - p0.y) / 6} ${p2.x - (p3.x - p1.x) / 6},${p2.y - (p3.y - p1.y) / 6} ${p2.x},${p2.y}`;
  }
  return d;
}
const isInt = v => Math.abs(v - Math.round(v)) < 1e-9;

function GridInner({ q, disabled, onSubmit, value, solution }) {
  const cfg = useMemo(() => gridConfig(q), [q]);
  const [done, setDone] = useState(false);
  const { ro } = useMode({ disabled, solution, value }, done);
  const [st, setSt] = useState(() => ({ objs: fromValue(value), pend: [] }));
  const [hist, setHist] = useState([]);
  const [tool, setTool] = useState(cfg.tools[0]);
  const [hover, setHover] = useState(null);
  const svgRef = useRef(null);
  const clipId = 'gc' + useId().replace(/[^a-zA-Z0-9_-]/g, '');

  const stepN = fnum(cfg.step), xmin = fnum(cfg.xmin), xmax = fnum(cfg.xmax), ymin = fnum(cfg.ymin), ymax = fnum(cfg.ymax);
  const W = PAD * 2 + cfg.nx * C, H = PAD * 2 + cfg.ny * C;
  const X = x => PAD + (fnum(x) - xmin) / stepN * C;
  const Y = y => PAD + (ymax - fnum(y)) / stepN * C;
  const marks = cfg.snaps;

  function snapAt(px, py) {
    const i = Math.min(cfg.nx, Math.max(0, Math.round((px - PAD) / C)));
    const j = Math.min(cfg.ny, Math.max(0, Math.round((py - PAD) / C)));
    let best = [fout(cfg.xmin.add(cfg.step.mul(i))), fout(cfg.ymax.sub(cfg.step.mul(j)))];
    let bd = Math.hypot(px - (PAD + i * C), py - (PAD + j * C));
    for (const sp of cfg.snaps) {
      const d = Math.hypot(px - X(sp.at[0]), py - Y(sp.at[1]));
      if (d < bd) { bd = d; best = sp.at; }
    }
    return best;
  }
  const commit = next => { setHist(h => [...h, st]); setSt(next); };
  function act(p) {
    const k = keyOf(p), { objs, pend } = st;
    if (tool === 'point') {
      const i = objs.findIndex(o => o.t === 'point' && keyOf(o.p) === k);
      commit({ objs: i >= 0 ? objs.filter((_, j) => j !== i) : [...objs, { t: 'point', p }], pend: [] });
    } else if (tool === 'polygon') {
      if (pend.length >= 3 && keyOf(pend[0]) === k) commit({ objs: [...objs, { t: 'polygon', p: pend }], pend: [] });
      else if (pend.length && keyOf(pend[pend.length - 1]) === k) commit({ objs, pend: pend.slice(0, -1) });
      else if (!pend.some(x => keyOf(x) === k)) commit({ objs, pend: [...pend, p] });
    } else if (!pend.length) commit({ objs, pend: [p] });
    else if (keyOf(pend[0]) === k) commit({ objs, pend: [] });
    else {
      const a = keyOf(pend[0]);
      const same = o => o.t === tool && ((keyOf(o.p[0]) === a && keyOf(o.p[1]) === k) || (tool !== 'ray' && keyOf(o.p[1]) === a && keyOf(o.p[0]) === k));
      const i = objs.findIndex(same);
      commit({ objs: i >= 0 ? objs.filter((_, j) => j !== i) : [...objs, { t: tool, p: [pend[0], p] }], pend: [] });
    }
  }
  const undo = () => { if (!hist.length) return; setSt(hist[hist.length - 1]); setHist(h => h.slice(0, -1)); };
  const pick = t => { setTool(t); setSt(x => ({ ...x, pend: [] })); };
  const submit = () => { setDone(true); onSubmit?.(toValue(st.objs)); };

  const onClick = e => { if (ro) return; const p = svgPoint(svgRef.current, e); act(snapAt(p.x, p.y)); };
  const onMove = e => {
    if (ro || e.pointerType !== 'mouse') return;
    const p = svgPoint(svgRef.current, e), sp = snapAt(p.x, p.y);
    if (!hover || keyOf(hover) !== keyOf(sp)) setHover(sp);
  };

  // 直线/射线延长到画布外（再被裁剪）
  const ext = (a, b, both) => {
    const ax = X(a[0]), ay = Y(a[1]), bx = X(b[0]), by = Y(b[1]);
    const dx = bx - ax, dy = by - ay, k = (W + H) * 2 / (Math.hypot(dx, dy) || 1);
    return both ? { x1: ax - dx * k, y1: ay - dy * k, x2: bx + dx * k, y2: by + dy * k } : { x1: ax, y1: ay, x2: bx + dx * k, y2: by + dy * k };
  };
  const named = p => (typeof p === 'string' ? (cfg.snaps.find(x => x.name === p)?.at || [0, 0]) : p);
  const P = pts => pts.map(p => `${X(named(p)[0])},${Y(named(p)[1])}`).join(' ');

  // 坐标轴
  const axes = [];
  if (cfg.axes) {
    const hasX = ymin <= 0 && ymax >= 0, hasY = xmin <= 0 && xmax >= 0;
    const y0 = Y(0), x0 = X(0);
    const every = Math.max(1, Math.ceil(Math.max(xmax - xmin, ymax - ymin) / 16));
    if (hasX) {
      axes.push(<line key="ax" x1={PAD - 12} y1={y0} x2={W - PAD + 16} y2={y0} stroke={K.ink} strokeWidth="1.4" />);
      axes.push(<path key="axa" d={`M${W - PAD + 18},${y0} l-9,-4.5 v9z`} fill={K.ink} />);
      axes.push(<text key="axl" x={W - PAD + 14} y={y0 + 18} fontSize="14" fontStyle="italic" fill={K.ink}>x</text>);
    }
    if (hasY) {
      axes.push(<line key="ay" x1={x0} y1={H - PAD + 12} x2={x0} y2={PAD - 16} stroke={K.ink} strokeWidth="1.4" />);
      axes.push(<path key="aya" d={`M${x0},${PAD - 18} l-4.5,9 h9z`} fill={K.ink} />);
      axes.push(<text key="ayl" x={x0 + 8} y={PAD - 10} fontSize="14" fontStyle="italic" fill={K.ink}>y</text>);
    }
    if (cfg.labels) {
      for (let i = 0; i <= cfg.nx; i++) {
        const v = xmin + i * stepN;
        if (!isInt(v) || Math.round(v) === 0 || Math.round(v) % every || !hasX) continue;
        axes.push(<text key={`lx${i}`} x={X(v)} y={y0 + 16} fontSize="12" textAnchor="middle" fill={K.mute}>{Math.round(v)}</text>);
      }
      for (let j = 0; j <= cfg.ny; j++) {
        const v = ymin + j * stepN;
        if (!isInt(v) || Math.round(v) === 0 || Math.round(v) % every || !hasY) continue;
        axes.push(<text key={`ly${j}`} x={x0 - 7} y={Y(v) + 4} fontSize="12" textAnchor="end" fill={K.mute}>{Math.round(v)}</text>);
      }
      if (hasX && hasY) axes.push(<text key="o" x={x0 - 7} y={y0 + 16} fontSize="12" textAnchor="end" fontStyle="italic" fill={K.mute}>O</text>);
    }
  }

  // 题目给的函数图像（可选）
  const curves = (q.given?.curves || []).map((c, n) => {
    const from = c.from ?? xmin, to = c.to ?? xmax;
    let d = '', pen = false;
    for (let i = 0; i <= 240; i++) {
      const x = from + (to - from) * i / 240, y = evalF(c.f, x);
      if (!Number.isFinite(y) || y < ymin - (ymax - ymin) || y > ymax + (ymax - ymin)) { pen = false; continue; }
      d += `${pen ? 'L' : 'M'}${X(x)},${Y(y)}`; pen = true;
    }
    return <path key={`c${n}`} d={d} fill="none" stroke={K.ink} strokeWidth="1.8" />;
  });

  // 描点作图：把学生的点按 x 排序连成平滑曲线
  let plotPath = null;
  if (cfg.plot) {
    const pts = st.objs.filter(o => o.t === 'point').map(o => ({ x: fnum(o.p[0]), y: fnum(o.p[1]) })).sort((a, b) => a.x - b.x);
    const breaks = (cfg.plot.breaks || []).map(fnum);
    if (cfg.plot.curve === 'line' && pts.length >= 2) {
      const e = ext([pts[0].x, pts[0].y], [pts[pts.length - 1].x, pts[pts.length - 1].y], true);
      plotPath = <line {...e} stroke={K.acc} strokeWidth="2.5" opacity=".55" />;
    } else if (pts.length >= 3) {
      const groups = [[]];
      pts.forEach((p, i) => { if (i && breaks.some(b => pts[i - 1].x < b && p.x > b)) groups.push([]); groups[groups.length - 1].push(p); });
      plotPath = groups.map((g, n) => <path key={n} d={smooth(g.map(p => ({ x: X(p.x), y: Y(p.y) })))} fill="none" stroke={K.acc} strokeWidth="2.5" opacity=".55" />);
    }
  }

  const g = q.given || {};
  const pend = st.pend;
  return (
    <div className={s.w}>
      <div className={s.frame}>
        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className={cx(s.svg, ro && s.ro)} onClick={onClick} onPointerMove={onMove} onPointerLeave={() => setHover(null)} role="img" aria-label="作图区">
          <defs><clipPath id={clipId}><rect x={PAD} y={PAD} width={W - 2 * PAD} height={H - 2 * PAD} /></clipPath></defs>
          <rect x="0" y="0" width={W} height={H} fill="#fff" />
          {Array.from({ length: cfg.nx + 1 }, (_, i) => <line key={`gx${i}`} x1={PAD + i * C} y1={PAD} x2={PAD + i * C} y2={H - PAD} stroke={isInt(xmin + i * stepN) ? '#dfe5e1' : '#eef1ee'} strokeWidth="1" />)}
          {Array.from({ length: cfg.ny + 1 }, (_, j) => <line key={`gy${j}`} x1={PAD} y1={PAD + j * C} x2={W - PAD} y2={PAD + j * C} stroke={isInt(ymax - j * stepN) ? '#dfe5e1' : '#eef1ee'} strokeWidth="1" />)}
          {axes}
          <g clipPath={`url(#${clipId})`}>
            {curves}
            {(g.polygons || []).map((pg, n) => <polygon key={`gp${n}`} points={P(pg)} fill="rgba(29,35,32,.07)" stroke={K.ink} strokeWidth="2" strokeLinejoin="round" />)}
            {(g.segments || []).map(([a, b], n) => <line key={`gs${n}`} x1={X(named(a)[0])} y1={Y(named(a)[1])} x2={X(named(b)[0])} y2={Y(named(b)[1])} stroke={K.ink} strokeWidth="2" />)}
            {(g.lines || []).map(([a, b], n) => <line key={`gl${n}`} {...ext(named(a), named(b), true)} stroke={K.ink} strokeWidth="1.8" />)}
            {plotPath}
            {st.objs.map((o, n) => o.t === 'polygon' ? <polygon key={`p${n}`} points={P(o.p)} fill="rgba(31,111,92,.14)" stroke={K.acc} strokeWidth="2.6" strokeLinejoin="round" />
              : o.t === 'segment' ? <line key={`s${n}`} x1={X(o.p[0][0])} y1={Y(o.p[0][1])} x2={X(o.p[1][0])} y2={Y(o.p[1][1])} stroke={K.acc} strokeWidth="3" strokeLinecap="round" />
              : o.t === 'line' ? <line key={`l${n}`} {...ext(o.p[0], o.p[1], true)} stroke={K.acc} strokeWidth="2.6" />
              : o.t === 'ray' ? <line key={`r${n}`} {...ext(o.p[0], o.p[1], false)} stroke={K.acc} strokeWidth="2.6" />
              : null)}
            {pend.length > 0 && tool === 'polygon' && <polyline points={P(hover ? [...pend, hover] : pend)} fill="none" stroke={K.acc} strokeWidth="2.4" strokeDasharray="6 5" />}
            {pend.length === 1 && tool !== 'polygon' && hover && keyOf(hover) !== keyOf(pend[0]) && (
              tool === 'segment' ? <line x1={X(pend[0][0])} y1={Y(pend[0][1])} x2={X(hover[0])} y2={Y(hover[1])} stroke={K.acc} strokeWidth="2.4" strokeDasharray="6 5" />
                : <line {...ext(pend[0], hover, tool === 'line')} stroke={K.acc} strokeWidth="2" strokeDasharray="6 5" />)}
          </g>
          {/* 线的端点、学生描的点 */}
          {st.objs.flatMap((o, n) => o.t === 'point' ? [<circle key={`pt${n}`} cx={X(o.p[0])} cy={Y(o.p[1])} r="6.5" fill={K.acc} />]
            : (o.t === 'polygon' ? o.p : o.p).map((p, m) => <circle key={`v${n}-${m}`} cx={X(p[0])} cy={Y(p[1])} r="3.6" fill={K.acc} />))}
          {/* 题目给的点与特殊点 */}
          {marks.map((sp, n) => (
            <g key={`n${n}`}>
              {!sp.hidden && (sp.given ? <circle cx={X(sp.at[0])} cy={Y(sp.at[1])} r="3.6" fill={K.ink} /> : <circle cx={X(sp.at[0])} cy={Y(sp.at[1])} r="4" fill="#fff" stroke={K.mute} strokeWidth="1.6" />)}
              {!sp.hidden && sp.name && <text x={X(sp.at[0]) + 7} y={Y(sp.at[1]) - 7} fontSize="15" fill={K.ink} style={{ paintOrder: 'stroke', stroke: '#fff', strokeWidth: 3 }}>{sp.name}</text>}
            </g>
          ))}
          {pend.map((p, n) => <circle key={`pd${n}`} cx={X(p[0])} cy={Y(p[1])} r={n === 0 ? 9 : 6} fill={n === 0 ? 'rgba(31,111,92,.18)' : K.acc} stroke={K.acc} strokeWidth="2" />)}
          {hover && !ro && <circle cx={X(hover[0])} cy={Y(hover[1])} r="7" fill={K.acc} opacity=".28" pointerEvents="none" />}
        </svg>
      </div>
      {!ro && (
        <div className={s.bar}>
          {cfg.tools.length > 1 && cfg.tools.map(t => (
            <button key={t} type="button" className={cx(s.tool, tool === t && s.toolOn)} onClick={() => pick(t)} aria-label={TOOL[t]?.label} title={TOOL[t]?.label}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">{TOOL[t]?.icon}</svg>
            </button>
          ))}
          <UndoBtn disabled={!hist.length} onClick={undo} />
          <Submit disabled={!st.objs.length} onClick={submit} />
        </div>
      )}
    </div>
  );
}

export default keyed(GridInner);
