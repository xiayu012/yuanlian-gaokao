'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useApp } from '@/lib/store';
import { predictScore, dueReviews, buildTimetable, nextLesson } from '@/lib/engine.mjs';
import { useMemo } from 'react';

export default function Header() {
  const { graph, st } = useApp() || {};
  const path = usePathname();
  const score = useMemo(() => (graph && st?.placedAt ? predictScore(st, graph) : null), [graph, st]);
  const nav = [['/', '今天'], ['/schedule', '课表'], ['/map', '知识地图'], ['/score', '预测分']];
  return (
    <>
      <header className="top">
        <div className="top-in">
          <Link href="/" className="logo">愿联<b>高考</b></Link>
          <nav>{nav.map(([h, t]) => <Link key={h} href={h} className={path === h ? 'on' : ''}>{t}</Link>)}</nav>
          {score && (
            <Link href="/score" className="score" title="按你已经掌握的高考考点估算">
              <span>高考数学预测</span>
              <strong>{score.low === score.high ? score.mid : `${score.low}–${score.high}`}</strong>
              <em>/150</em>
            </Link>
          )}
        </div>
      </header>
      <Reminders />
    </>
  );
}

// 页面内提醒（不发推送）：今天的课、到期复习、和学校进度比快还是慢
function Reminders() {
  const { graph, st } = useApp() || {};
  const path = usePathname();
  const msg = useMemo(() => {
    if (!graph || !st?.placedAt) return null;
    const out = [];
    const due = dueReviews(st, Date.now(), 99).length;
    const next = nextLesson(st, graph);
    const tt = buildTimetable(st, graph, 1);
    const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
    const learnedToday = (st.history || []).some(h => h[3] === 'l' && new Date(h[0] + 8 * 3600000).toISOString().slice(0, 10) === today);
    if (next && !learnedToday) out.push({ href: `/learn/${next.id}`, text: `今天的数学课还没上：${next.title}` });
    if (due) out.push({ href: '/review', text: `有 ${due} 个知识点到了复习时间` });
    if (tt.lead < -3) out.push({ href: '/schedule', text: `比学校进度慢了 ${-tt.lead} 节课，今天可以多上一节` });
    return out;
  }, [graph, st]);
  if (!msg?.length || path.startsWith('/placement')) return null;
  return (
    <div className="remind"><div className="remind-in">
      {msg.map(m => <Link key={m.href + m.text} href={m.href}>🔔 {m.text}</Link>)}
    </div></div>
  );
}
