'use client';
import { useMemo } from 'react';
import Link from 'next/link';
import { useApp } from '@/lib/store';
import { predictScore, bandOf, BAND_FOCUS, nextLesson } from '@/lib/engine.mjs';
import { Loading } from '@/components/ui';

export default function Score() {
  const { graph, st } = useApp() || {};
  const sc = useMemo(() => (graph && st?.placedAt ? predictScore(st, graph) : null), [graph, st]);
  if (!graph || !st) return <Loading />;
  if (!sc) return <div className="center"><div className="ask">先定级</div><Link className="btn quiet" href="/">去定级</Link></div>;
  return (
    <div className="page">
      <div className="score-big">
        <b>{sc.mid}</b><span>/150</span>
        {sc.low !== sc.high && <div className="range">{sc.low}–{sc.high}</div>}
      </div>
      {((st.grade || 0) >= 10 || (nextLesson(st, graph)?.unit.grade || 12) >= 10) && <div className="focus">现在重点：{BAND_FOCUS[bandOf(st, graph)]}</div>}
      <div className="rows">
        {sc.byUnit.map(u => (
          <div key={u.id} className="row sc">
            <span className="t">{u.title}</span>
            <span className="mini"><i style={{ width: `${Math.round(u.mastery * 100)}%` }} /></span>
            <span className="r">{Math.round(u.score)}<small>/{u.weight}</small></span>
          </div>
        ))}
      </div>
    </div>
  );
}
