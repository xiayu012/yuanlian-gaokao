'use client';
// 阅读积累：现代文一篇，或整本书的一章。先读，读完做两三道选择题确认读懂，记下读了多少字。
import { useEffect, useState } from 'react';
import { useApp, logEvent } from '@/lib/store';
import { zhState, rdState, recordText, recordChapter, skipBook } from '@/lib/zh.mjs';
import { loadZhText, loadZhChapter } from '@/lib/zhload';
import { nowMs } from '@/lib/clock.mjs';
import { setChatCtx } from '@/lib/chatctx';
import { BottomBar, Loading, Progress } from '../ui';
import { Mcq } from './ZhReal';

const KIND = { sw: '散文', xs: '小说', yl: '论述', xx: '说明', sh: '诗' };
const L = i => String.fromCharCode(65 + i);
const toQ = q => ({ type: 'mcq', stem: q.q, opts: q.o, ans: q.a, exp: q.why, score: 1 });
const wan = n => (n >= 10000 ? `${(n / 10000).toFixed(n >= 100000 ? 0 : 1)} 万` : `${n}`);

function Text({ paras }) {
  return <div className="zh-text wen rd">{paras.map((s, j) => <p key={j}>{s}</p>)}</div>;
}

export default function ZhRead({ task, B, onDone }) {
  const { st, update } = useApp();
  const isBook = task.kind === 'zhbook';
  const book = isBook ? B?.find(b => b.id === task.b) : null;
  const [it, setIt] = useState(null);
  const [i, setI] = useState(-1); // -1 读
  const [sum, setSum] = useState({ got: 0, tot: 0 });
  const [look, setLook] = useState(false);
  useEffect(() => {
    (isBook ? loadZhChapter(task.b, task.n) : loadZhText(task.id)).then(setIt).catch(() => onDone());
  }, []); // eslint-disable-line
  const qs = it ? it.qs.map(toQ) : [];
  const q = i >= 0 ? qs[i] : null;
  useEffect(() => {
    if (!it) return;
    const title = isBook ? `《${book?.t}》${it.t}` : `《${it.t}》${it.a}`;
    setChatCtx('q', {
      item: { id: (isBook ? `${task.b}${task.n}` : it.id) + (q ? '-' + i : ''), stem: `【阅读】${title}\n${(it.paras || []).join('\n').slice(0, 3000)}${q ? `\n【题目】${q.stem}` : ''}`, choices: q?.opts, type: 'choice', answer: q ? L(q.ans) : undefined, explain: q?.exp },
      title: '阅读',
    });
    return () => setChatCtx('q', null);
  }, [it, i]); // eslint-disable-line
  if (!it) return <Loading />;
  const n = isBook ? it.len || 0 : it.n || 0;
  const finish = s => update(x => {
    const rd = rdState(zhState(x), x.grade);
    if (isBook) recordChapter(rd, book || { id: task.b }, task.n, s.got, s.tot, n, nowMs());
    else recordText(rd, { id: it.id, n, g: it.g }, s.got, s.tot, nowMs());
  });
  const head = isBook
    ? <div className="tag">《{book?.t}》 · {task.n} / {book?.ch.length}</div>
    : <div className="tag">现代文阅读 · {KIND[it.g] || ''}</div>;
  const paper = isBook && !it.paras;
  if (i === -1) return (
    <div className="zh-real">
      {head}
      <div className="zh-title">{isBook ? it.t : it.t}</div>
      <div className="zh-au">{isBook ? book?.a : it.a}</div>
      {isBook && task.n === 1 && book?.intro && <div className="zh-guide">{book.intro}</div>}
      {it.guide && <div className="zh-guide">{it.guide}</div>}
      {paper ? (
        <div className="zh-paper">这本书还在版权保护期内，这里不能放原文。请读纸书或正版电子书里的《{it.t}》这一篇，读完回来做题。</div>
      ) : <Text paras={it.paras} />}
      {!paper && it.notes?.length > 0 && <div className="zh-notes rd">{it.notes.map((x, j) => <div key={j}>{x}</div>)}</div>}
      {!paper && <div className="zh-src">{it.own ? '愿联编写' : isBook ? '公版文本' : '公版文本'}</div>}
      <BottomBar>
        <button type="button" className="btn" onClick={() => { setI(0); window.scrollTo(0, 0); }}>读完了，做题</button>
        {paper && task.n === 1 && (
          <button type="button" className="link zh-skip" onClick={() => { update(x => skipBook(rdState(zhState(x), x.grade), task.b)); onDone(); }}>我手边没有这本书</button>
        )}
      </BottomBar>
    </div>
  );
  if (i >= qs.length) {
    const total = (st?.zh?.rd?.ch) || 0;
    return (
      <div className="center">
        <div className="en-score"><b>{sum.got}</b>/{sum.tot}<span>{n ? `这次读了 ${wan(n)} 字，一共读了 ${wan(total)} 字` : ''}</span></div>
        <div className="ask">{sum.got === sum.tot ? '都读懂了' : `错了 ${sum.tot - sum.got} 题`}</div>
        <BottomBar><button type="button" className="btn" onClick={onDone}>继续</button></BottomBar>
      </div>
    );
  }
  const done = (got, tot) => {
    const s = { got: sum.got + got, tot: sum.tot + tot }; setSum(s);
    logEvent({ zh: 1, rd: isBook ? `${task.b}:${task.n}` : it.id, q: i, got, tot });
    if (i + 1 >= qs.length) finish(s);
    setI(i + 1); setLook(false); window.scrollTo(0, 0);
  };
  return (
    <div className="zh-real">
      <Progress value={i / qs.length} />
      {head}
      {!paper && <button type="button" className="link inline zh-look" onClick={() => setLook(x => !x)}>{look ? '收起原文' : '看原文'}</button>}
      {look && <div className="zh-pass small">{it.paras.map((s, j) => <p key={j}>{s}</p>)}</div>}
      <Mcq key={i} q={q} onDone={done} />
    </div>
  );
}
