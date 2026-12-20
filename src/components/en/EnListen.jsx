'use client';
// 听力：一屏一段。先看题，再听（第一节听一遍，第二节和其他材料可以再听），答完看对错和原文；
// 原文每一句点一下就重放那一句。做错的题按题型给一条听力方法（策略训练，见调研“英语·听力”）。
import { useEffect, useRef, useState } from 'react';
import { useApp, logEvent } from '@/lib/store';
import { enState, lookedUp, recordListen } from '@/lib/en.mjs';
import { loadEnItem } from '@/lib/enload';
import { asset } from '@/lib/base';
import { nowMs } from '@/lib/clock.mjs';
import { setChatCtx } from '@/lib/chatctx';
import { BottomBar, Loading, Progress } from '../ui';
import EnText from './EnText';

const L = i => String.fromCharCode(65 + i);
// 题型 → 一句方法
export const TIPS = {
  number: '数字题：边听边记下所有数字，留意 late、early、half 这类会改变数字的词。',
  next: '问“接下来做什么”：答案多在最后一两句。',
  place: '地点题：抓场景词（menu、ticket、platform），合起来判断，不是听到哪个地方就选哪个。',
  relation: '关系题：听称呼和说话的内容（boss、Mum、sir），合起来判断。',
  activity: '问“在做什么”：抓动词和场景词，合起来判断。',
  attitude: '态度题：听语气词和形容词，尤其是 but、actually 后面的话。',
  feeling: '感受题：听语气词和形容词，尤其是 but 后面的话。',
  reason: '原因题：留意 because、so、that’s why 前后的话。',
  gist: '主旨题：开头一两句通常就点明话题。',
  topic: '话题题：开头一两句通常就点明话题。',
  detail: '细节题：先看选项，听的时候对号入座；原话里出现的词不一定是答案，可能正是被否定的那个。',
  inference: '推断题：答案不会原话出现，要根据说的话推出来。',
  meaning: '词义题：听这个词后面的解释（that means、which is）。',
};
function weakTip(en) {
  // 听力里最常错、做过至少 3 道的题型
  const lt = en?.lt || {};
  let best = null;
  for (const [t, r] of Object.entries(lt)) if (r.n >= 3 && TIPS[t]) { const rate = r.ok / r.n; if (rate < 0.8 && (!best || rate < best.rate)) best = { t, rate }; }
  return best ? TIPS[best.t] : null;
}

export default function EnListen({ id, W, onDone }) {
  const { st, update } = useApp();
  const [u, setU] = useState(null);
  useEffect(() => { loadEnItem(id).then(setU).catch(() => onDone()); }, []); // eslint-disable-line
  const [pi, setPi] = useState(0);
  const [res, setRes] = useState([]); // 每题对错
  const [tip0] = useState(() => weakTip(st?.en));
  if (!u) return <Loading />;
  if (pi >= u.parts.length) {
    const ok = res.filter(r => r.ok).length;
    return (
      <div className="center">
        <div className={`mark ${ok === res.length ? 'ok' : ''}`}>{ok}/{res.length}</div>
        <div className="line">这段听力{ok === res.length ? '全对' : `错了 ${res.length - ok} 道`}</div>
        <BottomBar><button type="button" className="btn" onClick={onDone}>继续</button></BottomBar>
      </div>
    );
  }
  const total = u.parts.reduce((s, p) => s + p.qs.length, 0);
  const finishPart = r => {
    const all = [...res, ...r];
    setRes(all);
    if (pi === u.parts.length - 1) update(s => recordListen(enState(s), u, all, nowMs()));
    setPi(pi + 1);
    window.scrollTo(0, 0);
  };
  return <Part key={pi} u={u} part={u.parts[pi]} pi={pi} done={res.length} total={total} W={W} tip={pi === 0 ? tip0 : null} first={!st?.en?.kd?.lis} onFinish={finishPart} />;
}

function Part({ u, part, pi, done: doneQs, total, W, tip, first, onFinish }) {
  const { update } = useApp();
  const audio = useRef(null);
  const modeRef = useRef('idle'), playsRef = useRef(0), checkedRef = useRef(false);
  const stopAt = useRef(null);
  const [state, setState] = useState('idle'); // idle | play | line
  const [plays, setPlays] = useState(0);
  const [t, setT] = useState(0);
  const [dur, setDur] = useState(part.dur || 0);
  const [picks, setPicks] = useState({});
  const [checked, setChecked] = useState(false);
  const [lineOn, setLineOn] = useState(-1);
  const [err, setErr] = useState(false);
  useEffect(() => {
    const a = new Audio(asset(part.a));
    a.preload = 'auto';
    const tu = () => {
      setT(a.currentTime);
      if (stopAt.current != null && a.currentTime >= stopAt.current) { a.pause(); stopAt.current = null; modeRef.current = 'idle'; setState('idle'); setLineOn(-1); }
    };
    // 第二节和真高考一样连放两遍：第一遍放完停 3 秒自动放第二遍
    const end = () => {
      const wasPlay = modeRef.current === 'play';
      modeRef.current = 'idle'; setState('idle'); setLineOn(-1); stopAt.current = null;
      if (!wasPlay) return;
      playsRef.current += 1; setPlays(playsRef.current);
      if (u.fmt === 'gk2' && playsRef.current === 1 && !checkedRef.current) { modeRef.current = 'gap'; setState('gap'); setTimeout(() => { if (modeRef.current === 'gap' && !checkedRef.current && audio.current) { audio.current.currentTime = 0; audio.current.play().then(() => { modeRef.current = 'play'; setState('play'); }).catch(() => { modeRef.current = 'idle'; setState('idle'); }); } }, 3000); }
    };
    a.addEventListener('timeupdate', tu);
    a.addEventListener('ended', end);
    a.addEventListener('loadedmetadata', () => { if (isFinite(a.duration)) setDur(a.duration); });
    a.addEventListener('error', () => setErr(true));
    audio.current = a;
    return () => { a.pause(); a.removeEventListener('timeupdate', tu); a.removeEventListener('ended', end); a.src = ''; };
  }, [part.a]); // eslint-disable-line
  const left = checked ? 99 : part.rep - plays; // 答完以后随便听
  const play = () => {
    const a = audio.current; if (!a || state === 'play' || state === 'gap' || left <= 0) return;
    stopAt.current = null; setLineOn(-1);
    try { a.currentTime = 0; } catch { /* 还没载入，从头放 */ }
    a.play().then(() => { modeRef.current = 'play'; setState('play'); }).catch(() => setErr(true));
    logEvent({ en: 1, lis: u.id, play: plays + 1 });
  };
  const playLine = (i) => {
    const a = audio.current; if (!a) return;
    const [t0, t1] = part.lines[i].t;
    a.pause();
    try { a.currentTime = Math.max(0, t0 - 0.05); } catch { return; }
    stopAt.current = t1 + 0.15; setLineOn(i);
    a.play().then(() => { modeRef.current = 'line'; setState('line'); }).catch(() => setErr(true));
  };
  const heard = plays > 0 || state === 'play';
  const allPicked = part.qs.every(q => picks[q.n] != null);
  const check = () => {
    if (state === 'play' || state === 'gap') { audio.current?.pause(); modeRef.current = 'idle'; setState('idle'); }
    checkedRef.current = true;
    setChecked(true);
    for (const q of part.qs) logEvent({ en: 1, it: u.id, n: q.n, ok: L(picks[q.n]) === q.ans ? 1 : 0 });
  };
  const next = () => {
    audio.current?.pause();
    onFinish(part.qs.map(q => ({ n: q.n, t: q.t, ok: L(picks[q.n]) === q.ans })));
  };
  const look = id => update(s => lookedUp(enState(s), id));
  const gk = u.fmt === 'gk1' || u.fmt === 'gk2';
  const head = u.fmt === 'gk1' ? `${u.src} · 第一节 第 ${pi + 1} 段（听一遍）` : gk ? `${u.src} · ${u.title}（听两遍）` : `${u.src} · 听力`;
  const wrongTypes = checked ? [...new Set(part.qs.filter(q => L(picks[q.n]) !== q.ans).map(q => q.t).filter(x => TIPS[x]))] : [];
  return (
    <div className="q en-q en-lis">
      <Progress value={(doneQs + (checked ? part.qs.length : 0)) / total} />
      <ChatQ u={u} part={part} picks={picks} checked={checked} />
      <div className="tag">{head}</div>
      {!gk && u.title && <div className="en-title small">{u.title}</div>}
      {!checked && (first && pi === 0 ? <div className="line en-tip">先看题，猜猜会听到什么，再点播放</div> : tip ? <div className="line en-tip">{tip}</div> : null)}
      <div className="en-player">
        <button type="button" className={`en-play ${state === 'play' ? 'on' : ''}`} disabled={state === 'play' || state === 'gap' || left <= 0 || err} onClick={play} aria-label="播放">
          {state === 'play' ? <span className="bars"><i /><i /><i /></span> : <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>}
        </button>
        <div className="en-pbar">
          <div className="en-pbar-t"><i style={{ width: `${dur ? Math.min(100, (state === 'play' ? t : (plays ? dur : 0)) / dur * 100) : 0}%` }} /></div>
          <div className="en-pbar-l">{err ? '音频没载入，请检查网络' : state === 'play' ? (plays ? `正在放第 ${plays + 1} 遍` : '正在播放') : state === 'gap' ? '马上放第二遍' : checked ? '可以再听全文' : left > 0 ? (plays ? `还能再听 ${left} 遍` : '点播放开始听') : '已经听完'}</div>
        </div>
      </div>
      {part.qs.map(q => {
        const right = q.opts.findIndex((_, i) => L(i) === q.ans), pick = picks[q.n];
        return (
          <div key={q.n} className="en-lq">
            <div className="stem en-stem">{part.qs.length > 1 || u.parts.length > 1 ? `${q.n}. ` : ''}{q.stem}</div>
            <div className="opts">
              {q.opts.map((o, i) => (
                <button key={i} type="button" disabled={checked || !heard}
                  className={`opt ${checked ? (i === right ? 'right' : i === pick ? 'wrong' : 'dim') : pick === i ? 'sel' : ''}`}
                  onClick={() => setPicks(p => ({ ...p, [q.n]: i }))}>
                  <span className="opt-l">{L(i)}</span><span>{o}</span>
                </button>
              ))}
            </div>
            {checked && pick !== right && q.exp && <div className="en-lexp">答案 {q.ans}。{q.exp}</div>}
          </div>
        );
      })}
      {checked && wrongTypes.map(x => <div key={x} className="en-goal">{TIPS[x]}</div>)}
      {checked && (
        <div className="en-script">
          <div className="tag">原文（点一句重听）</div>
          {part.lines.map((ln, i) => (
            <div key={i} className={`en-sline ${lineOn === i ? 'on' : ''}`}>
              <button type="button" className="en-sbtn" onClick={() => playLine(i)} aria-label="重听这一句">
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>
              </button>
              <div className="en-stext">{ln.sp ? <b>{ln.sp === 'M' ? '男' : ln.sp === 'W' ? '女' : ln.sp}: </b> : null}<EnText text={ln.en} lx={u.lx} W={W} onLookup={look} small /></div>
            </div>
          ))}
          {u.url && <div className="en-src">材料来自 {u.src.startsWith('VOA') ? 'VOA Learning English（美国之音，公有领域）' : u.src}</div>}
        </div>
      )}
      <BottomBar>
        {checked
          ? <button type="button" className="btn" onClick={next}>继续</button>
          : <button type="button" className="btn" disabled={!allPicked || plays < 1} onClick={check}>{plays < 1 ? (heard ? (allPicked ? '听完再看对错' : '边听边选') : '先听') : allPicked ? '看对错' : '选好答案'}</button>}
      </BottomBar>
    </div>
  );
}

// 聊天机器人看得到这道题；答完才给原文，免得提前看到
function ChatQ({ u, part, picks, checked }) {
  useEffect(() => {
    const q = part.qs[0];
    setChatCtx('q', {
      item: { id: `${u.id}-${q.n}`, stem: `【听力】${checked ? `【原文】${part.lines.map(l => (l.sp ? l.sp + ': ' : '') + l.en).join('\n')}\n` : ''}【题】${part.qs.map(x => `${x.n}. ${x.stem} ${x.opts.map((o, i) => `${L(i)}. ${o}`).join(' ')}`).join('\n')}`, choices: q.opts, type: 'choice', answer: checked ? q.ans : undefined, explain: checked ? q.exp : undefined, src: u.src },
      title: '英语听力', answered: checked, ok: checked && part.qs.every(x => L(picks[x.n]) === x.ans),
    });
    return () => setChatCtx('q', null);
  }, [u, part, picks, checked]);
  return null;
}
