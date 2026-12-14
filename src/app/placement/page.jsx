'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useApp, logEvent } from '@/lib/store';
import { createPlacement, placementNext, placementRecord, applyPlacement } from '@/lib/engine.mjs';
import { makeItem, Question } from '@/components/Practice';
import { gradeTerm, GRADE_NAMES } from '@/lib/labels';

// 自适应定级：在课程序列上二分查找"第一个还没掌握的单元"
export default function Placement() {
  const { graph, st, update } = useApp() || {};
  const router = useRouter();
  const pl = useRef(null);
  const [item, setItem] = useState(null);
  const [unit, setUnit] = useState(null);
  const [answered, setAnswered] = useState(false);
  const [result, setResult] = useState(null);
  const [n, setN] = useState(0);
  const pending = useRef(false);

  const ask = async () => {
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
    setUnit(u); setAnswered(false);
    setItem(await makeItem({ ...st, pts: {}, seen: {} }, p.id, 'placement'));
  };
  useEffect(() => {
    if (!graph || !st || pl.current) return;
    if (!st.grade) { router.replace('/'); return; }
    pl.current = createPlacement(graph, st.grade);
    ask();
  }, [graph, st]); // eslint-disable-line

  if (!graph || !st) return <div className="mute">加载中…</div>;
  if (result !== null) {
    const u = graph.units[result];
    return (
      <div className="card celebrate">
        <div className="mute">定级完成，一共做了 {pl.current?.asked} 题</div>
        {u ? <>
          <div className="big">你的起点：{gradeTerm(u)}《{u.title}》</div>
          <p className="mute">之前的内容先算你会，之后复习时会抽查；如果抽查发现没掌握，会自动退回去补上。</p>
        </> : <div className="big">所有内容你都会了，直接进入高三复习和挑战。</div>}
        <p><Link className="btn" href="/">进入今天的学习</Link></p>
      </div>
    );
  }
  return (
    <div style={{ maxWidth: 720, margin: '0 auto' }}>
      <h1>找到你的起点</h1>
      <p className="mute small">你选的是 {GRADE_NAMES[st.grade]}。会就做，不会就随便填一个交上去，不扣任何分，只是为了找准位置。已做 {n} 题。</p>
      <div className="card">
        {unit && <div className="mute small" style={{ marginBottom: 6 }}>{gradeTerm(unit)}《{unit.title}》</div>}
        {item ? <Question item={item} onAnswer={ok => {
          if (pending.current) return; pending.current = true;
          setAnswered(true); setN(x => x + 1);
          placementRecord(pl.current, ok);
          logEvent({ k: 'place', pid: item.pid, ok: ok ? 1 : 0 });
        }} /> : <div className="mute">出题中…</div>}
        {answered && <p><button className="btn" onClick={() => { pending.current = false; ask(); }}>下一题 →</button></p>}
      </div>
      <p className="small"><button className="btn ghost small" onClick={() => {
        // 不想测：直接从选的年级开头开始
        const i = graph.units.findIndex(u => u.grade >= st.grade);
        update(s => applyPlacement(s, graph, Math.max(0, i))); setResult(Math.max(0, i));
      }}>跳过定级，直接从{GRADE_NAMES[st.grade]}开头学</button></p>
    </div>
  );
}
