'use client';
import { useState } from 'react';
import s from './widgets.module.css';
import Rich from '../Rich';
import { keyed, Submit, useMode, cx } from './common';

// 判断题：一句（题干本身）或几句，每句点 ✓ 或 ✗
function JudgeInner({ q, disabled, onSubmit, value, solution }) {
  const single = !Array.isArray(q.statements);
  const ans = single ? [q.answer] : q.answer;
  const [done, setDone] = useState(false);
  const { ro, mark } = useMode({ disabled, solution, value }, done);
  const [v, setV] = useState(() => (value === undefined ? ans.map(() => null) : single ? [value] : value.slice()));
  const set = (i, b) => { if (!ro) setV(a => a.map((x, j) => (j === i ? (x === b ? null : b) : x))); };
  const submit = () => { setDone(true); onSubmit?.(single ? v[0] : v); };
  const btn = (i, b, big) => {
    const on = v[i] === b;
    const cls = on ? (mark ? (b === ans[i] ? s.jok : s.jbad) : s.jon) : '';
    return (
      <button type="button" className={cx(s.jbtn, big && s.jbig, cls)} onClick={() => set(i, b)} disabled={ro && !on} aria-pressed={on} aria-label={b ? '对' : '错'}>
        {b ? '✓' : '✗'}
      </button>
    );
  };
  return (
    <div className={s.w}>
      {single ? <div className={s.jsingle}>{btn(0, true, true)}{btn(0, false, true)}</div> : (
        <div>
          {q.statements.map((t, i) => (
            <div key={i} className={s.jrow}>
              <div className={s.jtext}><Rich inline text={t} /></div>
              {btn(i, true)}{btn(i, false)}
            </div>
          ))}
        </div>
      )}
      {!ro && <div className={s.bar}><Submit disabled={v.some(x => x === null)} onClick={submit} /></div>}
    </div>
  );
}

export default keyed(JudgeInner);
