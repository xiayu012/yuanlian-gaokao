'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/lib/store';
import { nextLesson } from '@/lib/engine.mjs';
import { GRADE_NAMES } from '@/lib/labels';
import { Loading } from '@/components/ui';

const SHORT = ['', '一年级', '二年级', '三年级', '四年级', '五年级', '六年级', '初一', '初二', '初三', '高一', '高二', '高三'];

export default function MapPage() {
  const { graph, st } = useApp() || {};
  const next = useMemo(() => (graph && st ? nextLesson(st, graph) : null), [graph, st]);
  const [open, setOpen] = useState(null);
  if (!graph || !st) return <Loading />;
  const grades = [...new Set(graph.units.map(u => u.grade))];
  const cur = open ?? next?.unit.grade ?? st.grade ?? 1;
  const cls = id => st.pts[id]?.s || 'new';
  return (
    <div className="page">
      <div className="gchips">
        {grades.map(g => <button key={g} type="button" className={g === cur ? 'on' : ''} onClick={() => setOpen(g)} title={GRADE_NAMES[g]}>{SHORT[g] || GRADE_NAMES[g]}</button>)}
      </div>
      {graph.units.filter(u => u.grade === cur).map(u => (
        <div className="unit" key={u.id}>
          <div className="unit-t">{u.title}</div>
          <div className="pchips">
            {u.points.map(p => <Link key={p.id} href={`/learn/${p.id}`} className={`pc ${cls(p.id)} ${next?.id === p.id ? 'next' : ''}`}>{p.title}</Link>)}
          </div>
        </div>
      ))}
    </div>
  );
}
