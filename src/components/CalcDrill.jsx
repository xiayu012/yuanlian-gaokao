'use client';
import { useEffect, useRef, useState } from 'react';
import { useApp, loadUnit, logEvent } from '@/lib/store';
import { genFromTemplate } from '@/lib/templates.mjs';
import { pointKeys } from '@/lib/mathinput';
import { fmtTime } from '@/lib/scoring.mjs';
import { Question } from './Practice';
import { BottomBar, Loading, Progress } from './ui';
import { nowMs } from '@/lib/clock.mjs';

export const CALC_N = 5;

// calc.json 的形状不固定：{points:[{questions,templates}]} / {questions,templates} / [题…]，都转成若干组
function groupsOf(c) {
  if (!c) return [];
  if (Array.isArray(c)) return [{ id: 'calc0', questions: c, templates: [] }];
  const ps = Array.isArray(c.points) ? c.points : [c];
  return ps.map((p, i) => ({ ...p, id: p.id || `calc${i}`, questions: p.questions || [], templates: p.templates || [] }))
    .filter(p => p.questions.length || p.templates.length);
}
const shuffle = a => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

// 5 道计算题，各组轮流出；优先没做过的题，组里有模板就现生成
export function drawCalc(groups, seen = {}, n = CALC_N) {
  const out = [];
  const gs = shuffle(groups);
  for (let k = 0; out.length < n && k < n * 4; k++) {
    const p = gs[k % gs.length];
    if (!p) break;
    const fresh = shuffle(p.questions.filter(q => q.type !== 'steps' && !seen[q.id] && !out.some(o => o.id === q.id)));
    let it = null;
    if (fresh.length) it = fresh[0];
    else if (p.templates.length) {
      try { const g = genFromTemplate(p.templates[Math.floor(Math.random() * p.templates.length)]); if (g) it = { ...g, type: g.type || 'fill', gen: true }; } catch { /* 坏模板跳过 */ }
    }
    if (!it) { const any = p.questions.filter(q => q.type !== 'steps' && !out.some(o => o.id === q.id)); if (any.length) it = shuffle(any)[0]; }
    if (it) out.push({ ...it, pid: p.id, keys: pointKeys(p) });
  }
  return out;
}

export default function CalcDrill({ onDone }) {
  const { st, update } = useApp();
  const [items, setItems] = useState(null);
  const [i, setI] = useState(0);
  const [ok, setOk] = useState(0);
  const t0 = useRef(Date.now());
  const [ms, setMs] = useState(0);
  useEffect(() => {
    let on = true;
    loadUnit('calc').then(c => { if (on) setItems(drawCalc(groupsOf(c), st.calc?.seen || {})); })
      .catch(() => on && setItems([]));
    return () => { on = false; };
  }, []); // eslint-disable-line
  useEffect(() => { if (items && !items.length) onDone?.(); }, [items]); // eslint-disable-line
  if (!items || !items.length) return <Loading />;
  if (i >= items.length) return (
    <div className="center">
      <div className="mark ok">✓</div>
      <div className="ask">计算 {items.length} 题对 {ok} 题</div>
      <div className="line">用时 {fmtTime(Math.round(ms / 1000))}</div>
      <BottomBar><button type="button" className="btn" onClick={() => onDone?.()}>继续</button></BottomBar>
    </div>
  );
  const item = items[i];
  const onAnswer = (good, _input, info = {}) => {
    const nOk = ok + (good ? 1 : 0);
    setOk(nOk);
    logEvent({ k: 'calc', q: item.id || null, ok: good ? 1 : 0, ms: info.ms || 0 });
    if (i === items.length - 1) {
      const total = Date.now() - t0.current;
      setMs(total);
      update(s => {
        const c = s.calc || (s.calc = { n: 0, ok: 0, ms: 0, runs: 0, seen: {} });
        c.last = nowMs(); c.runs = (c.runs || 0) + 1;
        c.n += items.length; c.ok += nOk; c.ms += total;
        c.seen = c.seen || {};
        for (const it of items) if (!it.gen && it.id) c.seen[it.id] = 1;
      });
    }
  };
  return (
    <>
      <Progress value={i / items.length} />
      <div className="tag">计算练习 · 第 {i + 1} / {items.length} 题</div>
      <Question item={item} onAnswer={onAnswer} meta={{ hs: true, label: '计算', title: '计算', noPts: true }}
        onContinue={() => setI(i + 1)} continueLabel={i === items.length - 1 ? '看结果' : '下一题'} />
    </>
  );
}
