'use client';
// 高考语文真题一组：先读材料，再一题一题做。选择题、默写自动判；翻译和简答写完对照参考答案，
// 按得分点自己勾（高考就是按点给分），算出得分。
import { useEffect, useState } from 'react';
import { useApp, logEvent } from '@/lib/store';
import { zhState, recordReal, qScore, checkRecite, diffChars, KIND_NAMES, TIPS } from '@/lib/zh.mjs';
import { loadZhItem } from '@/lib/zhload';
import { nowMs } from '@/lib/clock.mjs';
import { setChatCtx } from '@/lib/chatctx';
import { BottomBar, Loading, Progress } from '../ui';

const L = i => String.fromCharCode(65 + i);
const SELF = new Set(['tr', 'sa']);

function Passage({ it, open = true }) {
  if (!it.text) return null;
  return (
    <div className={`zh-pass ${open ? '' : 'small'}`}>
      {it.text.split('\n').filter(Boolean).map((s, j) => <p key={j}>{s}</p>)}
      {it.src && <div className="zh-src">{it.src}</div>}
      {it.notes?.length > 0 && <div className="zh-notes">{it.notes.map((x, j) => <div key={j}>{x}</div>)}</div>}
    </div>
  );
}

// 选择题（有的旧卷选两项）
export function Mcq({ q, onDone }) {
  const multi = Array.isArray(q.ans), need = multi ? q.ans.length : 1;
  const [sel, setSel] = useState([]);
  const [done, setDone] = useState(false);
  const right = multi ? q.ans : [q.ans];
  const ok = done && sel.length === right.length && sel.every(x => right.includes(x));
  const pick = j => {
    if (done) return;
    if (!multi) { setSel([j]); setDone(true); return; }
    setSel(s => (s.includes(j) ? s.filter(x => x !== j) : s.length < need ? [...s, j] : s));
  };
  const score = qScore(q);
  // 选两项：对一项给部分分（旧卷按 3+2 给）
  const got = !done ? 0 : ok ? score : multi ? Math.round(score * sel.filter(x => right.includes(x)).length / right.length * 0.5) : 0;
  return (
    <>
      <div className="zh-stem">{q.stem}{multi ? `（选 ${need} 项）` : ''}</div>
      <div className="opts">
        {q.opts.map((o, j) => (
          <button key={j} type="button" disabled={done} onClick={() => pick(j)}
            className={`opt sm ${done ? (right.includes(j) ? 'right' : sel.includes(j) ? 'wrong' : 'dim') : sel.includes(j) ? 'sel' : ''}`}>
            <span className="opt-l">{L(j)}</span><span>{o}</span>
          </button>
        ))}
      </div>
      {done && q.exp && <div className="fb-exp">{q.exp}</div>}
      <BottomBar>
        {!done && multi && <button type="button" className="btn" disabled={sel.length < need} onClick={() => setDone(true)}>确定</button>}
        {done && <button type="button" className="btn" onClick={() => onDone(got, score)}>{ok ? '对了，继续' : '继续'}</button>}
      </BottomBar>
    </>
  );
}

// 翻译、简答：可以先写下来，再看参考答案，勾自己答到的点
function Self({ q, onDone }) {
  const [v, setV] = useState('');
  const [show, setShow] = useState(false);
  const [tick, setTick] = useState({});
  const score = qScore(q);
  const got = Math.min(score, (q.pts || []).reduce((a, p, j) => a + (tick[j] ? +p.v || 0 : 0), 0));
  const tip = q.type === 'tr' ? TIPS.tr : /病句/.test(q.stem) ? TIPS.bing : TIPS.sa;
  return (
    <>
      <div className="zh-stem">{q.stem}{q.score ? `（${q.score} 分）` : ''}</div>
      {q.sent && <div className="zh-sent">{q.sent}</div>}
      <div className="line zh-rule">{tip}</div>
      {!show && (
        <>
          <textarea className="zh-area" value={v} onChange={e => setV(e.target.value)} lang="zh-CN" placeholder="先写下你的答案（也可以在心里答）" rows={4} />
          <BottomBar><button type="button" className="btn" onClick={() => setShow(true)}>看参考答案</button></BottomBar>
        </>
      )}
      {show && (
        <>
          {v.trim() && <div className="zh-yours">你写的：{v}</div>}
          <div className="zh-ref"><b>参考答案</b>{q.ref}</div>
          {q.pts?.length > 0 && (
            <div className="zh-pts">
              <div className="tag">你答到了哪几点？</div>
              {q.pts.map((p, j) => (
                <button key={j} type="button" className={`zh-pt ${tick[j] ? 'on' : ''}`} onClick={() => setTick(t => ({ ...t, [j]: !t[j] }))}>
                  <i>{tick[j] ? '✓' : ''}</i><span>{p.p}</span><em>{p.v} 分</em>
                </button>
              ))}
            </div>
          )}
          {q.exp && <div className="fb-exp">{q.exp}</div>}
          <BottomBar><button type="button" className="btn" onClick={() => onDone(got, score)}>{`得 ${got} 分，继续`}</button></BottomBar>
        </>
      )}
    </>
  );
}

// 填空：默写逐字判；语言运用的补写是开放题，对照参考答案自己判
function Fill({ q, auto, onDone }) {
  const n = q.ans.length;
  const [v, setV] = useState(() => Array(n).fill(''));
  const [show, setShow] = useState(false);
  const [self, setSelf] = useState({});
  const parts = q.stem.split(/_{3,}/);
  const okA = q.ans.map((a, j) => checkRecite(v[j], a));
  const got = auto ? okA.filter(Boolean).length : Object.values(self).filter(Boolean).length;
  return (
    <>
      {auto && <div className="line zh-rule">{TIPS.moxie}</div>}
      <div className="zh-stem">
        {parts.map((s, j) => <span key={j}>{s}{j < n && <span className={`zh-blank ${show && auto ? (okA[j] ? 'ok' : 'no') : ''}`}>{'①②③④⑤⑥⑦⑧'[j]}</span>}</span>)}
        {q.from && <span className="zh-src">（{q.from}）</span>}
      </div>
      {!show && (
        <form onSubmit={e => { e.preventDefault(); setShow(true); }}>
          {v.map((x, j) => (
            <div key={j} className="zh-fill"><span>{'①②③④⑤⑥⑦⑧'[j]}</span>
              <input value={x} lang="zh-CN" autoComplete="off" autoCorrect="off" spellCheck={false} onChange={e => setV(a => a.map((y, i) => (i === j ? e.target.value : y)))} />
            </div>
          ))}
          <BottomBar><button type="submit" className="btn">{auto ? '交答案' : '看参考答案'}</button></BottomBar>
        </form>
      )}
      {show && (
        <>
          <div className="zh-pts">
            {q.ans.map((a, j) => auto ? (
              <div key={j} className={`zh-fa ${okA[j] ? 'ok' : 'no'}`}><span>{'①②③④⑤⑥⑦⑧'[j]}</span>
                {okA[j] ? a : <>{v[j] && <s>{v[j]}</s>} {diffChars(v[j], a).map(([c, ok], i) => <b key={i} className={ok ? '' : 'bad'}>{c}</b>)}</>}
              </div>
            ) : (
              <button key={j} type="button" className={`zh-pt ${self[j] ? 'on' : ''}`} onClick={() => setSelf(t => ({ ...t, [j]: !t[j] }))}>
                <i>{self[j] ? '✓' : ''}</i><span>{'①②③④⑤⑥⑦⑧'[j]} {v[j] ? `你写：${v[j]}｜` : ''}参考：{a}</span>
              </button>
            ))}
            {!auto && <div className="tag">意思对、连贯就算对，勾上你答对的空</div>}
          </div>
          {q.exp && <div className="fb-exp">{q.exp}</div>}
          <BottomBar><button type="button" className="btn" onClick={() => onDone(got, n)}>继续</button></BottomBar>
        </>
      )}
    </>
  );
}

export default function ZhReal({ id, onDone }) {
  const { update } = useApp();
  const [it, setIt] = useState(null);
  const [i, setI] = useState(-1); // -1 = 读材料
  const [sum, setSum] = useState({ got: 0, tot: 0 });
  const [look, setLook] = useState(false);
  useEffect(() => { loadZhItem(id).then(x => { setIt(x); if (!x.text) setI(0); }).catch(() => onDone()); }, []); // eslint-disable-line
  const q = it && i >= 0 ? it.qs[i] : null;
  useEffect(() => {
    if (!it) return;
    setChatCtx('q', {
      item: { id: it.id + (q ? '-' + i : ''), stem: `【${it.y}年${it.p || ''}${KIND_NAMES[it.k]}】${it.title}\n${it.text.slice(0, 3000)}${q ? `\n【题目】${q.stem}${q.sent ? '：' + q.sent : ''}` : ''}`, choices: q?.opts, type: q?.type === 'mcq' ? 'choice' : 'text', answer: q ? (q.type === 'mcq' ? (Array.isArray(q.ans) ? q.ans.map(L).join('') : L(q.ans)) : q.ref || (q.ans || []).join(' / ')) : undefined, explain: q?.exp },
      title: KIND_NAMES[it.k],
    });
    return () => setChatCtx('q', null);
  }, [it, i]); // eslint-disable-line
  if (!it) return <Loading />;
  const head = <div className="tag">{it.y} 年{it.p ? ` ${it.p.replace(/[（）()]/g, '')}` : ''} · {KIND_NAMES[it.k]}</div>;
  if (i === -1) return (
    <div className="zh-real">
      {head}
      <div className="zh-stem">{it.title}</div>
      <Passage it={it} />
      <BottomBar><button type="button" className="btn" onClick={() => { setI(0); window.scrollTo(0, 0); }}>读完了，做题</button></BottomBar>
    </div>
  );
  if (i >= it.qs.length) return (
    <div className="center">
      <div className="en-score"><b>{sum.got}</b>/{sum.tot} 分</div>
      <div className="ask">{KIND_NAMES[it.k]}做完了</div>
      <BottomBar><button type="button" className="btn" onClick={onDone}>继续</button></BottomBar>
    </div>
  );
  const done = (got, tot) => {
    const s = { got: sum.got + got, tot: sum.tot + tot }; setSum(s);
    logEvent({ zh: 1, it: it.id, q: i, got, tot });
    if (i + 1 >= it.qs.length) update(st => recordReal(zhState(st), it, s.got, s.tot, nowMs()));
    setI(i + 1); setLook(false); window.scrollTo(0, 0);
  };
  const k = `${it.id}-${i}`;
  return (
    <div className="zh-real">
      <Progress value={i / it.qs.length} />
      {head}
      {it.text && <button type="button" className="link inline zh-look" onClick={() => setLook(x => !x)}>{look ? '收起原文' : '看原文'}</button>}
      {look && <Passage it={it} open={false} />}
      {q.type === 'mcq' && <Mcq key={k} q={q} onDone={done} />}
      {SELF.has(q.type) && <Self key={k} q={q} onDone={done} />}
      {q.type === 'fill' && <Fill key={k} q={q} auto={it.k === 'moxie'} onDone={done} />}
    </div>
  );
}
