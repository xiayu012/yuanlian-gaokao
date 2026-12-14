'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo } from 'react';
import { useApp } from '@/lib/store';
import { nextLesson, dueReviews, challengePoint, buildTimetable, indexGraph, predictScore } from '@/lib/engine.mjs';
import { GRADE_NAMES, gradeTerm } from '@/lib/labels';

export default function Home() {
  const { graph, st, update } = useApp() || {};
  const router = useRouter();
  if (!graph || !st) return <div className="mute">加载中…</div>;
  if (!st.placedAt) {
    return (
      <div className="hero">
        <h1>愿联高考</h1>
        <p className="mute">从小学一年级到高三的数学，像学校一样有课表、有进度，但一切由你自己掌控。完全免费。</p>
        <div className="card" style={{ maxWidth: 720, margin: '20px auto', textAlign: 'left' }}>
          <h2>先说说，你现在大概是几年级的数学水平？</h2>
          <p className="mute small">不用准确，接下来会用十几道题帮你找到真正的起点。学过很久忘了也没关系，选你觉得自己大概在的位置。</p>
          <div className="gradepick">
            {GRADE_NAMES.slice(1).map((g, i) => (
              <button key={g} onClick={() => { update(s => { s.grade = i + 1; }); router.push('/placement'); }}>{g}</button>
            ))}
            <button onClick={() => { update(s => { s.grade = 4; }); router.push('/placement'); }}>说不清</button>
          </div>
        </div>
      </div>
    );
  }
  return <Today graph={graph} st={st} />;
}

function Today({ graph, st }) {
  const info = useMemo(() => {
    const next = nextLesson(st, graph);
    const due = dueReviews(st, Date.now(), 99);
    const ch = challengePoint(st, graph);
    const tt = buildTimetable(st, graph, 7);
    const sc = predictScore(st, graph);
    const vals = Object.values(st.pts);
    return { next, due, ch, tt, sc, mastered: vals.filter(r => r.s === 'mastered').length, placed: vals.filter(r => r.s === 'placed').length };
  }, [graph, st]);
  const { byPoint } = indexGraph(graph);
  const { next, due, ch, tt } = info;
  const unitDone = next ? next.unit.points.filter(p => ['mastered', 'placed'].includes(st.pts[p.id]?.s)).length : 0;
  return (
    <div>
      <h1>今天</h1>
      <div className="grid">
        <div className="card">
          <span className="tag">主线</span>
          {next ? <>
            <div className="mute small" style={{ marginTop: 6 }}>{gradeTerm(next.unit)} ·《{next.unit.title}》</div>
            <div className="big">{next.title}</div>
            <div className="meter" style={{ marginTop: 4 }}><span>本单元</span><div className="bar"><i style={{ width: `${unitDone / next.unit.points.length * 100}%` }} /></div><span>{unitDone}/{next.unit.points.length}</span></div>
            <p><Link className="btn" href={`/learn/${next.id}`}>开始上课</Link></p>
          </> : <p className="big">全部学完了！接下来就是复习和挑战。</p>}
        </div>
        <div className="card">
          <span className="tag">复习</span>
          <div className="big">{due.length ? `${due.length} 个知识点到期` : '没有到期的复习'}</div>
          <p className="mute small">学会的东西会按 1、3、7、16、35… 天的间隔回来考你一题，答对就隔得更久，答错就重新巩固。</p>
          {due.length > 0 && <Link className="btn" href="/review">开始复习</Link>}
        </div>
        <div className="card">
          <span className="tag">挑战</span>
          {ch ? <>
            <div className="big">{byPoint[ch].title}</div>
            <p className="mute small">从你最近学会的内容里挑一道难题，看看是不是真的会了。</p>
            <Link className="btn ghost" href={`/challenge?p=${ch}`}>接受挑战</Link>
          </> : <p className="mute">学会几个知识点之后，这里会出现难题挑战。</p>}
        </div>
      </div>
      <div className="card">
        <h2>进度</h2>
        <p>已经掌握 <b>{info.mastered}</b> 个知识点，定级时跳过 <b>{info.placed}</b> 个（复习时会抽查）。连续学习 <b>{st.streak?.days || 0}</b> 天。</p>
        <p className="mute small">
          {tt.lead > 0 ? `比学校进度快 ${tt.lead} 节课。` : tt.lead < 0 ? `比学校进度慢 ${-tt.lead} 节课。` : '和学校进度一致。'}
          学校节奏是周一到周五每天一节数学课，<Link href="/schedule">看课表</Link>。
        </p>
      </div>
    </div>
  );
}
