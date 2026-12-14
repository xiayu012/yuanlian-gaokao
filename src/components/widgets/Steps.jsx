'use client';
import { useState } from 'react';
import s from './widgets.module.css';
import Rich from '../Rich';
import { keyed, Submit, useMode, cx } from './common';
import { REG } from './registry';
import { checkPart, isWidgetType } from '@/lib/widgets.mjs';
import { displayAnswer } from '@/lib/check.mjs';

// 多问解答题：一次只显示一问；答完一问立刻知道对错（错了给出正确答案，后面的问可以接着做），全部答完才算交卷
const HINT = { set: '几个数用逗号隔开', tuple: '按顺序，用逗号隔开', expr: '如 2x+1、x^2-1' };

function PartFill({ p, onDone }) {
  const [v, setV] = useState('');
  const go = () => { if (v.trim()) onDone(v.trim()); };
  return (
    <div className={s.bar}>
      <input className={s.input} value={v} onChange={e => setV(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') go(); }}
        placeholder={HINT[p.answerKind] || '填答案'} autoComplete="off" autoCapitalize="off" spellCheck={false} aria-label="答案" />
      <Submit disabled={!v.trim()} onClick={go} />
    </div>
  );
}
function PartChoice({ p, onDone }) {
  return (
    <div className={s.part}>
      {p.choices.map((c, i) => (
        <button key={i} type="button" className={s.choice} onClick={() => onDone(i)}>
          <b>{String.fromCharCode(65 + i)}</b><Rich inline text={c} />
        </button>
      ))}
    </div>
  );
}
function PartInput({ p, onDone }) {
  if (isWidgetType(p.type)) { const W = REG.widgets[p.type]; return W ? <W q={p} onSubmit={onDone} /> : null; }
  if (p.type === 'choice') return <PartChoice p={p} onDone={onDone} />;
  return <PartFill p={p} onDone={onDone} />;
}
// 已答小问的简要显示
function PartDone({ p, v, ok, solution }) {
  const [open, setOpen] = useState(false);
  const widget = isWidgetType(p.type);
  const W = REG.widgets[p.type], Sol = REG.solutions[p.type];
  const right = p.type === 'choice' ? `${displayAnswer(p)}. ${p.choices[p.answer]}` : `$${displayAnswer(p)}$`;
  const mine = p.type === 'choice' ? (v == null ? '' : `${String.fromCharCode(65 + v)}. ${p.choices[v]}`) : String(v ?? '');
  return (
    <div className={s.pdone}>
      {!solution && <span className={cx(s.pmark, ok ? s.pmarkOk : s.pmarkBad)}>{ok ? '✓' : '✗'}</span>}
      <div className={s.pbody}>
        {p.stem && <Rich inline text={p.stem} />}
        {solution ? (widget ? (Sol && <div style={{ marginTop: 8 }}><Sol q={p} /></div>) : <div className={s.pans}><Rich inline text={right} /></div>) : widget ? (
          <>
            <button type="button" className={s.link} onClick={() => setOpen(o => !o)}>{open ? '收起' : ok ? '看作答' : '看作答和答案'}</button>
            {open && W && <div style={{ marginTop: 8 }}><W q={p} disabled value={v} /></div>}
            {open && !ok && Sol && <div style={{ marginTop: 8 }}><Sol q={p} /></div>}
          </>
        ) : (
          <div className={s.pans}>{p.type === 'choice' ? <Rich inline text={mine} /> : mine}{!ok && <> → <Rich inline text={right} /></>}</div>
        )}
      </div>
    </div>
  );
}

function StepsInner({ q, disabled, onSubmit, value, solution }) {
  const parts = q.parts || [];
  const [done, setDone] = useState(false);
  const { ro } = useMode({ disabled, solution, value }, done);
  const [vals, setVals] = useState(() => (Array.isArray(value) ? value.slice() : []));
  const [idx, setIdx] = useState(() => (Array.isArray(value) || solution ? parts.length : 0));
  const commit = v => {
    const nv = vals.slice(); nv[idx] = v;
    setVals(nv);
    if (idx + 1 >= parts.length) { setIdx(parts.length); setDone(true); onSubmit?.(nv); }
    else setIdx(idx + 1);
  };
  return (
    <div className={s.w}>
      {parts.slice(0, idx).map((p, i) => <PartDone key={i} p={p} v={vals[i]} ok={!solution && checkPart(p, vals[i])} solution={solution} />)}
      {idx < parts.length && !ro && (
        <div className={s.part} key={idx}>
          {parts[idx].stem && <div className={s.pstem}><Rich text={parts[idx].stem} /></div>}
          {parts[idx].svg && <div className={s.dsvg} dangerouslySetInnerHTML={{ __html: parts[idx].svg }} />}
          <PartInput p={parts[idx]} onDone={commit} />
        </div>
      )}
    </div>
  );
}

export default keyed(StepsInner);
