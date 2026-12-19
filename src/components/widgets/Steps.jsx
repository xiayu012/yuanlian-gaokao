'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Keypad, { revealAboveKeypad } from '../Keypad';
import { itemKeys, sortKeys, valueHtml, completeGroups } from '@/lib/mathinput';
import s from './widgets.module.css';
import Rich from '../Rich';
import { keyed, Submit, useMode, cx } from './common';
import { REG } from './registry';
import { checkPart, isWidgetType } from '@/lib/widgets.mjs';
import { displayAnswer } from '@/lib/check.mjs';

// 多问解答题：一次只显示一问；答完一问立刻知道对错（错了给出正确答案，后面的问可以接着做），全部答完才算交卷
const HINT = { set: '几个数用逗号隔开', tuple: '按顺序，用逗号隔开' };

// 填空小问：用我们自己的数学键盘（不弹手机输入法），键位来自这道题所有小问的答案
function PartFill({ p, keys, onDone }) {
  const [v, setV] = useState('');
  const [open, setOpen] = useState(true);
  const bar = useRef(null);
  const multi = p.answerKind === 'tuple' || p.answerKind === 'set';
  const ks = multi && !keys.includes(',') ? [...keys, ','] : keys;
  const go = () => { if (v.trim()) { setOpen(false); onDone(v.trim()); } };
  const type = k => setV(x => (x + k).slice(0, 40));
  const back = () => setV(x => x.replace(/(ln\(|sin\(|cos\(|tan\(|.)$/, ''));
  useEffect(() => {
    document.body.classList.toggle('kp-open', open);
    // 键盘弹出时把这一问的答题框滚到键盘上方，不被键盘挡住
    if (open) setTimeout(() => revealAboveKeypad(bar.current), 260);
    return () => document.body.classList.remove('kp-open');
  }, [open]);
  // 电脑上也能直接敲键盘
  useEffect(() => {
    const h = e => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Enter') { e.preventDefault(); go(); }
      else if (e.key === 'Backspace') { e.preventDefault(); back(); }
      else if (e.key === 'Escape') setOpen(false);
      else if (/^[0-9a-zA-Z.\-+/^()*,\[\]√π<>=]$/.test(e.key)) { e.preventDefault(); type(e.key); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });
  return (
    <div className={s.bar} ref={bar}>
      <button type="button" className={cx('slot', 'pslot', open && 'on', !v && 'empty')} onClick={() => setOpen(true)} aria-label="答案">
        {v ? <span dangerouslySetInnerHTML={{ __html: valueHtml(v) }} /> : <span className="ph">{HINT[p.answerKind] || ''}</span>}
        {open && <i className="caret" />}
      </button>
      {!open && <Submit disabled={!v.trim()} onClick={go} />}
      <Keypad open={open} keys={ks} onKey={type} onBack={back} onOk={go} onClose={() => setOpen(false)} />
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
// 证明、说明类小问（没法自动判）：在纸上写完，点开解析对照，自己说对没对
function PartSelf({ p, onDone }) {
  const [open, setOpen] = useState(false);
  if (!open) return <div className={s.part}><button type="button" className="btn quiet" onClick={() => setOpen(true)}>写好了，对照解析</button></div>;
  return (
    <div className={s.part}>
      <div className={s.psol}><Rich text={p.sol || '（这一问没有单独的解析，看整题解析）'} /></div>
      <div className={s.selfrow}>
        <button type="button" className="btn" onClick={() => onDone(true)}>我做对了</button>
        <button type="button" className="btn quiet" onClick={() => onDone(false)}>没做对</button>
      </div>
    </div>
  );
}
function PartInput({ p, keys, onDone }) {
  if (p.type === 'self') return <PartSelf p={p} onDone={onDone} />;
  if (isWidgetType(p.type)) { const W = REG.widgets[p.type]; return W ? <W q={p} onSubmit={onDone} /> : null; }
  if (p.type === 'choice') return <PartChoice p={p} onDone={onDone} />;
  return <PartFill p={p} keys={keys} onDone={onDone} />;
}
// 已答小问的简要显示
function PartDone({ p, v, ok, solution }) {
  const [open, setOpen] = useState(false);
  if (p.type === 'self') return (
    <div className={s.pdone}>
      {!solution && <span className={cx(s.pmark, ok ? s.pmarkOk : s.pmarkBad)}>{ok ? '✓' : '✗'}</span>}
      <div className={s.pbody}>
        {p.stem && <Rich inline text={p.stem} />}
        {(solution || open) ? <div className={s.psol}><Rich text={p.sol || ''} /></div> : <button type="button" className={s.link} onClick={() => setOpen(true)}>看解析</button>}
      </div>
    </div>
  );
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
          <div className={s.pans}>{p.type === 'choice' ? <Rich inline text={mine} /> : <span dangerouslySetInnerHTML={{ __html: valueHtml(mine) }} />}{!ok && <> → {p.type === 'choice' ? <Rich inline text={right} /> : <span dangerouslySetInnerHTML={{ __html: valueHtml(displayAnswer(p)) }} />}</>}</div>
        )}
      </div>
    </div>
  );
}

function StepsInner({ q, disabled, onSubmit, value, solution }) {
  const parts = q.parts || [];
  // 整道题所有填空小问答案用到的符号的并集（不暴露某一问的答案）
  const keys = useMemo(() => {
    const set = new Set(q.keys || []);
    for (const p of parts) if (!p.type || p.type === 'fill') itemKeys(p, set);
    return sortKeys(completeGroups(set));
  }, [parts]);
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
          <PartInput p={parts[idx]} keys={keys} onDone={commit} />
        </div>
      )}
    </div>
  );
}

export default keyed(StepsInner);
