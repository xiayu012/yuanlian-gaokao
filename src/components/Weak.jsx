'use client';
// 抓薄弱处（规则在 lib/weak.mjs）：小填空题一道道往下问 → 告诉学生卡在哪 → 只补那一点 → 换同类真高考题验收。
// 每一步都存进度，中途离开下次接着来；一轮（到一道验收题）做完就交回“继续”，由系统决定下一件。
import { useEffect, useMemo, useRef, useState } from 'react';
import Rich from './Rich';
import { Question } from './Practice';
import { LessonLoader } from './Lesson';
import { BottomBar, Loading } from './ui';
import { realKeys, realId } from './Drill';
import { useApp, loadWeak, loadRealMethod, loadRealPaper, logEvent } from '@/lib/store';
import { bandOf, known } from '@/lib/engine.mjs';
import { openCase, dropCase, caseNodes, nodeOf, stepOf, nextProbe, pickQ, recordProbe, setFound, recordFix, toExam, demote, pickExam, recordExam, WHOLE } from '@/lib/weak.mjs';
import { nowMs } from '@/lib/clock.mjs';

const getQ = async (slug, n) => { const P = await loadRealPaper(slug); const q = P.qs.find(x => x.q === n); return q ? { ...q, id: realId(slug, n), src: q.src || `${P.title} 第 ${n} 题` } : null; };
const parse = id => { const i = id.lastIndexOf('#'); return [id.slice(0, i), +id.slice(i + 1)]; };

export default function Weak({ mid, real, onDone }) {
  const { st, graph, update } = useApp();
  const [D, setD] = useState(null);      // 病因单、原题
  const [view, setView] = useState(null); // 现在这一屏
  const stRef = useRef(st); stRef.current = st;
  const cs = () => stRef.current.wk?.c?.[mid];
  const meth = useMemo(() => Object.fromEntries((real?.methods || []).map(m => [m.id, m.name])), [real]);
  const giveUp = () => { update(s => dropCase(s, mid)); onDone?.(); };

  // 打开这一案：载入原题和它用到的几份病因单
  const load = async () => {
    let c0; update(s => { c0 = openCase(s, mid, nowMs()); if (c0?.stage === 'wait') { c0.stage = 'exam'; c0.again = 1; } });
    if (!c0) return null;
    const o = await getQ(...parse(c0.qid));
    if (!o) return null;
    const has = new Set(real?.weak || []);
    const trees = {};
    for (const m of [mid, ...(o.m || []).filter(x => x !== mid && has.has(x))]) { const T = await loadWeak(m); if (T) trees[m] = T; }
    if (!trees[mid]) return null;
    return { o, trees, nodes: caseNodes(mid, c0.qid, o.m, trees) };
  };
  useEffect(() => {
    let on = true;
    load().then(d => { if (!on) return; if (!d) giveUp(); else { setD(d); step(d); } }).catch(() => on && onDone?.());
    return () => { on = false; };
  }, []); // eslint-disable-line

  // 按进度决定下一屏
  const step = async (d = D) => {
    const c = cs(); if (!c) return onDone?.();
    window.scrollTo(0, 0);
    if (c.stage === 'probe') {
      const p = nextProbe(stRef.current, c, d.nodes, d.trees);
      if (p.found) { update(s => setFound(s, s.wk.c[mid], p.found, d.nodes, d.trees, nowMs())); return setView({ v: 'found' }); }
      const nd = nodeOf(d.trees, p.k), i = pickQ(c, nd, p.k);
      return setView({ v: 'probe', k: p.k, i, n: c.ask.length, item: mk(nd, i, true) });
    }
    if (c.stage === 'fix') return setView({ v: 'found' });
    return exam(d);
  };
  const mk = (nd, i, quiet) => { const q = { ...nd.q[i], type: 'fill' }; if (quiet) q.explain = ''; return { ...q, keys: realKeys(q) }; };
  const toFix = (d = D) => { const c = cs(); const nd = nodeOf(d.trees, c.k), i = pickQ(c, nd, c.k); setView({ v: 'fix', i, item: mk(nd, i) }); };
  const exam = async (d = D) => {
    const c = cs();
    const refs = await loadRealMethod(mid);
    const ex = new Set((real?.papers || []).filter(p => p.exam).map(p => p.s));
    const r = pickExam(stRef.current, c, refs, d.trees[mid], d.nodes, { exam: ex });
    const q = r && await getQ(r[0], r[1]);
    if (!q) return giveUp();
    setView({ v: 'exam', again: !!c.again, orig: q.id === c.orig, item: { ...q, mnames: (q.m || []).slice(0, 2).map(m => meth[m]).filter(Boolean), keys: realKeys(q) } });
  };

  const c = st.wk?.c?.[mid];
  if (!D || !view || (!c && view.v !== 'end' && view.v !== 'exam')) return <Loading />;
  const nd = c?.k && c.k !== WHOLE ? nodeOf(D.trees, c.k) : null;

  if (view.v === 'probe') {
    const onAnswer = (ok, _i, info = {}) => {
      const r = info.skipped ? -1 : ok;
      update(s => recordProbe(s, s.wk.c[mid], view.k, view.i, r, nowMs()));
      logEvent({ k: 'wk', mid, n: view.k, q: view.i, ok: ok ? 1 : 0, sk: info.skipped ? 1 : 0, s: 'probe', ms: info.ms || 0 });
    };
    // 追问时只说对错和答案，不讲：讲了，下一道就问不出真话了
    return <Question item={view.item} onAnswer={onAnswer} onContinue={() => step()}
      meta={{ hs: true, label: `${c.round ? '再往下找' : '找找卡在哪'} · 第 ${view.n + 1} 题`, noPts: true, giveUp: '不会' }} />;
  }

  if (view.v === 'found') {
    const steps = D.nodes.filter(n => n.k.startsWith(`${mid}:`) && !n.of && n.w > 0.5);
    const at = nd ? stepOf(D.nodes, c.k) : null, atN = at ? nodeOf(D.trees, at) : null;
    if (at && !steps.some(n => n.k === at)) steps.push({ k: at });
    const one = steps.length < 2; // 只有一步的题谈不上“连起来”
    const good = new Set(c.ask.filter(a => a[2] === 1).map(a => a[0])), bad = new Set(c.ask.filter(a => a[2] !== 1).map(a => a[0]));
    const mark = k => (k === at ? 'no' : good.has(k) && !bad.has(k) ? 'ok' : !nd ? 'ok' : '');
    const next = () => {
      if (!nd) return setView({ v: 'orig' });
      if (!c.lesson) return setView({ v: 'teach' });
      // 中途离开又回来：不再重新降级；已经学会了就直接去验收
      if (c.dem && known(st, nd.pid)) { update(s => toExam(s, s.wk.c[mid], nd, nowMs())); return exam(); }
      update(s => { if (!s.wk.c[mid].dem) { demote(s, nd.pid); s.wk.c[mid].dem = 1; } }); setView({ v: 'lesson', pid: nd.pid });
    };
    return (
      <>
        <div className="read wk">
          <div className="kicker">{!nd ? (one ? '这一步你会' : '每一步都会') : c.fixN ? '这里还没补上' : '卡在这里'}</div>
          <h1 className="pt">{nd ? <Rich inline text={nd.t} /> : one ? '多半是手滑' : '差的是把几步连起来'}</h1>
          <div className="wk-src">{D.trees[mid].need?.[c.qid] ? `${D.o.src}要用到：` : '这类题常用到：'}</div>
          <ul className="wk-l">
            {steps.map(n => (
              <li key={n.k} className={mark(n.k)}>
                <i>{mark(n.k) === 'ok' ? '✓' : mark(n.k) === 'no' ? '✗' : '·'}</i>
                <span><Rich inline text={nodeOf(D.trees, n.k).t} />{n.k === at && atN !== nd && <em>底下缺：<Rich inline text={nd.t} /></em>}</span>
              </li>
            ))}
          </ul>
        </div>
        <BottomBar><button type="button" className="btn" onClick={next}>{nd ? (c.lesson ? '把这一课学会' : '只补这一点') : one ? '看整道题怎么做' : '看整道题怎么连'}</button></BottomBar>
      </>
    );
  }

  if (view.v === 'teach') return (
    <>
      <div className="read"><div className="kicker">{view.re ? '再看一遍' : '补这一点'}</div><h1 className="pt"><Rich inline text={nd.t} /></h1><Rich className="lesson-text" text={nd.teach} /></div>
      <BottomBar><button type="button" className="btn" onClick={() => toFix()}>做两道</button></BottomBar>
    </>
  );

  if (view.v === 'orig') return (
    <>
      <div className="read">
        <div className="kicker">{D.o.src}</div>
        <Rich className="lesson-text" text={D.o.stem} />
        {(D.o.parts || []).map((p, i) => <Rich key={i} className="lesson-text" text={`（${i + 1}）${String(p.stem || '').replace(/^\s*[（(]\d[)）]\s*/, '')}`} />)}
        {(D.o.choices || []).map((t, i) => <Rich key={i} className="lesson-text" text={`${String.fromCharCode(65 + i)}. ${t}`} />)}
        {D.o.explain && <Rich className="lesson-text wk-sol" text={D.o.explain} />}
        {D.o.pat && <div className="teach"><div className="teach-r"><span className="teach-k">思路</span><Rich inline text={D.o.pat} /></div></div>}
      </div>
      <BottomBar><button type="button" className="btn" onClick={() => { update(s => toExam(s, s.wk.c[mid], null, nowMs())); exam(); }}>换一道同类真题</button></BottomBar>
    </>
  );

  if (view.v === 'lesson') return <LessonLoader pid={view.pid} doneLabel="学会了 · 回到真题" onNext={() => { update(s => toExam(s, s.wk.c[mid], nd, nowMs())); exam(); }} />;

  if (view.v === 'fix') {
    const onAnswer = (ok, _i, info = {}) => {
      let r; update(s => { r = recordFix(s, s.wk.c[mid], view.i, ok, nd, nowMs()); });
      view.r = r;
      logEvent({ k: 'wk', mid, n: c.k, q: view.i, ok: ok ? 1 : 0, s: 'fix', ms: info.ms || 0 });
    };
    const next = () => {
      const r = view.r;
      if (r === 'exam') return exam();
      if (r === 'lesson') return setView({ v: 'found' });
      if (r === 'again') return setView({ v: 'teach', re: 1 });
      toFix();
    };
    return <Question item={view.item} onAnswer={onAnswer} onContinue={next}
      meta={{ hs: true, label: '补这一点', noPts: true, giveUp: '不会' }} />;
  }

  if (view.v === 'exam') {
    const item = view.item;
    const onAnswer = (ok, _i, info = {}) => {
      // 大题：没到冲压轴的分数段时，第一问对、总分过六成就算过
      const okM = ok || (item.type === 'steps' && (item.d || 3) >= 4 && bandOf(stRef.current, graph) < 3 && !!info.part1 && (info.score || 0) >= 0.6 * (info.max || 1));
      let r; const t = c.t;
      update(s => {
        s.realSeen = [...(s.realSeen || []).filter(x => x !== item.id), item.id].slice(-4000);
        const x = s.wk.c[mid]; x.again = 0; if (info.skipped) x.skipped = 1;
        r = recordExam(s, x, item.id, okM, nowMs());
      });
      view.r = r; view.t = t;
      logEvent({ k: 'wk', mid, real: item.id, ok: okM ? 1 : 0, s: 'exam', ms: info.ms || 0 });
    };
    return <><div className="tag">{view.orig ? '当初做错的那道，再做一遍' : view.again ? '几天前补过的，再查一次' : '换一道同类真题，看补好没有'}</div>
      <Question item={item} onAnswer={onAnswer} onContinue={() => setView({ v: 'end', r: view.r, t: view.t })} meta={{ hs: true, label: item.src, pts: item.pts, title: item.src }} /></>;
  }

  // 这一轮的结果
  const E = {
    wait: ['✓', '这一关过了', '过 3 天，再把当初错的那道做一遍'],
    cured: ['✓', '真的补好了', view.t || ''],
    again: ['', '还没补到位', '再往下找一层'],
    rest: ['', '先放两天', '两天后接着攻这一处'],
  }[view.r] || ['', '继续', ''];
  return (
    <div className="center">
      {E[0] && <div className="mark ok">{E[0]}</div>}
      <div className="ask">{E[1]}</div>
      {E[2] && <div className="line"><Rich inline text={E[2]} /></div>}
      <BottomBar><button type="button" className="btn" onClick={() => onDone?.()}>继续</button></BottomBar>
    </div>
  );
}
