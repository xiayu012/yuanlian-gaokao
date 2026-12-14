'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useApp } from '@/lib/store';
import { nextLesson } from '@/lib/engine.mjs';
import { GRADE_NAMES } from '@/lib/labels';

export default function MapPage() {
  const { graph, st, update, reset } = useApp() || {};
  const router = useRouter();
  const next = useMemo(() => (graph && st ? nextLesson(st, graph) : null), [graph, st]);
  const [open, setOpen] = useState(null);
  if (!graph || !st) return <div className="mute">加载中…</div>;
  const grades = [...new Set(graph.units.map(u => u.grade))];
  const cur = open ?? next?.unit.grade ?? st.grade ?? 1;
  const cls = id => st.pts[id]?.s || 'new';
  return (
    <div>
      <h1>知识地图</h1>
      <p className="mute small">人教版数学，从小学一年级到高二学完全部新课（高三是复习）。深绿＝已掌握，浅绿＝定级跳过（会抽查），黄＝正在学，橙框＝下一课。任何知识点都可以点进去直接学。</p>
      <div className="chips" style={{ marginBottom: 12 }}>
        {grades.map(g => <button key={g} className={`chip ${g === cur ? 'mastered' : ''}`} onClick={() => setOpen(g)}>{GRADE_NAMES[g]}</button>)}
      </div>
      {graph.units.filter(u => u.grade === cur).map(u => {
        const m = u.points.filter(p => ['mastered', 'placed'].includes(cls(p.id))).length;
        return (
          <div className="card" key={u.id}>
            <div><b>{u.term}学期 ·《{u.title}》</b> <span className="mute small">{m}/{u.points.length}{u.gaokao ? ` · 高考约 ${u.gaokao} 分` : ''}</span></div>
            <div className="chips" style={{ marginTop: 8 }}>
              {u.points.map(p => <Link key={p.id} href={`/learn/${p.id}`} className={`chip ${cls(p.id)} ${next?.id === p.id ? 'next' : ''}`}>{p.title}</Link>)}
            </div>
          </div>
        );
      })}
      <div className="card small">
        <b>重新定级</b>
        <p className="mute">觉得起点不对？可以重新做一次定级。已经学会的知识点会保留。</p>
        <button className="btn ghost small" onClick={() => { update(s => { s.placedAt = null; }); router.push('/'); }}>重新定级</button>
        <button className="btn ghost small" style={{ marginLeft: 8 }} onClick={() => { if (confirm('清空这台设备上的全部学习记录？')) { reset(); router.push('/'); } }}>清空记录</button>
        <p className="mute">学习记录只存在这台设备的浏览器里，不需要注册。</p>
      </div>
    </div>
  );
}
