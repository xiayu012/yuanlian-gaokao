'use client';
// 背单词：一组 = 到期复习（最多 12 个）+ 新词（最多 5 个）。新词先看卡片再马上认一遍；
// 复习前两轮认中文意思，之后看中文、听读音拼出来。错了的这组最后再来一次。
import { useEffect, useMemo, useState } from 'react';
import { useApp, logEvent } from '@/lib/store';
import { enState, enDay, dueWords, learnWord, recordWord, reviewMode, meaningChoices, normSpell, NEW_PER_SET, NEW_PER_DAY, REVIEWS_PER_SET } from '@/lib/en.mjs';
import { nowMs } from '@/lib/clock.mjs';
import { setChatCtx } from '@/lib/chatctx';
import { BottomBar, Progress } from '../ui';
import { Say } from './Say';
import Letters from './Letters';

function plan(st, nWords, extra) {
  const en = st.en, now = nowMs(), day = enDay(JSON.parse(JSON.stringify(en)), now);
  const due = dueWords(en, now).slice(0, REVIEWS_PER_SET);
  const room = extra ? NEW_PER_SET : Math.min(NEW_PER_SET, Math.max(0, NEW_PER_DAY - day.nw));
  const news = [];
  for (const w of en.q) { if (news.length >= room) break; if (!en.w[w] && !news.includes(w)) news.push(w); }
  for (let w = en.start; w < nWords && news.length < room; w++) if (!en.w[w] && !news.includes(w)) news.push(w);
  const steps = [];
  const rv = due.map(w => ({ t: reviewMode(en.w[w]), w }));
  // 复习和新词穿插：两道复习、一个新词
  while (rv.length || news.length) {
    for (let i = 0; i < 2 && rv.length; i++) steps.push(rv.shift());
    if (news.length) { const w = news.shift(); steps.push({ t: 'card', w }, { t: 'mean', w, first: true }); }
  }
  return steps;
}

export default function EnWords({ W, ex, extra, onDone }) {
  const { st, update } = useApp();
  const [steps, setSteps] = useState(() => plan(st, W.length, extra));
  const [i, setI] = useState(0);
  useEffect(() => { if (!steps.length) onDone(); }, []); // eslint-disable-line
  const cur = steps[i];
  const next = (more = null) => {
    let s = steps;
    if (more) { s = [...steps, more]; setSteps(s); }
    if (i + 1 >= s.length) onDone(); else setI(i + 1);
  };
  useEffect(() => {
    if (!cur) return;
    const w = W[cur.w];
    setChatCtx('q', { item: { id: 'en-w' + cur.w, stem: `英语单词 ${w[0]}（${w[1]}）：${w[2]}` }, title: '背单词' });
    return () => setChatCtx('q', null);
  }, [cur?.w, cur?.t]); // eslint-disable-line
  if (!cur) return null;
  const k = `${i}-${cur.t}-${cur.w}`;
  const prog = <Progress value={i / steps.length} />;
  if (cur.t === 'card') return <>{prog}<Card key={k} w={cur.w} W={W} ex={ex} onNext={() => { update(s => { const en = enState(s); learnWord(en, cur.w, nowMs()); enDay(en).nw++; }); next(); }} /></>;
  const record = ok => {
    if (cur.retry) return;
    update(s => { recordWord(enState(s), cur.w, ok, { now: nowMs(), first: !!cur.first }); });
    logEvent({ en: 1, w: cur.w, ok: ok ? 1 : 0, m: cur.t });
  };
  if (cur.t === 'mean') return <>{prog}<Mean key={k} w={cur.w} W={W} onAnswer={record} onNext={ok => next(ok ? null : { t: 'mean', w: cur.w, retry: 1 })} /></>;
  return <>{prog}<Spell key={k} w={cur.w} W={W} onAnswer={record} onNext={ok => next(ok ? null : { t: 'spell', w: cur.w, retry: 1 })} /></>;
}

// 新词卡片：词、读音、意思、真题里的原句
function Card({ w, W, ex, onNext }) {
  const [word, ph, zh] = W[w];
  const e = ex?.[w];
  return (
    <div className="en-card">
      <div className="tag">新词</div>
      <div className="en-word">{word} <Say text={word} auto /></div>
      {ph && <div className="en-ph">/{ph}/</div>}
      <div className="en-zh">{zh}</div>
      {e && <div className="en-exs"><Sentence s={e[0]} word={word} /><div className="en-src">{e[1]}</div></div>}
      <BottomBar><button type="button" className="btn" onClick={onNext}>记住了</button></BottomBar>
    </div>
  );
}
function Sentence({ s, word }) {
  const re = new RegExp(`\\b(${word.replace(/[^a-z]/gi, '')}\\w*)`, 'i');
  const m = s.match(re);
  if (!m) return <div className="en-sen">{s} <Say text={s} /></div>;
  return <div className="en-sen">{s.slice(0, m.index)}<b>{m[1]}</b>{s.slice(m.index + m[1].length)} <Say text={s} /></div>;
}

// 认意思：四选一，可以点“不认识”
function Mean({ w, W, onAnswer, onNext }) {
  const opts = useMemo(() => meaningChoices(W, w), [w]); // eslint-disable-line
  const [pick, setPick] = useState(null);
  const done = pick !== null;
  const ok = pick === w;
  const choose = j => {
    if (done) return;
    setPick(j); onAnswer(j === w);
    if (j === w) setTimeout(() => onNext(true), 550);
  };
  return (
    <div className="q en-q">
      <div className="en-word">{W[w][0]} <Say text={W[w][0]} auto /></div>
      {done && !ok && W[w][1] && <div className="en-ph">/{W[w][1]}/</div>}
      <div className="opts">
        {opts.map(j => (
          <button key={j} type="button" disabled={done} className={`opt ${done ? (j === w ? 'right' : j === pick ? 'wrong' : 'dim') : ''}`} onClick={() => choose(j)}>{W[j][2]}</button>
        ))}
      </div>
      {!done && <div className="links"><button type="button" className="link" onClick={() => choose(-1)}>不认识</button></div>}
      {done && !ok && <BottomBar><button type="button" className="btn" onClick={() => onNext(false)}>继续</button></BottomBar>}
    </div>
  );
}

// 拼写：看中文、听读音，用字母键盘拼出来
function Spell({ w, W, onAnswer, onNext }) {
  const word = W[w][0], alts = W[w][5] || [];
  const [v, setV] = useState('');
  const [res, setRes] = useState(null);
  const [open, setOpen] = useState(true);
  const submit = () => {
    if (res || !v.trim()) return;
    const ok = [word, ...alts].some(x => normSpell(x) === normSpell(v));
    setRes(ok ? 'ok' : 'no'); setOpen(false); onAnswer(ok);
    if (ok) setTimeout(() => onNext(true), 700);
  };
  return (
    <div className="q en-q">
      <div className="tag">拼出这个词（首字母已给）</div>
      <div className="en-zh big">{W[w][2]} <Say text={word} auto /></div>
      <button type="button" className={`en-input ${res || ''}`} onClick={() => !res && setOpen(true)}>
        {v || <span className="ph">{word[0] + ' ' + '_ '.repeat(Math.min(word.length - 1, 13)).trim()}</span>}{!res && open && <span className="caret" />}
      </button>
      {res === 'no' && <div className="fb no"><div className="fb-ans">{word}</div>{W[w][1] && <div className="en-ph">/{W[w][1]}/</div>}</div>}
      {res === 'no' && <BottomBar><button type="button" className="btn" onClick={() => onNext(false)}>继续</button></BottomBar>}
      {!res && !open && <BottomBar><button type="button" className="btn" disabled={!v.trim()} onClick={submit}>确定</button></BottomBar>}
      <Letters open={open && !res} space={word.includes(' ')} onKey={c => setV(x => (x + c).slice(0, 40))} onBack={() => setV(x => x.slice(0, -1))} onOk={submit} onClose={() => setOpen(false)} />
    </div>
  );
}
