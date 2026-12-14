'use client';
import { useEffect, useRef, useState } from 'react';
import Rich from './Rich';
import { useApp, loadUnit, logEvent } from '@/lib/store';
import { pickItem, markSeen, recordAnswer, MASTERED_AT } from '@/lib/engine.mjs';
import { genFromTemplate } from '@/lib/templates.mjs';
import { checkAnswer, displayAnswer } from '@/lib/check.mjs';

// 出一道题（题库题或模板现生成的新题）
export async function makeItem(st, pid, mode) {
  const unitId = pid.replace(/p\d+$/, '');
  const ud = await loadUnit(unitId);
  const it = pickItem(st, ud, pid, { mode });
  const p = ud.points.find(x => x.id === pid);
  if (it.kind === 't') {
    const t = p.templates.find(x => x.id === it.id);
    const g = genFromTemplate(t);
    return { ...g, type: 'fill', id: it.id, pid, gen: true };
  }
  return { ...p.questions.find(q => q.id === it.id), pid };
}
const guessOf = item => (item.type === 'choice' ? 1 / item.choices.length : 0.05);

export function Question({ item, onAnswer, disabled }) {
  const [val, setVal] = useState('');
  const [sel, setSel] = useState(null);
  const [res, setRes] = useState(null);
  const inp = useRef(null);
  useEffect(() => { setVal(''); setSel(null); setRes(null); setTimeout(() => inp.current?.focus(), 50); }, [item]);
  const submit = (v) => {
    if (res || disabled) return;
    const input = item.type === 'choice' ? v : val;
    if (item.type !== 'choice' && !String(input).trim()) return;
    const ok = checkAnswer(item, input);
    setRes(ok ? 'ok' : 'no');
    onAnswer(ok, input);
  };
  const ins = s => { setVal(v => v + s); inp.current?.focus(); };
  const hint = { set: '几个答案用逗号隔开，顺序随意', tuple: '几个空按顺序填，用逗号隔开', expr: '含字母的式子，如 2x+1、x^2-1' }[item.answerKind];
  return (
    <div>
      <div className="q-stem"><Rich text={item.stem} /></div>
      {item.svg && <div className="diagram" dangerouslySetInnerHTML={{ __html: item.svg }} />}
      {item.type === 'choice' ? (
        <div className="choices">
          {item.choices.map((c, i) => {
            const cls = res ? (i === item.answer ? 'right' : i === sel ? 'wrong' : '') : sel === i ? 'sel' : '';
            return <button key={i} className={`choice ${cls}`} disabled={!!res} onClick={() => { setSel(i); submit(i); }}>
              <b>{String.fromCharCode(65 + i)}.</b> <Rich inline text={c} />
            </button>;
          })}
        </div>
      ) : (
        <>
          <div className="ans">
            <input ref={inp} value={val} onChange={e => setVal(e.target.value)} disabled={!!res} placeholder="填答案" inputMode="text"
              onKeyDown={e => { if (e.key === 'Enter') submit(); }} />
            <button className="btn" onClick={() => submit()} disabled={!!res}>交</button>
          </div>
          {!res && <div className="keys">{['√', 'π', '/', '^', '-', ','].map(k => <button key={k} onClick={() => ins(k === '√' ? '√(' : k)}>{k}</button>)}</div>}
          {hint && !res && <div className="small mute" style={{ marginTop: 6 }}>{hint}</div>}
        </>
      )}
      {res && (
        <div className={`fb ${res}`}>
          {res === 'ok' ? <b>对了！</b> : <b>不对。正确答案：<Rich inline text={item.type === 'choice' ? `${displayAnswer(item)}. ${item.choices[item.answer]}` : '$' + displayAnswer(item) + '$'} /></b>}
          {item.explain && <div style={{ marginTop: 6 }}><Rich text={item.explain} /></div>}
        </div>
      )}
    </div>
  );
}

// 一个知识点的连续练习：直到掌握（或复习/挑战模式答一题）
export default function Practice({ pid, mode = 'learn', onDone, onResult, resourceShown }) {
  const { st, update } = useApp();
  const [item, setItem] = useState(null);
  const [answered, setAnswered] = useState(false);
  const [count, setCount] = useState(0);
  const [done, setDone] = useState(false);
  const stRef = useRef(st); stRef.current = st;
  useEffect(() => { let on = true; setDone(false); setCount(0); makeItem(stRef.current, pid, mode).then(i => on && setItem(i)); return () => { on = false; }; }, [pid, mode]);
  if (!item) return <div className="mute">出题中…</div>;
  const r = st.pts[pid];
  const onAnswer = (ok) => {
    setAnswered(true); setCount(c => c + 1);
    let after;
    update(s => {
      markSeen(s, pid, item.id);
      after = recordAnswer(s, pid, ok, { mode: mode === 'challenge' ? 'learn' : mode, guess: guessOf(item) });
      if (mode === 'challenge') { s.pts[pid].ch = Date.now(); }
    });
    onResult?.(ok);
    logEvent({ k: 'ans', pid, q: item.id, ok: ok ? 1 : 0, m: mode, gen: item.gen ? 1 : 0, res: resourceShown || null, d: item.difficulty || 0 });
    if (mode === 'learn' && after?.s === 'mastered' && r?.s !== 'mastered') setDone(true);
    if (mode !== 'learn') setDone(true);
  };
  const next = async () => { setAnswered(false); setItem(await makeItem(stRef.current, pid, mode)); };
  const pL = r?.pL ?? 0;
  return (
    <div>
      <Question item={item} onAnswer={onAnswer} />
      {mode === 'learn' && (
        <div className="meter"><span>掌握度</span><div className="bar"><i style={{ width: `${Math.round(Math.min(1, pL / MASTERED_AT) * 100)}%` }} /></div><span>{r?.s === 'mastered' ? '已掌握' : `${Math.round(Math.min(1, pL / MASTERED_AT) * 100)}%`}</span></div>
      )}
      {answered && (
        <div style={{ marginTop: 12 }}>
          {done ? <button className="btn" onClick={() => onDone?.()}>{mode === 'learn' ? '学会了，下一课 →' : '下一题 →'}</button>
            : <button className="btn" onClick={next}>下一题 →</button>}
          {mode === 'learn' && !done && r?.s === 'mastered' && <button className="btn ghost" style={{ marginLeft: 8 }} onClick={() => onDone?.()}>去下一课</button>}
        </div>
      )}
      {mode === 'learn' && count >= 8 && !done && pL < 0.5 && (
        <div className="small mute" style={{ marginTop: 10 }}>这一课有点难。可以回到上面再看看讲解和视频，或者换一个视频看看。</div>
      )}
    </div>
  );
}
