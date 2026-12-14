'use client';
import { useMemo, useRef, useState } from 'react';
import s from './widgets.module.css';
import { keyed, Submit, useMode, cx, COLORS as K } from './common';
import { verticalLayout, verticalRequired, markVertical } from '@/lib/widgets.mjs';

// 竖式：点一个空格，下面弹出数字键盘；写完一格自动跳到下一格（乘、加、减从右往左；商从左往右）
function VerticalInner({ q, disabled, onSubmit, value, solution }) {
  const L = useMemo(() => verticalLayout(q), [q]);
  const inputs = L.rows.filter(r => r.kind === 'input');
  const [done, setDone] = useState(false);
  const { ro, mark } = useMode({ disabled, solution, value }, done);
  const [cells, setCells] = useState(() => Object.fromEntries(inputs.map(r => [r.id, r.cols.map((_, k) => String(value?.[r.id]?.[k] ?? ''))])));
  const [act, setAct] = useState(null); // { r: 行id, k: 第几格 }
  const wrap = useRef(null);
  const marks = useMemo(() => (mark ? markVertical(q, cells) : {}), [mark, q, cells]);
  const req = verticalRequired(q);
  const cw = L.W <= 8 ? 40 : L.W <= 10 ? 34 : 30;

  const row = id => inputs.find(r => r.id === id);
  const put = (r, k, d) => setCells(c => ({ ...c, [r]: c[r].map((x, i) => (i === k ? d : x)) }));
  function type(d) {
    if (!act) return;
    const R = row(act.r), arr = cells[act.r].slice();
    arr[act.k] = d;
    setCells(c => ({ ...c, [act.r]: arr }));
    const dir = R.dir === 'rtl' ? -1 : 1;
    for (let k = act.k + dir; k >= 0 && k < arr.length; k += dir) if (!arr[k]) { setAct({ r: act.r, k }); return; }
    // 这一行往前没有空格了：跳到下一行第一个空格（按那一行的书写方向）
    const all = { ...cells, [act.r]: arr };
    for (let i = inputs.findIndex(r => r.id === act.r) + 1; i < inputs.length; i++) {
      const N = inputs[i], a = all[N.id], ks = a.map((_, k) => k);
      if (N.dir === 'rtl') ks.reverse();
      const k = ks.find(j => !a[j]);
      if (k != null) { setAct({ r: N.id, k }); return; }
    }
  }
  function back() {
    if (!act) return;
    if (cells[act.r][act.k]) { put(act.r, act.k, ''); return; }
    const dir = row(act.r).dir === 'rtl' ? 1 : -1, k = act.k + dir;
    if (k >= 0 && k < cells[act.r].length) { put(act.r, k, ''); setAct({ r: act.r, k }); }
  }
  function moveRow(d) {
    const i = inputs.findIndex(r => r.id === act.r), R = inputs[i + d];
    if (!R) return;
    const col = row(act.r).cols[act.k];
    let best = 0;
    R.cols.forEach((c, k) => { if (Math.abs(c - col) < Math.abs(R.cols[best] - col)) best = k; });
    setAct({ r: R.id, k: best });
  }
  const onKey = e => {
    if (ro || !act) return;
    if (/^[0-9]$/.test(e.key)) type(e.key);
    else if (e.key === 'Backspace' || e.key === 'Delete') back();
    else if (e.key === 'ArrowLeft') setAct(a => ({ ...a, k: Math.max(0, a.k - 1) }));
    else if (e.key === 'ArrowRight') setAct(a => ({ ...a, k: Math.min(cells[a.r].length - 1, a.k + 1) }));
    else if (e.key === 'ArrowUp') moveRow(-1);
    else if (e.key === 'ArrowDown') moveRow(1);
    else if (e.key === 'Escape') setAct(null);
    else return;
    e.preventDefault();
  };
  const tap = (r, k) => { if (ro) return; setAct({ r, k }); wrap.current?.focus({ preventScroll: true }); };
  const any = Object.values(cells).some(a => a.some(Boolean));
  const submit = () => { setAct(null); setDone(true); onSubmit?.(cells); };

  const cellsOf = r => {
    const out = Array.from({ length: L.W }, (_, c) => ({ c }));
    if (r.kind === 'given') r.cells.forEach(x => { out[x.c].ch = x.ch; });
    if (r.kind === 'input') {
      (r.fixed || []).forEach(x => { out[x.c].ch = x.ch; });
      r.cols.forEach((c, k) => { out[c].k = k; });
    }
    return out;
  };

  return (
    <div className={s.w}>
      <div ref={wrap} className={s.vwrap} tabIndex={-1} onKeyDown={onKey} style={{ '--cw': `${cw}px` }}>
        <div className={s.vgrid} role="grid" aria-label="竖式">
          {L.rows.map(r => {
            if (r.kind === 'line') {
              return (
                <div key={r.id} className={s.vrow} aria-hidden="true">
                  {Array.from({ length: L.W }, (_, c) => <div key={c} style={{ width: cw, height: 6 }} className={c >= r.from && c <= r.to ? s.vline : undefined} />)}
                </div>
              );
            }
            return (
              <div key={r.id} className={s.vrow} role="row">
                {cellsOf(r).map(x => {
                  const inBar = r.bar && x.c >= r.bar[0] - 1 && x.c <= r.bar[1];
                  if (r.kind === 'given' && r.bracket === x.c) {
                    return (
                      <div key={x.c} className={cx(s.vcell, s.vbarTop)}>
                        <svg viewBox="0 0 20 40" width={cw} height={cw} preserveAspectRatio="none"><path d="M2 0 Q 15 20 2 40" fill="none" stroke={K.ink} strokeWidth="2.2" /></svg>
                      </div>
                    );
                  }
                  if (x.k === undefined) return <div key={x.c} className={cx(s.vcell, inBar && s.vbarTop)}>{x.ch === '-' ? '−' : x.ch}</div>;
                  const d = cells[r.id][x.k];
                  const m = marks[r.id]?.[x.k];
                  const judged = mark && req.includes(r.role);
                  const on = act && act.r === r.id && act.k === x.k;
                  if (ro && !d && !(judged && m === false)) return <div key={x.c} className={s.vcell} />;
                  return (
                    <button key={x.c} type="button" role="gridcell" className={cx(s.vcell, s.vin, ro && s.ro, on && s.vact, judged && (m ? s.vok : s.vbad))}
                      onClick={() => tap(r.id, x.k)} aria-label={d ? `已填 ${d}` : '空格'}>{d}</button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
      {act && !ro && (
        <div className={s.pop}>
          <div className={s.keys}>
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map(d => <button key={d} type="button" className={s.key} onClick={() => type(d)}>{d}</button>)}
            <button type="button" className={s.key} onClick={back} aria-label="删除">⌫</button>
            <button type="button" className={s.key} onClick={() => setAct(null)} aria-label="收起键盘">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="m6 9 6 6 6-6" /></svg>
            </button>
          </div>
        </div>
      )}
      {!ro && <div className={s.bar}><Submit disabled={!any} onClick={submit} /></div>}
    </div>
  );
}

export default keyed(VerticalInner);
