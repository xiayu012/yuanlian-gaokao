'use client';
import { useMemo, useRef, useState } from 'react';
import s from './widgets.module.css';
import { keyed, Submit, useMode, svgPoint, cx, COLORS as K } from './common';
import { barsMissing, fnum, fout, fr } from '@/lib/widgets.mjs';

// 补全条形 / 折线统计图：在空着的那一栏里按住上下拖（或点一下）设定高度，按刻度吸附
const CW = 64, AX = 44, TOP = 26, PH = 200, BOT = 40;

function BarsInner({ q, disabled, onSubmit, value, solution }) {
  const [done, setDone] = useState(false);
  const { ro, mark } = useMode({ disabled, solution, value }, done);
  const n = q.categories.length;
  const missing = useMemo(() => barsMissing(q), [q]);
  const [vals, setVals] = useState(() => q.values.map((v, i) => (value?.[i] != null ? value[i] : v)));
  const [drag, setDrag] = useState(null);
  const svgRef = useRef(null);
  const max = fnum(q.max), step = fnum(q.step ?? 1), snap = fr(q.snap ?? q.step ?? 1);
  const line = q.chart === 'line';
  const W = AX + n * CW + 12, H = TOP + PH + BOT;
  const y = v => TOP + PH - (fnum(v) / max) * PH;
  const cx0 = i => AX + i * CW + CW / 2;

  function setFrom(i, e) {
    const p = svgPoint(svgRef.current, e);
    const raw = Math.min(max, Math.max(0, (TOP + PH - p.y) / PH * max));
    const k = Math.round(raw / fnum(snap));
    const v = fout(snap.mul(k));
    setVals(a => a.map((x, j) => (j === i ? v : x)));
  }
  const down = i => e => { if (ro) return; e.currentTarget.setPointerCapture?.(e.pointerId); setDrag(i); setFrom(i, e); };
  const move = i => e => { if (drag === i) setFrom(i, e); };
  const up = () => setDrag(null);
  // 键盘：上下键按刻度调高度（无障碍，也方便自测）
  const key = i => e => {
    const d = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -1 : 0;
    if (!d || ro) return;
    e.preventDefault();
    setVals(a => a.map((x, j) => {
      if (j !== i) return x;
      const k = Math.round((x == null ? 0 : fnum(x)) / fnum(snap)) + d;
      return fout(snap.mul(Math.max(0, Math.min(Math.round(max / fnum(snap)), k))));
    }));
  };
  const filled = missing.every(i => vals[i] != null);
  const submit = () => { setDone(true); onSubmit?.(vals); };
  const okAt = i => vals[i] != null && fr(vals[i]).equals(fr(q.answer[i]));
  const colorAt = i => (!missing.includes(i) ? '#b9c9c2' : mark ? (okAt(i) ? K.ok : K.bad) : K.acc);

  const ticks = [];
  for (let v = 0; v <= max + 1e-9; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  const pts = vals.map((v, i) => (v == null ? null : { x: cx0(i), y: y(v) }));

  return (
    <div className={s.w}>
      <div className={s.frame}>
        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className={cx(s.svg, s.svgDrag, ro && s.ro)} role="img" aria-label="统计图">
          <rect x="0" y="0" width={W} height={H} fill="#fff" />
          {ticks.map(t => (
            <g key={t}>
              <line x1={AX} y1={y(t)} x2={W - 8} y2={y(t)} stroke={t === 0 ? K.ink : '#e8ece9'} strokeWidth={t === 0 ? 1.5 : 1} />
              <text x={AX - 8} y={y(t) + 4} fontSize="12" textAnchor="end" fill={K.mute}>{t}</text>
            </g>
          ))}
          <line x1={AX} y1={TOP - 12} x2={AX} y2={TOP + PH} stroke={K.ink} strokeWidth="1.5" />
          {q.unit && <text x={AX - 8} y={TOP - 14} fontSize="12" textAnchor="end" fill={K.mute}>{q.unit}</text>}
          {line && pts.map((p, i) => (i && p && pts[i - 1] ? <line key={`k${i}`} x1={pts[i - 1].x} y1={pts[i - 1].y} x2={p.x} y2={p.y} stroke={K.ink} strokeWidth="1.8" /> : null))}
          {q.categories.map((c, i) => {
            const v = vals[i], edit = missing.includes(i) && !ro, bw = CW * 0.5;
            return (
              <g key={i}>
                {missing.includes(i) && v == null && (line
                  ? <circle cx={cx0(i)} cy={TOP + PH} r="6" fill="#fff" stroke={K.acc} strokeDasharray="3 3" strokeWidth="1.5" />
                  : <rect x={cx0(i) - bw / 2} y={TOP + PH * 0.55} width={bw} height={PH * 0.45} fill="none" stroke={K.acc} strokeDasharray="5 4" strokeWidth="1.5" rx="3" />)}
                {v != null && !line && <rect x={cx0(i) - bw / 2} y={y(v)} width={bw} height={TOP + PH - y(v)} fill={colorAt(i)} rx="3" />}
                {v != null && line && <circle cx={cx0(i)} cy={y(v)} r={missing.includes(i) ? 7 : 5} fill={missing.includes(i) ? colorAt(i) : K.ink} />}
                {v != null && <text x={cx0(i)} y={y(v) - 9} fontSize="13" textAnchor="middle" fill={missing.includes(i) ? colorAt(i) : K.mute} fontWeight={missing.includes(i) ? 600 : 400}>{String(v)}</text>}
                <text x={cx0(i)} y={TOP + PH + 22} fontSize="13" textAnchor="middle" fill={K.ink}>{c}</text>
                {edit && <rect x={AX + i * CW} y={TOP - 12} width={CW} height={PH + 12} fill="transparent" style={{ cursor: 'ns-resize', outline: 'none' }}
                  role="slider" tabIndex={0} aria-label={c} aria-valuemin={0} aria-valuemax={max} aria-valuenow={v == null ? undefined : fnum(v)}
                  onKeyDown={key(i)} onPointerDown={down(i)} onPointerMove={move(i)} onPointerUp={up} onPointerCancel={up} />}
              </g>
            );
          })}
        </svg>
      </div>
      {!ro && <div className={s.bar}><Submit disabled={!filled} onClick={submit} /></div>}
    </div>
  );
}

export default keyed(BarsInner);
