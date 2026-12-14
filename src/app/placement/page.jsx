'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useApp, logEvent } from '@/lib/store';
import { createPlacement, placementNext, placementRecord, applyPlacement, markSeen, nextLesson } from '@/lib/engine.mjs';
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
  const maxProg = useRef(0);

  const ask = async () => {
    pending.current = false;
    const idx = placementNext(pl.current);
    if (idx === null) {
      const first = pl.current.lo;
      let nl = null;
      update(s => { applyPlacement(s, graph, first); nl = nextLesson(s, graph); });
      setResult({ first, nl }); logEvent({ k: 'placed', unit: first, g: st.grade, n: pl.current.asked });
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
    // 起点 = 系统排的第一节新课（基础课都会了就是高考题型课）
    const p = result.nl;
    const where = p ? (p.kind === 'type' ? `高考题型 · ${p.title}` : `${gradeTerm(p.unit)} · ${p.unit.title}`) : '全部学完了';
    return (
      <div className="center">
        <div className="line">起点</div>
        <div className="ask">{where}</div>
        <BottomBar><button type="button" className="btn" onClick={() => router.push('/go')}>开始</button></BottomBar>
      </div>
    );
  }
  // 进度：已答题数 / (已答 + 估计还要的题数)
  const c = pl.current;
  const left = c ? Math.ceil(Math.log2(Math.max(1, c.hi - c.lo) + 1)) * 2 : 10;
  // 进度条只往前走，不倒退
  const shown = Math.max(maxProg.current, n / (n + left));
  maxProg.current = shown;
  return (
    <>
      <Progress value={shown} />
      {item ? <Question item={item} onContinue={ask} onAnswer={ok => {
        if (pending.current) return; pending.current = true;
        setN(x => x + 1);
        placementRecord(pl.current, ok);
        logEvent({ k: 'place', pid: item.pid, ok: ok ? 1 : 0 });
        if (!item.gen) update(s => markSeen(s, item.pid, item.id)); // 定级做过的题，之后练习先不再出
      }} /> : <Loading />}
    </>
  );
}
