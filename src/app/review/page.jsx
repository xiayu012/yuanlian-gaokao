'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/lib/store';
import { dueReviews, indexGraph } from '@/lib/engine.mjs';
import Practice from '@/components/Practice';

const PER_SESSION = 10;
export default function Review() {
  const { graph, st } = useApp() || {};
  const [queue, setQueue] = useState(null);
  const [i, setI] = useState(0);
  const [stats, setStats] = useState({ ok: 0, n: 0 });
  const due = useMemo(() => (st ? dueReviews(st, Date.now(), 99) : []), [st]);
  useEffect(() => { if (st && !queue) setQueue(dueReviews(st, Date.now(), PER_SESSION)); }, [st, queue]);
  if (!graph || !st || !queue) return <div className="mute">加载中…</div>;
  const { byPoint } = indexGraph(graph);
  const q = queue;
  if (!q.length) return <div className="card"><h1>复习</h1><p>现在没有到期的复习。学会的知识点会在 1、3、7、16、35… 天后回来考你一题。</p><Link className="btn" href="/">回到今天</Link></div>;
  if (i >= q.length) return (
    <div className="card celebrate">
      <div className="big">这一轮复习完了</div>
      <p>{stats.n} 题对了 {stats.ok} 题。{stats.ok < stats.n ? '答错的知识点已经放回主线，会重新巩固。' : '全部记得，下次复习会隔得更久。'}</p>
      {due.length > 0 ? <button className="btn" onClick={() => { setQueue(null); setI(0); setStats({ ok: 0, n: 0 }); }}>再来一轮（还剩 {due.length} 个）</button> : <Link className="btn" href="/">回到今天</Link>}
    </div>
  );
  const pid = q[i];
  return (
    <div>
      <h1>复习 <span className="mute small">{i + 1}/{q.length}</span></h1>
      <div className="card">
        <div className="mute small">{byPoint[pid]?.unit.title} · {byPoint[pid]?.title}</div>
        <Practice key={pid + i} pid={pid} mode="review" onResult={ok => setStats(s => ({ ok: s.ok + (ok ? 1 : 0), n: s.n + 1 }))} onDone={() => setI(i + 1)} />
      </div>
    </div>
  );
}
