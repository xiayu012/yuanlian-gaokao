'use client';
// 物理起点：先做十来道题，二分找到第一个没学会的单元（和数学定级同一套办法）。高中可以选“我不考物理”。
import { useEffect, useRef, useState } from 'react';
import { useApp, logEvent } from '@/lib/store';
import { createPlacement, placementNext, placementRecord, applyPlacement, markSeen, nextLesson } from '@/lib/engine.mjs';
import { PH_TEST_MAX } from '@/lib/ph.mjs';
import { nowMs } from '@/lib/clock.mjs';
import { makeItem, Question } from './Practice';
import { Progress, BottomBar, Loading } from './ui';

export default function PhTest({ onDone }) {
  const { graph, st, update } = useApp();
  const [phase, setPhase] = useState('intro');
  const [item, setItem] = useState(null);
  const [res, setRes] = useState(null);
  const [n, setN] = useState(0);
  const pl = useRef(null), pending = useRef(false), prog = useRef(0);
  const grade = st?.grade || 10;
  useEffect(() => { window.scrollTo(0, 0); }, [phase]);
  if (!graph || !st) return <Loading />;
  const ask = async () => {
    pending.current = false;
    const idx = placementNext(pl.current);
    if (idx === null) {
      let nl = null;
      update(s => { applyPlacement(s, graph, pl.current.lo, nowMs()); nl = nextLesson(s, graph); });
      setRes(nl ? nl.title : '全部学完了'); setPhase('end');
      logEvent({ k: 'placed', subj: 'ph', unit: pl.current.lo, g: grade, n: pl.current.asked });
      return;
    }
    const ps = graph.units[idx].points.filter(p => p.kind !== 'type'), t = pl.current.tally;
    const p = ps[(Math.floor(ps.length / 2) + t[0] + t[1]) % ps.length];
    setItem(null);
    setItem(await makeItem({ ...st, pts: {}, seen: {} }, p.id, 'placement'));
  };
  if (phase === 'intro') return (
    <div className="center">
      <div className="ask">物理从哪里学起？</div>
      <div className="line">先做几道题，找到你的起点</div>
      <BottomBar>
        <button type="button" className="btn" onClick={() => { pl.current = createPlacement(graph, grade, PH_TEST_MAX); setPhase('ask'); ask(); }}>开始</button>
        {grade >= 10 && <div className="links"><button type="button" className="link" onClick={() => { update(s => { s.off = 1; }); logEvent({ k: 'phoff' }); setPhase('off'); }}>我不考物理</button></div>}
      </BottomBar>
    </div>
  );
  if (phase === 'off') return (
    <div className="center">
      <div className="ask">好，不排物理</div>
      <div className="line">想学的时候，在“知识地图 · 物理”里打开</div>
      <BottomBar><button type="button" className="btn" onClick={onDone}>继续</button></BottomBar>
    </div>
  );
  if (phase === 'end') return (
    <div className="center">
      <div className="line">物理起点</div>
      <div className="ask">{res}</div>
      <BottomBar><button type="button" className="btn" onClick={onDone}>继续</button></BottomBar>
    </div>
  );
  const c = pl.current, left = Math.min(c.maxQ - c.asked, Math.ceil(Math.log2(Math.max(1, c.hi - c.lo) + 1)) * 2);
  prog.current = Math.max(prog.current, n / (n + Math.max(1, left)));
  return (
    <>
      <Progress value={prog.current} />
      {item ? <Question item={item} onContinue={ask} onAnswer={ok => {
        if (pending.current) return; pending.current = true;
        setN(x => x + 1);
        placementRecord(pl.current, ok);
        logEvent({ k: 'place', pid: item.pid, ok: ok ? 1 : 0 });
        if (!item.gen) update(s => markSeen(s, item.pid, item.id));
      }} /> : <Loading />}
    </>
  );
}
