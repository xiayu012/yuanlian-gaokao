'use client';
import { useMemo } from 'react';
import Link from 'next/link';
import { useApp } from '@/lib/store';
import { buildTimetable, indexGraph, startOfDay, DAY, known } from '@/lib/engine.mjs';
import { fmtDate, gradeTerm } from '@/lib/labels';

export default function Schedule() {
  const { graph, st } = useApp() || {};
  const tt = useMemo(() => (graph && st?.placedAt ? buildTimetable(st, graph, 21) : null), [graph, st]);
  if (!graph || !st) return <div className="mute">加载中…</div>;
  if (!tt) return <div className="card">先做完定级，才能排课表。<Link href="/">去定级</Link></div>;
  const { byPoint } = indexGraph(graph);
  const today = startOfDay(Date.now());
  // 未来每天的到期复习数
  const revByDay = {};
  for (const r of Object.values(st.pts)) if (r.rv && (r.s === 'mastered' || r.s === 'placed')) { const d = Math.max(today, startOfDay(r.rv.due)); revByDay[d] = (revByDay[d] || 0) + 1; }
  return (
    <div>
      <h1>课表</h1>
      <p className="mute small">照搬学校的节奏：周一到周五每天一节数学新课，每个单元的课时数按教材来。你可以比课表快，也可以慢；落后太多时页面上方会提醒你。</p>
      <div className="card">
        <p>{tt.lead > 0 ? `你比学校进度快 ${tt.lead} 节课。` : tt.lead < 0 ? `你比学校进度慢 ${-tt.lead} 节课。` : '你和学校进度一致。'}</p>
        <table className="tt">
          <thead><tr><th>日期</th><th>数学课</th><th>单元</th><th>复习</th></tr></thead>
          <tbody>
            {tt.upcoming.map(s => {
              const p = byPoint[s.pid];
              const k = known(st, s.pid);
              return (
                <tr key={s.date} className={s.date === today ? 'today' : ''}>
                  <td>{fmtDate(s.date)}{s.date === today ? '（今天）' : ''}</td>
                  <td><Link href={`/learn/${s.pid}`}>{p.title}</Link>{s.of > 1 ? <span className="mute small">（{s.part}/{s.of}）</span> : ''}{k ? <span className="tag" style={{ marginLeft: 6 }}>已学会</span> : ''}</td>
                  <td className="small mute">{gradeTerm(p.unit)}《{p.unit.title}》</td>
                  <td className="small">{revByDay[s.date] ? `${revByDay[s.date]} 个` : ''}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mute small">周末没有新课，适合补进度和复习。</p>
      </div>
    </div>
  );
}
