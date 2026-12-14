'use client';
import { useRouter } from 'next/navigation';
import { useMemo } from 'react';
import { useApp } from '@/lib/store';
import { nextLesson, dueReviews, challengePoint, buildTimetable } from '@/lib/engine.mjs';
import { GRADE_NAMES } from '@/lib/labels';
import { Loading } from '@/components/ui';

export default function Home() {
  const { graph, st, update } = useApp() || {};
  const router = useRouter();
  if (!graph || !st) return <Loading />;
  if (!st.placedAt) {
    const pick = g => { update(s => { s.grade = g; }); router.push('/placement'); };
    return (
      <div className="pick">
        <div className="ask">你现在几年级？</div>
        <div className="grades">
          {GRADE_NAMES.slice(1).map((g, i) => <button key={g} type="button" onClick={() => pick(i + 1)}>{g.replace('小学', '')}</button>)}
          <button type="button" className="quiet" onClick={() => pick(4)}>说不清</button>
        </div>
      </div>
    );
  }
  return <Today graph={graph} st={st} />;
}

function Today({ graph, st }) {
  const router = useRouter();
  const v = useMemo(() => {
    const next = nextLesson(st, graph);
    const due = dueReviews(st, Date.now(), 99).length;
    const ch = challengePoint(st, graph);
    const tt = buildTimetable(st, graph, 1);
    const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
    const learnedToday = (st.history || []).some(h => h[3] === 'l' && new Date(h[0] + 8 * 3600000).toISOString().slice(0, 10) === today);
    return { next, due, ch, lead: tt.lead, learnedToday };
  }, [graph, st]);
  const { next, due, ch, lead, learnedToday } = v;

  let main = null, second = null;
  const started = !!next && (st.pts[next.id]?.n || 0) > 0;
  if (next) {
    main = { label: started ? `继续：${next.title}` : learnedToday ? '再学一节' : '开始今天的课', href: `/learn/${next.id}` };
    if (due) second = { label: `复习 ${due} 题`, href: '/review' };
    else if (ch && learnedToday) second = { label: '挑战一题', href: `/challenge?p=${ch}` };
  } else if (due) {
    main = { label: `复习 ${due} 题`, href: '/review' };
    if (ch) second = { label: '挑战一题', href: `/challenge?p=${ch}` };
  } else if (ch) main = { label: '挑战一题', href: `/challenge?p=${ch}` };

  const line = [];
  if (next) line.push(started ? '这节还没学完' : learnedToday ? '今天的课上完了' : '今天 1 节课');
  if (due) line.push(`复习 ${due} 题`);
  if (lead < -3) line.push(`落后 ${-lead} 节`);
  if ((st.streak?.days || 0) >= 2) line.push(`连续 ${st.streak.days} 天`);

  return (
    <div className="home">
      {main ? <button type="button" className="btn hero" onClick={() => router.push(main.href)}>{main.label}</button>
        : <div className="ask">全部学完了</div>}
      {line.length > 0 && <div className="line">{line.join(' · ')}</div>}
      {second && <button type="button" className="btn quiet" onClick={() => router.push(second.href)}>{second.label}</button>}
    </div>
  );
}
