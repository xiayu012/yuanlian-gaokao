'use client';
import { useMemo } from 'react';
import Link from 'next/link';
import { useApp } from '@/lib/store';
import { buildTimetable, indexGraph, startOfDay, known, nextLesson, seniorPhase, PHASE_NAMES } from '@/lib/engine.mjs';
import { fmtDate } from '@/lib/labels';
import { Loading } from '@/components/ui';
import { nowMs } from '@/lib/clock.mjs';

export default function Schedule() {
  const { graph, st } = useApp() || {};
  const tt = useMemo(() => (graph && st?.placedAt ? buildTimetable(st, graph, 14) : null), [graph, st]);
  if (!graph || !st) return <Loading />;
  if (!tt) return <div className="center"><div className="ask">先定级</div><Link className="btn quiet" href="/">去定级</Link></div>;
  const { byPoint } = indexGraph(graph);
  const today = startOfDay(nowMs());
  // 高三或主线学完：标出现在是第几轮复习
  const senior = (st.grade || 0) >= 12 || !nextLesson(st, graph);
  const phase = senior ? PHASE_NAMES[seniorPhase(nowMs())] : '';
  const revByDay = {};
  for (const r of Object.values(st.pts)) if (r.rv && (r.s === 'mastered' || r.s === 'placed')) { const d = Math.max(today, startOfDay(r.rv.due)); revByDay[d] = (revByDay[d] || 0) + 1; }
  return (
    <div className="page">
      <div className="h">课表{tt.lead !== 0 && <span className="sub">{tt.lead > 0 ? `快 ${tt.lead} 节` : `慢 ${-tt.lead} 节`}</span>}{phase && <span className="sub">{phase}</span>}</div>
      <div className="rows">
        {tt.upcoming.map(s => {
          const p = byPoint[s.pid];
          return (
            <Link key={s.date} href={`/learn/${s.pid}`} className={`row ${s.date === today ? 'today' : ''}`}>
              <span className="d">{s.date === today ? '今天' : fmtDate(s.date)}</span>
              <span className="t">{p.title}{s.of > 1 ? ` ${s.part}/${s.of}` : ''}</span>
              <span className="r">{known(st, s.pid) ? <i className="ck">✓</i> : revByDay[s.date] ? `复习 ${revByDay[s.date]}` : ''}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
