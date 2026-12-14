'use client';
import { useMemo, useState } from 'react';
import s from './widgets.module.css';
import Rich from '../Rich';
import { keyed, Submit, useMode, cx } from './common';
import { orderSeqOk, reasonOk } from '@/lib/widgets.mjs';

// 步骤排序（证明题）：下面是打乱的步骤，按顺序点上去；点已放上的步骤可以拿下来；需要理由时点“理由”选一个
function shuffled(n, seedText, avoid) {
  let h = 2166136261;
  for (const ch of seedText) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rnd = () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  if (n > 1 && a.every((x, i) => x === avoid[i])) a.push(a.shift());
  return a;
}

function OrderInner({ q, disabled, onSubmit, value, solution }) {
  const [done, setDone] = useState(false);
  const { ro, mark } = useMode({ disabled, solution, value }, done);
  const order = useMemo(() => shuffled(q.steps.length, (q.id || '') + q.steps.join('|'), q.answer), [q]);
  const [seq, setSeq] = useState(() => value?.seq?.slice() || []);
  const [reasons, setReasons] = useState(() => q.steps.map((_, i) => value?.reasons?.[i] ?? null));
  const [open, setOpen] = useState(null); // 正在选理由的步骤
  const opts = q.reasons?.options;
  const seqOk = mark && orderSeqOk(q, seq);

  const add = i => { if (!ro) setSeq(a => [...a, i]); };
  const drop = i => { if (ro) return; setSeq(a => a.filter(x => x !== i)); if (open === i) setOpen(null); };
  const pickReason = (i, r) => { setReasons(a => a.map((x, j) => (j === i ? (x === r ? null : r) : x))); setOpen(null); };
  const submit = () => { setOpen(null); setDone(true); onSubmit?.(opts ? { seq, reasons } : { seq }); };
  const pool = order.filter(i => !seq.includes(i));
  const posOk = (i, n) => seqOk || q.answer[n] === i;

  return (
    <div className={s.w}>
      <div className={s.olist}>
        {!seq.length && !ro && <div className={s.oempty} />}
        {seq.map((i, n) => (
          <div key={i}>
            <div className={cx(s.ostep, s.oplaced, mark && (posOk(i, n) ? s.ook : s.obad))} role="button" tabIndex={0}
              onClick={() => drop(i)} onKeyDown={e => { if (e.key === 'Enter') drop(i); }}>
              <span className={cx(s.onum, mark && (posOk(i, n) ? s.onumOk : s.onumBad))}>{n + 1}</span>
              <span className={s.otext}><Rich inline text={q.steps[i]} /></span>
              {opts && (
                <button type="button" className={cx(s.ochip, reasons[i] != null && s.ochipSet, mark && (reasonOk(q, i, reasons[i]) ? reasons[i] != null && s.ook : s.obad))}
                  onClick={e => { e.stopPropagation(); if (!ro) setOpen(open === i ? null : i); }}>
                  {reasons[i] != null ? opts[reasons[i]] : '理由'}
                </button>
              )}
            </div>
            {open === i && !ro && (
              <div className={cx(s.oreasons, s.pop)}>
                {opts.map((o, r) => <button key={r} type="button" className={cx(s.ochip, reasons[i] === r && s.ochipSet)} onClick={() => pickReason(i, r)}>{o}</button>)}
              </div>
            )}
          </div>
        ))}
      </div>
      {!ro && pool.length > 0 && (
        <div className={s.opool}>
          {pool.map(i => (
            <button key={i} type="button" className={s.ostep} onClick={() => add(i)}>
              <span className={s.otext}><Rich inline text={q.steps[i]} /></span>
            </button>
          ))}
        </div>
      )}
      {!ro && <div className={s.bar}><Submit disabled={seq.length < q.answer.length} onClick={submit} /></div>}
    </div>
  );
}

export default keyed(OrderInner);
