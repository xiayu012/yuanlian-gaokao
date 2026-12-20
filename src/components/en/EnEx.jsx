'use client';
// 完形填空、七选五、语法填空：整篇文章里点空格作答，全部填完交卷，然后点每个空看答案和解析
import { useEffect, useRef, useState } from 'react';
import { useApp, logEvent } from '@/lib/store';
import { enState, lookedUp, recordItem, checkFill, KIND_NAMES } from '@/lib/en.mjs';
import { loadEnItem } from '@/lib/enload';
import { nowMs } from '@/lib/clock.mjs';
import { setChatCtx } from '@/lib/chatctx';
import { BottomBar, Loading } from '../ui';
import EnText from './EnText';
import Letters from './Letters';

const L = i => String.fromCharCode(65 + i);
const HINT = { cloze: '点空格，选最合适的词', seven: '点空格，选能放进去的句子（有两句用不上）', gfill: '点空格填一个词；括号里给了词的，填它的正确形式' };

export default function EnEx({ id, W, onDone }) {
  const { update } = useApp();
  const [it, setIt] = useState(null);
  useEffect(() => { loadEnItem(id).then(x => { setIt(x); setCur(x.qs[0]?.n ?? null); }).catch(() => onDone()); }, []); // eslint-disable-line
  const [ans, setAns] = useState({});
  const [cur, setCur] = useState(null);
  const [done, setDone] = useState(null); // {n: ok}
  const sheet = useRef(null);
  // 让当前空格露在面板上方
  useEffect(() => {
    if (cur == null) return;
    const el = document.querySelector(`[data-b="${cur}"]`);
    const h = sheet.current?.offsetHeight || parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--kp-h')) || 300;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const room = window.innerHeight - h - 16;
    if (r.bottom > room || r.top < 70) window.scrollBy({ top: r.top - Math.min(room * 0.4, 160), behavior: 'smooth' });
  }, [cur, done]);
  const q = it && cur != null ? it.qs.find(x => x.n === cur) : null;
  useEffect(() => {
    if (!it) return;
    setChatCtx('q', {
      item: { id: it.id + (q ? '-' + q.n : ''), stem: `【${KIND_NAMES[it.kind]}原文】${it.text.slice(0, 3000)}${q ? `\n【第 ${q.n} 空】` : ''}`, choices: q ? (it.kind === 'seven' ? it.opts : q.opts) : undefined, type: q?.opts?.length || it.kind === 'seven' ? 'choice' : 'fill', answer: q ? (Array.isArray(q.ans) ? q.ans.join(' / ') : q.ans) : undefined, explain: q?.exp, src: it.src },
      title: KIND_NAMES[it.kind], answered: !!done, ok: !!(done && q && done[q.n]),
    });
    return () => setChatCtx('q', null);
  }, [it, q, done]);
  if (!it) return <Loading />;
  const nums = it.qs.map(x => x.n);
  const filled = nums.filter(n => ans[n] != null && ans[n] !== '').length;
  const nextBlank = from => { const i = nums.indexOf(from); const rest = [...nums.slice(i + 1), ...nums.slice(0, i)]; return rest.find(n => ans[n] == null || ans[n] === '') ?? null; };
  const set = (n, v, advance = true) => {
    const a = { ...ans, [n]: v }; setAns(a);
    if (advance) { const i = nums.indexOf(n); const rest = [...nums.slice(i + 1), ...nums.slice(0, i)]; setCur(rest.find(m => a[m] == null || a[m] === '') ?? null); }
  };
  const look = wid => update(s => lookedUp(enState(s), wid));
  const optText = (qq, v) => (it.kind === 'seven' ? v : qq.opts?.[v.charCodeAt(0) - 65] ?? v);
  const submit = () => {
    const r = {};
    for (const x of it.qs) {
      const v = ans[x.n];
      r[x.n] = it.kind === 'gfill' ? checkFill(v, x.ans) : v === x.ans;
    }
    setDone(r); setCur(null);
    update(s => recordItem(enState(s), it, it.qs.map(x => ({ n: x.n, ok: r[x.n], gp: x.gp })), nowMs()));
    logEvent({ en: 1, it: it.id, ok: Object.values(r).filter(Boolean).length, n: it.qs.length });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const blank = n => {
    const v = ans[n];
    const st = done ? (done[n] ? 'ok' : 'no') : cur === n ? 'on' : '';
    const label = v == null || v === '' ? '' : it.kind === 'gfill' ? v : it.kind === 'seven' ? v : optText(it.qs.find(x => x.n === n), v);
    return (
      <button type="button" data-b={n} className={`en-b ${st} ${it.kind}`} onClick={() => setCur(n)}>
        <i>{n}</i>{label || '\u00a0\u00a0\u00a0\u00a0'}
      </button>
    );
  };
  const okN = done ? Object.values(done).filter(Boolean).length : 0;
  return (
    <div className="en-read en-ex">
      <div className="tag">{it.src} · {KIND_NAMES[it.kind]}</div>
      {done ? <div className="en-score"><b>{okN}</b>/{nums.length}<span>点红色的空看解析</span></div> : <div className="line en-tip">{HINT[it.kind]}</div>}
      {it.title && <div className="en-title">{it.title}</div>}
      <EnText text={it.text} lx={it.lx} W={W} blank={blank} onLookup={look} />
      {it.kind === 'seven' && !done && <div className="en-seven">{it.opts.map((o, i) => <div key={i} className={Object.values(ans).includes(L(i)) ? 'used' : ''}><b>{L(i)}</b> {o}</div>)}</div>}
      <div style={{ height: cur != null ? '45vh' : 0 }} />
      {cur != null && !done && it.kind !== 'gfill' && (
        <div className="en-sheet" ref={sheet}>
          <div className="en-sheet-h"><span>第 {cur} 空</span><button type="button" className="link" onClick={() => setCur(null)}>收起</button></div>
          <div className="en-sheet-o">
            {(it.kind === 'seven' ? it.opts : q.opts).map((o, i) => (
              <button key={i} type="button" className={`opt sm ${ans[cur] === L(i) ? 'sel' : ''} ${it.kind === 'seven' && Object.entries(ans).some(([k, v]) => v === L(i) && +k !== cur) ? 'dim' : ''}`} onClick={() => set(cur, L(i))}>
                <span className="opt-l">{L(i)}</span><span>{o}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {cur != null && !done && it.kind === 'gfill' && (
        <Letters open space onKey={c => set(cur, ((ans[cur] || '') + c).slice(0, 30), false)} onBack={() => set(cur, (ans[cur] || '').slice(0, -1), false)} onOk={() => setCur(nextBlank(cur))} okLabel="下一空" onClose={() => setCur(null)} />
      )}
      {cur != null && done && (
        <div className="en-sheet" ref={sheet}>
          <div className="en-sheet-h"><span>第 {cur} 空 {done[cur] ? '✓' : '✗'}</span><button type="button" className="link" onClick={() => setCur(null)}>收起</button></div>
          <div className="en-sol">
            {!done[cur] && <div>你填的：{ans[cur] ? optText(q, ans[cur]) : '没填'}</div>}
            <div className="fb-ans">答案：{Array.isArray(q.ans) ? q.ans.join(' / ') : `${q.ans} ${optText(q, q.ans)}`}</div>
            {q.exp && <div className="fb-exp">{q.exp}</div>}
          </div>
        </div>
      )}
      {cur == null && (
        <BottomBar>
          {done ? <button type="button" className="btn" onClick={onDone}>继续</button>
            : <button type="button" className="btn" onClick={() => (filled < nums.length ? setCur(nextBlank(nums[nums.length - 1])) : submit())}>{filled < nums.length ? `还有 ${nums.length - filled} 空` : '交卷'}</button>}
          {!done && filled > 0 && filled < nums.length && <div className="links"><button type="button" className="link" onClick={submit}>不会的空不填了，交卷</button></div>}
        </BottomBar>
      )}
    </div>
  );
}
