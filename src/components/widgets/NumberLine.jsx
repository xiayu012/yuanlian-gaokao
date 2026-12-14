'use client';
import { useMemo, useRef, useState } from 'react';
import s from './widgets.module.css';
import { keyed, Submit, UndoBtn, useMode, svgPoint, cx, COLORS as K } from './common';
import { numberlineConfig, fout, fnum, fr } from '@/lib/widgets.mjs';

// 数轴：点刻度放一个点；选中点后弹出 实心/空心、向左涂/向右涂、删除
const S = 48, PAD = 34, LY = 44;
const kx = x => String(fout(x));

function fromValue(v) {
  const dots = (v?.dots || []).map(d => ({ x: fout(d.x), open: !!d.open }));
  const shaded = new Set((v?.shade || []).map(([a]) => (a == null ? '-inf' : kx(a))));
  return { dots, shaded };
}

function NumberLineInner({ q, disabled, onSubmit, value, solution }) {
  const cfg = useMemo(() => numberlineConfig(q), [q]);
  const [done, setDone] = useState(false);
  const { ro } = useMode({ disabled, solution, value }, done);
  const [st, setSt] = useState(() => fromValue(value));
  const [hist, setHist] = useState([]);
  const [sel, setSel] = useState(null);
  const svgRef = useRef(null);

  const lo = fnum(cfg.lo), stepN = fnum(cfg.step), n = cfg.ticks.length - 1;
  const W = PAD * 2 + n * S, H = 92;
  const xp = v => PAD + (fnum(v) - lo) / stepN * S;
  const dots = [...st.dots].sort((a, b) => fnum(a.x) - fnum(b.x));
  const leftOf = x => { let L = '-inf'; for (const d of dots) if (fnum(d.x) < fnum(x)) L = kx(d.x); return L; };
  const rightOf = key => (key === '-inf' ? dots[0] : dots.find(d => fnum(d.x) > fnum(dots.find(e => kx(e.x) === key)?.x)));

  const commit = next => { setHist(h => [...h, st]); setSt(next); };
  const undo = () => { if (!hist.length) return; setSt(hist[hist.length - 1]); setHist(h => h.slice(0, -1)); setSel(null); };

  const onClick = e => {
    if (ro) return;
    const p = svgPoint(svgRef.current, e);
    const i = Math.min(n, Math.max(0, Math.round((p.x - PAD) / S)));
    const x = cfg.ticks[i], k = kx(x);
    if (st.dots.some(d => kx(d.x) === k)) { setSel(sel === k ? null : k); return; }
    const shaded = new Set(st.shaded);
    if (shaded.has(leftOf(x))) shaded.add(k); // 点落在已涂的段里：两边都保持涂色
    commit({ dots: [...st.dots, { x, open: false }], shaded });
    setSel(k);
  };
  const selDot = dots.find(d => kx(d.x) === sel);
  const setOpen = open => commit({ ...st, dots: st.dots.map(d => (kx(d.x) === sel ? { ...d, open } : d)) });
  const toggle = key => { const shaded = new Set(st.shaded); shaded.has(key) ? shaded.delete(key) : shaded.add(key); commit({ ...st, shaded }); };
  const remove = () => {
    const shaded = new Set(st.shaded), L = leftOf(selDot.x);
    if (shaded.has(sel)) shaded.add(L);
    shaded.delete(sel);
    commit({ dots: st.dots.filter(d => kx(d.x) !== sel), shaded });
    setSel(null);
  };
  const toValue = () => ({
    dots: dots.map(d => ({ x: d.x, open: d.open })),
    shade: [...st.shaded].filter(k => k === '-inf' || dots.some(d => kx(d.x) === k)).map(k => {
      const r = rightOf(k);
      return [k === '-inf' ? null : dots.find(d => kx(d.x) === k).x, r ? r.x : null];
    }).filter(([a, b]) => !(a === null && b === null)),
  });
  const submit = () => { setSel(null); setDone(true); onSubmit?.(toValue()); };

  const segs = [...st.shaded].filter(k => k === '-inf' ? dots.length : dots.some(d => kx(d.x) === k)).map(k => {
    const r = rightOf(k);
    return { k, x1: k === '-inf' ? 6 : xp(dots.find(d => kx(d.x) === k).x), x2: r ? xp(r.x) : W - 10 };
  });
  const showLabel = v => { const r = fr(v).div(cfg.labelStep); return r.equals(r.floor()); };
  const fmt = v => String(v).replace('-', '−');

  return (
    <div className={s.w}>
      <div className={s.frame}>
        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className={cx(s.svg, ro && s.ro)} onClick={onClick} role="img" aria-label="数轴">
          <rect x="0" y="0" width={W} height={H} fill="#fff" />
          <line x1="4" y1={LY} x2={W - 6} y2={LY} stroke={K.ink} strokeWidth="1.6" />
          <path d={`M${W - 2},${LY} l-11,-5.5 v11z`} fill={K.ink} />
          {cfg.ticks.map((t, i) => (
            <g key={i}>
              <line x1={xp(t)} y1={LY - 6} x2={xp(t)} y2={LY + 6} stroke={K.ink} strokeWidth="1.4" />
              {showLabel(t) && <text x={xp(t)} y={LY + 26} fontSize="14" textAnchor="middle" fill={K.ink}>{fmt(t)}</text>}
            </g>
          ))}
          {segs.map(g => <line key={g.k} x1={g.x1} y1={LY} x2={g.x2} y2={LY} stroke={K.acc} strokeWidth="7" opacity=".85" />)}
          {dots.map(d => {
            const k = kx(d.x);
            return (
              <g key={k}>
                {sel === k && !ro && <circle cx={xp(d.x)} cy={LY} r="16" fill="none" stroke={K.acc} strokeWidth="2" opacity=".35" />}
                <circle cx={xp(d.x)} cy={LY} r="8.5" fill={d.open ? '#fff' : K.acc} stroke={K.acc} strokeWidth="3" />
              </g>
            );
          })}
        </svg>
      </div>
      {selDot && !ro && (
        <div className={s.pop}>
          <button type="button" className={cx(s.tool, !selDot.open && s.toolOn)} onClick={() => setOpen(false)} aria-label="实心点（含这个数）" title="实心点（含这个数）">●</button>
          <button type="button" className={cx(s.tool, selDot.open && s.toolOn)} onClick={() => setOpen(true)} aria-label="空心点（不含这个数）" title="空心点（不含这个数）">○</button>
          <button type="button" className={cx(s.tool, st.shaded.has(leftOf(selDot.x)) && s.toolOn)} onClick={() => toggle(leftOf(selDot.x))} aria-label="向左涂" title="向左涂">←</button>
          <button type="button" className={cx(s.tool, st.shaded.has(sel) && s.toolOn)} onClick={() => toggle(sel)} aria-label="向右涂" title="向右涂">→</button>
          <button type="button" className={s.tool} onClick={remove} aria-label="删除这个点" title="删除这个点">✕</button>
        </div>
      )}
      {!ro && (
        <div className={s.bar}>
          <UndoBtn disabled={!hist.length} onClick={undo} />
          <Submit disabled={!st.dots.length} onClick={submit} />
        </div>
      )}
    </div>
  );
}

export default keyed(NumberLineInner);
