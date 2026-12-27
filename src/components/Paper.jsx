'use client';
// 整卷实战：19 题、120 分钟，按新高考卷结构出一套（单选 8、多选 3、填空 3、解答 5），做完再看分。
import { useEffect, useMemo, useState } from 'react';
import { Question } from './Practice';
import { BottomBar, Loading } from './ui';
import { useApp, loadUnit, logEvent, loadRealPaper } from '@/lib/store';
import { recordAnswer, markSeen, known, unitOf, bandOf, recordMethod } from '@/lib/engine.mjs';
import { realKeys, realId } from './Drill';
import { keysFor } from '@/lib/mathinput';
import { fmtTime } from '@/lib/scoring.mjs';
import { enqueue } from '@/lib/weak.mjs';
import { nowMs, isDev } from '@/lib/clock.mjs';

// 新高考卷：题型、分值
const SLOTS = [
  ...Array(8).fill(['choice', 5]), ...Array(3).fill(['multi', 6]), ...Array(3).fill(['fill', 5]),
  ['steps', 13], ['steps', 15], ['steps', 15], ['steps', 17], ['steps', 17],
];
const KIND = { choice: '单选', multi: '多选', fill: '填空', steps: '解答' };
// 物理卷：15 题 75 分钟 100 分（单选 7、多选 3、实验和计算大题 5）
const PH_SLOTS = [...Array(7).fill(['choice', 4]), ...Array(3).fill(['multi', 6]), ['steps', 7], ['steps', 9], ['steps', 10], ['steps', 12], ['steps', 16]];
// 选择填空建议用时（分钟），按目标分档：目标越高越要省出时间给大题
const SMALL_MIN = { 1: 55, 2: 45, 3: 35 };
const SPEC = {
  m: { min: 120, full: 150, slots: SLOTS, small: SMALL_MIN, smallName: '选择填空', line: '19 题 · 120 分钟 · 满分 150' },
  ph: { min: 75, full: 100, slots: PH_SLOTS, small: { 1: 35, 2: 30, 3: 25 }, smallName: '选择题', line: '15 题 · 75 分钟 · 满分 100' },
};

const isFillQ = q => q.type === 'fill' || (!q.type && q.answer != null);

// 真高考整卷：新高考卷按年份从早到晚一套套做（越新的越像今年，留到后面）
const T = { choice: 'choice', multi: 'multi', fill: 'fill', steps: 'steps' };
async function buildRealPaper(st, real) {
  const done = new Set(st.realPapersDone || []);
  const list = (real?.papers || []).filter(p => p.exam && !done.has(p.s)).sort((a, b) => a.y - b.y || a.s.localeCompare(b.s));
  if (!list.length) return null;
  const P = await loadRealPaper(list[0].s);
  const qs = P.qs.map(q => ({ real: P.id, q: q.q, t: T[q.type] || 'steps', pts: q.pts || 5, d: q.d || 3 }));
  return { qs, real: P.id, title: P.title };
}
async function buildPaper(st, graph, SLOTS) {
  const units = graph.units.filter(u => u.grade >= 10 && u.gaokao);
  const data = await Promise.all(units.map(u => loadUnit(u.id)));
  const used = new Set(st.paperSeen || []);
  const pool = { choice: [], multi: [], fill: [], steps: [] };
  data.forEach(ud => ud.points.forEach(p => p.questions.forEach(q => {
    const t = q.type === 'choice' || q.type === 'multi' || q.type === 'steps' ? q.type : isFillQ(q) ? 'fill' : null;
    if (!t) return;
    // 真题优先，其次没做过的，再按难度
    const w = (q.src ? 0 : 10) + (used.has(`${p.id}:${q.id}`) ? 20 : 0) + Math.random() * 3;
    pool[t].push({ pid: p.id, qid: q.id, d: q.difficulty || 2, w, src: q.src || '' });
  })));
  for (const k in pool) pool[k].sort((a, b) => a.w - b.w);
  // 同一道真题的不同小问不放进同一套卷
  const taken = new Set(), srcs = new Set(), out = [];
  for (const [t, pts] of SLOTS) {
    const c = pool[t].find(x => !taken.has(`${x.pid}:${x.qid}`) && !(x.src && srcs.has(x.src)));
    if (!c) continue;
    taken.add(`${c.pid}:${c.qid}`); if (c.src) srcs.add(c.src);
    out.push({ pid: c.pid, qid: c.qid, t, pts, d: c.d });
  }
  // 同一类题从易到难（和真卷一样，压轴在后）
  const order = Object.keys(KIND);
  out.sort((a, b) => order.indexOf(a.t) - order.indexOf(b.t) || a.d - b.d);
  return out;
}

export default function Paper({ onDone, real = null }) {
  const { st, graph, update, subj } = useApp();
  const S = SPEC[subj] || SPEC.m, LIMIT = S.min * 60 * 1000;
  const run = st.paperRun;
  const [item, setItem] = useState(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const i = run ? run.ans.length : 0;
  const finished = !!run && (i >= run.qs.length || run.end);
  useEffect(() => {
    if (!run || finished) return;
    const h = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(h);
  }, [run, finished]);
  // 到时间就收卷：没做的按 0 分
  useEffect(() => {
    if (run && !finished && now - run.t0 >= LIMIT) update(s => { s.paperRun.end = s.paperRun.t0 + LIMIT; });
  }, [now]); // eslint-disable-line
  useEffect(() => {
    let on = true; setItem(null);
    if (!run || finished) return;
    const q = run.qs[i];
    if (q.real) {
      loadRealPaper(q.real).then(P => {
        const it = P.qs.find(x => x.q === q.q);
        if (on) setItem({ ...it, id: realId(q.real, q.q), src: `${P.title} 第 ${it.q} 题`, keys: realKeys(it) });
      });
      return () => { on = false; };
    }
    loadUnit(unitOf(q.pid)).then(ud => {
      const p = ud.points.find(x => x.id === q.pid);
      const it = p.questions.find(x => x.id === q.qid);
      if (on) setItem({ ...it, pid: q.pid, keys: keysFor(p, it) });
    });
    return () => { on = false; };
  }, [run && run.t0, i, finished]); // eslint-disable-line

  const nextTitle = useMemo(() => {
    const done = new Set(st.realPapersDone || []);
    const l = (real?.papers || []).filter(p => p.exam && !done.has(p.s)).sort((a, b) => a.y - b.y || a.s.localeCompare(b.s));
    return l[0] ? `${l[0].t} · ${l[0].n} 题` : '';
  }, [real, st.realPapersDone]);
  if (!graph) return <Loading />;
  if (!run) {
    const start = async () => {
      setBusy(true);
      const rp = await buildRealPaper(st, real);
      const qs = rp ? rp.qs : await buildPaper(st, graph, S.slots);
      update(s => { s.paperRun = { t0: Date.now(), qs, ans: [], ...(rp ? { real: rp.real, title: rp.title } : {}) }; });
      setBusy(false);
    };
    return (
      <div className="center">
        <div className="ask">{subj === 'ph' ? '物理整卷实战' : '整卷实战'}</div>
        <div className="line">{nextTitle || S.line}</div>
        {nextTitle && <div className="line">{S.min} 分钟 · 满分 {S.full}</div>}
        <div className="line">像高考一样从头做到尾，做完再看分</div>
        <BottomBar><button type="button" className="btn" disabled={busy} onClick={start}>{busy ? '正在出卷…' : '开始'}</button></BottomBar>
      </div>
    );
  }
  if (finished) return <PaperResult run={run} st={st} graph={graph} update={update} onDone={onDone} S={S} real={real} />;
  if (!item) return <Loading />;
  const q = run.qs[i];
  const left = Math.min(LIMIT, Math.max(0, LIMIT - (now - run.t0)));
  const onAnswer = (ok, _input, info = {}) => {
    let pts = 0;
    if (q.t === 'multi') pts = info.score != null ? Math.round((q.pts * info.score) / 6) : ok ? q.pts : 0;
    else if (q.t === 'steps') pts = info.max ? Math.round((q.pts * (info.score || 0)) / info.max) : ok ? q.pts : 0;
    else pts = ok ? q.pts : 0;
    update(s => {
      if (q.real) {
        // 真卷：记到方法上（错了几天后换一道同方法的题重做）
        s.realSeen = [...(s.realSeen || []).filter(x => x !== item.id), item.id].slice(-4000);
        (item.m || []).forEach((m, j) => { const r = recordMethod(s, m, ok, { main: j === 0 }); if (!ok && j === 0) r.wq = item.id; });
        // 整卷里错的先排队，做完整卷再一个个找原因（先抓常考、最值分的）
        if (!ok && real?.weak && item.m?.length) enqueue(s, real, { mid: item.m[0], qm: item.m, qid: item.id, skip: !!info.skipped, d: item.d, now: nowMs() });
      } else {
        markSeen(s, q.pid, q.qid);
        recordAnswer(s, q.pid, ok, { mode: known(s, q.pid) ? 'review' : 'learn', qid: q.qid, src: !!item.src, slow: !!info.slow, book: true, graph });
      }
      s.paperRun.ans.push({ ok: ok ? 1 : 0, pts, ms: info.ms || 0, skip: info.skipped ? 1 : 0, at: Date.now() });
    });
    logEvent({ k: 'ans', ...(q.real ? { real: item.id } : { pid: q.pid, q: q.qid }), ok: ok ? 1 : 0, m: 'paper', ms: info.ms || 0, sc: pts });
  };
  return (
    <>
      <div className="paper-top"><span>第 {i + 1} / {run.qs.length} 题 · {KIND[q.t]}</span><span className="tm">剩 {fmtTime(Math.floor(left / 1000))}</span></div>
      <Question item={item} exam onAnswer={onAnswer} meta={{ hs: true, label: item.src || '', pts: q.pts }} />
    </>
  );
}

function PaperResult({ run, st, graph, update, onDone, S, real }) {
  const band = useMemo(() => bandOf(st, graph), []); // eslint-disable-line
  const total = run.qs.reduce((s, q) => s + q.pts, 0);
  const got = run.ans.reduce((s, a) => s + a.pts, 0);
  // 用时按真实时间算；开发者模式点“答对/答错”是模拟作答，按模拟用时算，和“选择填空用了几分钟”对得上
  const sumMs = run.ans.reduce((s, a) => s + a.ms, 0);
  const last = run.ans.reduce((m, a) => Math.max(m, a.at || 0), 0);
  const used = run.end ? run.end - run.t0 : isDev() ? sumMs : (last || run.t0 + sumMs) - run.t0;
  const smallN = run.qs.filter(q => q.t !== 'steps').length;
  const smallMs = run.ans.slice(0, smallN).reduce((s, a) => s + a.ms, 0);
  const target = S.small[band] || S.small[2];
  const wrong = run.ans.filter(a => !a.ok).length;
  const finish = () => {
    update(s => {
      (s.papers = s.papers || []).push({ at: nowMs(), got, total, ms: used, smallMs });
      if (run.real) s.realPapersDone = [...(s.realPapersDone || []), run.real];
      else s.paperSeen = [...(s.paperSeen || []), ...run.qs.map(q => `${q.pid}:${q.qid}`)].slice(-400);
      delete s.paperRun;
    });
    onDone?.();
  };
  return (
    <div className="paper-res">
      {run.title && <div className="line">{run.title}</div>}
      <div className="ask">{got} <span className="of">/ {total}</span></div>
      <div className="line">用时 {fmtTime(Math.round(used / 1000))}{run.end ? '（到时间收卷）' : ''}</div>
      <div className={`line ${smallMs / 60000 > target ? 'warn' : ''}`}>
        {S.smallName}用了 {Math.round(smallMs / 60000)} 分钟，你这一档建议不超过 {target} 分钟
      </div>
      <div className="paper-grid">
        {run.qs.map((q, k) => {
          const a = run.ans[k];
          return <div key={k} className={`pc ${!a ? 'none' : a.pts >= q.pts ? 'ok' : a.pts > 0 ? 'part' : 'no'}`}><b>{k + 1}</b><span>{a ? a.pts : 0}/{q.pts}</span></div>;
        })}
      </div>
      {wrong > 0 && <div className="line">{run.real && real?.weak && st.wk?.q?.length ? `做错的 ${wrong} 题，接下来先找出卡在哪一步` : run.real ? `做错的 ${wrong} 题，过几天会出同类型的别的真题` : `做错的 ${wrong} 题已放进错题重做`}</div>}
      <BottomBar><button type="button" className="btn" onClick={finish}>继续</button></BottomBar>
    </div>
  );
}
