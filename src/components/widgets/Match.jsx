'use client';
import { useLayoutEffect, useRef, useState } from 'react';
import s from './widgets.module.css';
import Rich from '../Rich';
import { keyed, Submit, useMode, cx, COLORS as K } from './common';

// 连线：点左边一项，再点右边一项，就连上；再点同一对就断开
function MatchInner({ q, disabled, onSubmit, value, solution }) {
  const [done, setDone] = useState(false);
  const { ro, mark } = useMode({ disabled, solution, value }, done);
  const [pairs, setPairs] = useState(() => q.left.map((_, i) => (value?.[i] ?? null)));
  const [sel, setSel] = useState(null); // { side: 'l'|'r', i }
  const [lines, setLines] = useState([]);
  const box = useRef(null), lRefs = useRef([]), rRefs = useRef([]);

  // 根据两列元素的实际位置画连线（窗口变化时重算）
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const calc = () => {
      const b = el.getBoundingClientRect();
      setLines(pairs.map((j, i) => {
        const L = lRefs.current[i], R = rRefs.current[j];
        if (j == null || !L || !R) return null;
        const a = L.getBoundingClientRect(), c = R.getBoundingClientRect();
        return { i, x1: a.right - b.left, y1: a.top + a.height / 2 - b.top, x2: c.left - b.left, y2: c.top + c.height / 2 - b.top };
      }).filter(Boolean));
    };
    calc();
    const ro2 = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(calc) : null;
    ro2?.observe(el);
    return () => ro2?.disconnect();
  }, [pairs]);

  function link(i, j) {
    setPairs(p => p.map((x, k) => {
      if (k === i) return x === j ? null : j;
      if (!q.multi && x === j) return null;
      return x;
    }));
    setSel(null);
  }
  const tapL = i => { if (ro) return; if (sel?.side === 'r') link(i, sel.i); else setSel(sel?.side === 'l' && sel.i === i ? null : { side: 'l', i }); };
  const tapR = j => { if (ro) return; if (sel?.side === 'l') link(sel.i, j); else setSel(sel?.side === 'r' && sel.i === j ? null : { side: 'r', i: j }); };
  const okAt = i => (q.answer[i] == null ? pairs[i] == null : pairs[i] === q.answer[i]);
  const submit = () => { setSel(null); setDone(true); onSubmit?.(pairs); };
  const usedR = new Set(pairs.filter(x => x != null));

  return (
    <div className={s.w}>
      <div ref={box} className={s.mwrap}>
        <svg className={s.mlines} aria-hidden="true">
          {lines.map(l => <line key={l.i} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke={mark ? (okAt(l.i) ? K.ok : K.bad) : K.acc} strokeWidth="2.5" strokeLinecap="round" />)}
        </svg>
        <div className={s.mcol}>
          {q.left.map((t, i) => (
            <button key={i} ref={el => { lRefs.current[i] = el; }} type="button" onClick={() => tapL(i)}
              className={cx(s.mitem, sel?.side === 'l' && sel.i === i && s.msel, pairs[i] != null && s.mlinked, mark && (okAt(i) ? s.mok : s.mbad))}>
              <Rich inline text={t} />
            </button>
          ))}
        </div>
        <div />
        <div className={s.mcol}>
          {q.right.map((t, j) => (
            <button key={j} ref={el => { rRefs.current[j] = el; }} type="button" onClick={() => tapR(j)}
              className={cx(s.mitem, sel?.side === 'r' && sel.i === j && s.msel, usedR.has(j) && s.mlinked)}>
              <Rich inline text={t} />
            </button>
          ))}
        </div>
      </div>
      {!ro && <div className={s.bar}><Submit disabled={!pairs.some(x => x != null)} onClick={submit} /></div>}
    </div>
  );
}

export default keyed(MatchInner);
