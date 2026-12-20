'use client';
// 文言实词虚词：一组 = 到期复习（最多 12 个义项）+ 新义项（最多 6 个）。新义项先看卡片再马上认一遍；
// 复习每次换一个例句。错了的这组最后再来一次。
import { useEffect, useMemo, useState } from 'react';
import { useApp, logEvent } from '@/lib/store';
import { zhState, zhDay, dueSenses, nextNewSenses, recordSense, senseChoices, senseExample, NEW_SENSES, SENSES_PER_SET } from '@/lib/zh.mjs';
import { nowMs } from '@/lib/clock.mjs';
import { setChatCtx } from '@/lib/chatctx';
import { BottomBar, Progress } from '../ui';

function plan(st, W, extra) {
  const zh = st.zh || { w: {} }, now = nowMs();
  const day = zhDay(JSON.parse(JSON.stringify(st.zh || {})), now);
  const due = dueSenses(zh, now).slice(0, SENSES_PER_SET);
  const room = extra ? NEW_SENSES : Math.max(0, NEW_SENSES - day.nw);
  const news = nextNewSenses(zh, W, room);
  const rv = due.map(k => ({ t: 'quiz', k, n: zh.w[k]?.n || 0 }));
  const steps = [];
  while (rv.length || news.length) {
    for (let i = 0; i < 2 && rv.length; i++) steps.push(rv.shift());
    if (news.length) { const k = news.shift(); steps.push({ t: 'card', k }, { t: 'quiz', k, n: 0, first: true }); }
  }
  return steps;
}

// 例句里把这个字标出来（第 at 次出现）
function Mark({ s, w, at = 0 }) {
  let pos = -1;
  for (let j = 0; j <= at; j++) { pos = s.indexOf(w, pos + 1); if (pos < 0) break; }
  if (pos < 0) pos = s.indexOf(w);
  if (pos < 0) return <>{s}</>;
  return <>{s.slice(0, pos)}<b className="zh-dot">{w}</b>{s.slice(pos + w.length)}</>;
}

function Card({ W, k, onNext }) {
  const [wi, si] = k.split(':').map(Number), w = W[wi], s = w.s[si];
  return (
    <div className="zh-card">
      <div className="tag">{w.k === 'xu' ? '文言虚词' : '文言实词'} · 新义项</div>
      <div className="zh-char">{w.w}</div>
      <div className="zh-m">{s.m}</div>
      <div className="zh-exs">
        {s.ex.slice(0, 2).map((e, j) => <div key={j} className="zh-ex"><Mark s={e[0]} w={w.w} at={e[2]} /><div className="zh-src">{e[1]}</div></div>)}
      </div>
      {s.t && <div className="zh-trap">{s.t}</div>}
      <BottomBar><button type="button" className="btn" onClick={onNext}>记住了</button></BottomBar>
    </div>
  );
}

function Quiz({ W, k, n, onAnswer, onNext }) {
  const [wi, si] = k.split(':').map(Number), w = W[wi];
  const ex = useMemo(() => senseExample(W, k, n), [k, n]); // eslint-disable-line
  const { opts, right } = useMemo(() => senseChoices(W, k), [k]); // eslint-disable-line
  const [pick, setPick] = useState(null);
  const done = pick !== null, ok = pick === right;
  const choose = o => { if (done) return; setPick(o); onAnswer(o === right); if (o === right) setTimeout(() => onNext(true), 650); };
  return (
    <div className="q zh-q">
      <div className="tag">句中加点的字是什么意思</div>
      <div className="zh-sen"><Mark s={ex[0]} w={w.w} at={ex[2]} /></div>
      <div className="zh-src">{ex[1]}</div>
      <div className="opts">
        {opts.map(o => <button key={o} type="button" disabled={done} className={`opt ${done ? (o === right ? 'right' : o === pick ? 'wrong' : 'dim') : ''}`} onClick={() => choose(o)}>{o}</button>)}
      </div>
      {!done && <div className="links"><button type="button" className="link" onClick={() => choose('')}>不知道</button></div>}
      {done && !ok && w.s[si].t && <div className="zh-trap">{w.s[si].t}</div>}
      {done && !ok && <BottomBar><button type="button" className="btn" onClick={() => onNext(false)}>继续</button></BottomBar>}
    </div>
  );
}

export default function ZhWords({ W, extra, onDone }) {
  const { st, update } = useApp();
  const [steps, setSteps] = useState(() => plan(st, W, extra));
  const [i, setI] = useState(0);
  useEffect(() => { if (!steps.length) onDone(); }, []); // eslint-disable-line
  const cur = steps[i];
  useEffect(() => {
    if (!cur) return;
    const [wi, si] = cur.k.split(':').map(Number), w = W[wi];
    setChatCtx('q', { item: { id: 'zh-w' + cur.k, stem: `文言${w.k === 'xu' ? '虚' : '实'}词“${w.w}”，这个义项：${w.s[si].m}。例句：${w.s[si].ex.map(e => e[0] + '（' + e[1] + '）').join('；')}` }, title: '文言字词' });
    return () => setChatCtx('q', null);
  }, [cur?.k, cur?.t]); // eslint-disable-line
  if (!cur) return null;
  const next = (more = null) => {
    let s = steps;
    if (more) { s = [...steps, more]; setSteps(s); }
    if (i + 1 >= s.length) onDone(); else setI(i + 1);
  };
  const key = `${i}-${cur.t}-${cur.k}`;
  const prog = <Progress value={i / steps.length} />;
  if (cur.t === 'card') return <>{prog}<Card key={key} W={W} k={cur.k} onNext={() => { update(s => { const zh = zhState(s); recordSense(zh, cur.k, true, { now: nowMs(), first: true }); zh.w[cur.k].n = 0; zhDay(zh).nw++; }); next(); }} /></>;
  const record = ok => {
    if (cur.retry) return;
    update(s => { recordSense(zhState(s), cur.k, ok, { now: nowMs(), first: !!cur.first }); });
    logEvent({ zh: 1, w: cur.k, ok: ok ? 1 : 0 });
  };
  return <>{prog}<Quiz key={key} W={W} k={cur.k} n={cur.n} onAnswer={record} onNext={ok => next(ok ? null : { ...cur, retry: 1, n: cur.n + 1 })} /></>;
}
