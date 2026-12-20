'use client';
// 阅读：先读文章（不认识的词点一下看意思），再一题一屏做真题。题目页随时能翻回原文。
// 单项选择（mcq）一组几道，也走这里，没有文章。
import { useEffect, useState } from 'react';
import { useApp, logEvent } from '@/lib/store';
import { enState, lookedUp, recordItem, KIND_NAMES } from '@/lib/en.mjs';
import { loadEnItem } from '@/lib/enload';
import { nowMs } from '@/lib/clock.mjs';
import { setChatCtx } from '@/lib/chatctx';
import { BottomBar, Loading, Progress } from '../ui';
import EnText from './EnText';
import { asset } from '@/lib/base';

// 短文配了录音：边听边读（低年级读不熟时有用）
function ReadAloud({ src }) {
  const [a] = useState(() => (typeof Audio !== 'undefined' ? new Audio(asset(src)) : null));
  const [on, setOn] = useState(false);
  useEffect(() => { if (!a) return; const e = () => setOn(false); a.addEventListener('ended', e); return () => { a.pause(); a.removeEventListener('ended', e); }; }, [a]);
  if (!a) return null;
  const tog = () => { if (on) { a.pause(); setOn(false); } else { a.currentTime = 0; a.play().then(() => setOn(true)).catch(() => {}); } };
  return <button type="button" className="link en-back" onClick={tog}>{on ? '停下' : '听一遍'}</button>;
}

const L = i => String.fromCharCode(65 + i);

export default function EnRead({ ids, W, onDone }) {
  const { update } = useApp();
  const [items, setItems] = useState(null);
  useEffect(() => { Promise.all(ids.map(loadEnItem)).then(setItems).catch(() => onDone()); }, []); // eslint-disable-line
  const [phase, setPhase] = useState('read');
  const [qi, setQi] = useState(0);
  const [pick, setPick] = useState(null);
  const [res, setRes] = useState([]);
  const [showText, setShowText] = useState(false);
  if (!items) return <Loading />;
  // 所有题拉平：[{item, q}]
  const qs = items.flatMap(it => it.qs.map(q => ({ it, q })));
  const isMcq = items[0].kind === 'mcq';
  const it0 = items[0];
  const look = id => update(s => lookedUp(enState(s), id));
  if (phase === 'read' && !isMcq) return (
    <div className="en-read">
      <div className="tag">{it0.src} · {it0.kind === 'ext' ? '阅读' : '阅读理解'}</div>
      {it0.title && <div className="en-title">{it0.title}</div>}
      {it0.a && <ReadAloud src={it0.a} />}
      <EnText text={it0.text} lx={it0.lx} W={W} onLookup={look} />
      <div className="line en-tip">不认识的词点一下</div>
      <BottomBar><button type="button" className="btn" onClick={() => setPhase('q')}>读完了，做题</button></BottomBar>
    </div>
  );
  if (phase === 'end') {
    const ok = res.filter(Boolean).length;
    return (
      <div className="center">
        <div className={`mark ${ok === res.length ? 'ok' : ''}`}>{ok}/{res.length}</div>
        <div className="line">{isMcq ? '单项选择' : '这篇阅读'}{ok === res.length ? '全对' : `错了 ${res.length - ok} 道`}</div>
        <BottomBar><button type="button" className="btn" onClick={onDone}>继续</button></BottomBar>
      </div>
    );
  }
  const { it, q } = qs[qi];
  const done = pick !== null;
  const right = q.opts.findIndex((_, i) => L(i) === q.ans);
  const choose = i => {
    if (done) return;
    setPick(i); setShowText(false); // 收起原文，看得见对错
    window.scrollTo({ top: 0, behavior: 'smooth' });
    const ok = i === right;
    const r = [...res, ok]; setRes(r);
    logEvent({ en: 1, it: it.id, n: q.n, ok: ok ? 1 : 0 });
    if (qi === qs.length - 1) {
      // 一篇（或一组）做完：记成绩
      update(s => {
        const en = enState(s);
        let k = 0;
        for (const x of items) { const m = x.qs.length; recordItem(en, x, r.slice(k, k + m).map((ok2, j) => ({ n: x.qs[j].n, ok: ok2 })), nowMs()); k += m; }
      });
    }
  };
  const nextQ = () => { setPick(null); setShowText(false); if (qi + 1 >= qs.length) setPhase('end'); else setQi(qi + 1); };
  return (
    <div className="q en-q" key={qi}>
      <Progress value={qi / qs.length} />
      <ChatQ it={it} q={q} pick={pick} />
      <div className="tag">{it.src} · {KIND_NAMES[it.kind]}</div>
      {!isMcq && <button type="button" className="link en-back" onClick={() => setShowText(x => !x)}>{showText ? '收起原文' : '看原文'}</button>}
      {showText && <div className="en-mini"><EnText text={it.text} lx={it.lx} W={W} onLookup={look} small /></div>}
      <div className="stem en-stem">{q.stem}</div>
      <div className="opts">
        {q.opts.map((o, i) => (
          <button key={i} type="button" disabled={done} className={`opt ${done ? (i === right ? 'right' : i === pick ? 'wrong' : 'dim') : ''}`} onClick={() => choose(i)}>
            <span className="opt-l">{L(i)}</span><span>{o}</span>
          </button>
        ))}
      </div>
      {done && (
        <div className={`fb ${pick === right ? 'ok' : 'no'}`}>
          {pick !== right && <div className="fb-ans">答案 {q.ans}</div>}
          {q.exp && pick !== right && <div className="fb-exp">{q.exp}</div>}
        </div>
      )}
      {done && <BottomBar><button type="button" className="btn" onClick={nextQ}>继续</button></BottomBar>}
    </div>
  );
}

// 聊天机器人看得到这道题
function ChatQ({ it, q, pick }) {
  useEffect(() => {
    setChatCtx('q', {
      item: { id: `${it.id}-${q.n}`, stem: `${it.text ? `【原文】${it.text.slice(0, 3000)}\n【题】` : ''}${q.n}. ${q.stem}`, choices: q.opts, type: 'choice', answer: q.ans, explain: q.exp, src: it.src },
      title: KIND_NAMES[it.kind], answered: pick !== null, ok: pick !== null && String.fromCharCode(65 + pick) === q.ans,
    });
    return () => setChatCtx('q', null);
  }, [it, q, pick]);
  return null;
}
