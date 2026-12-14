'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useApp, logEvent } from '@/lib/store';
import { createPlacement, placementNext, placementRecord, applyPlacement } from '@/lib/engine.mjs';
import { makeItem, Question } from '@/components/Practice';
import { gradeTerm } from '@/lib/labels';
import { Progress, BottomBar, Loading } from '@/components/ui';

// 自适应定级：在课程序列上二分查找"第一个还没掌握的单元"
export default function Placement() {
  const { graph, st, update } = useApp() || {};
  const router = useRouter();
  const pl = useRef(null);
  const [item, setItem] = useState(null);
  const [result, setResult] = useState(null);
  const [n, setN] = useState(0);
  const pending = useRef(false);

  const ask = async () => {
    pending.current = false;
    const idx = placementNext(pl.current);
    if (idx === null) {
      const first = pl.current.lo;
      update(s => applyPlacement(s, graph, first));
      setResult(first); logEvent({ k: 'placed', unit: first, g: st.grade, n: pl.current.asked });
      return;
    }
    const u = graph.units[idx];
    const t = pl.current.tally;
    const p = u.points[(Math.floor(u.points.length / 2) + t[0] + t[1]) % u.points.length];
    setItem(null);
    setItem(await makeItem({ ...st, pts: {}, seen: {} }, p.id, 'placement'));
  };
  useEffect(() => {
    if (!graph || !st || pl.current) return;
    if (!st.grade) { router.replace('/'); return; }
    pl.current = createPlacement(graph, st.grade);
    ask();
  }, [graph, st]); // eslint-disable-line

  if (!graph || !st) return <Loading />;
  if (result !== null) {
    const u = graph.units[result];
    return (
      <div className="center">
        <div className="line">起点</div>
        <div className="ask">{u ? `${gradeTerm(u)} · ${u.title}` : '全部学完了'}</div>
        <BottomBar><button type="button" className="btn" onClick={() => router.push('/')}>开始</button></BottomBar>
      </div>
    );
  }
  // 进度：已答题数 / (已答 + 估计还要的题数)
  const c = pl.current;
  const left = c ? Math.ceil(Math.log2(Math.max(1, c.hi - c.lo) + 1)) * 2 : 10;
  const skip = () => {
    const i = graph.units.findIndex(u => u.grade >= st.grade);
    update(s => applyPlacement(s, graph, Math.max(0, i))); setResult(Math.max(0, i));
  };
  return (
    <>
      <Progress value={n / (n + left)} />
      {item ? <Question item={item} onContinue={ask} onAnswer={ok => {
        if (pending.current) return; pending.current = true;
        setN(x => x + 1);
        placementRecord(pl.current, ok);
        logEvent({ k: 'place', pid: item.pid, ok: ok ? 1 : 0 });
      }} /> : <Loading />}
      <div className="skip"><button type="button" className="link" onClick={skip}>跳过</button></div>
    </>
  );
}
