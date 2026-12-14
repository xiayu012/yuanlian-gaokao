'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '@/lib/store';
import { dueReviews } from '@/lib/engine.mjs';
import Practice from '@/components/Practice';
import { Progress, BottomBar, Loading } from '@/components/ui';

const PER_SESSION = 10;
export default function Review() {
  const { graph, st } = useApp() || {};
  const router = useRouter();
  const [queue, setQueue] = useState(null);
  const [i, setI] = useState(0);
  const [stats, setStats] = useState({ ok: 0, n: 0 });
  const due = useMemo(() => (st ? dueReviews(st, Date.now(), 99) : []), [st]);
  useEffect(() => { if (st && !queue) setQueue(dueReviews(st, Date.now(), PER_SESSION)); }, [st, queue]);
  if (!graph || !st || !queue) return <Loading />;
  if (!queue.length) return (
    <div className="center">
      <div className="ask">没有要复习的</div>
      <BottomBar><button type="button" className="btn" onClick={() => router.push('/')}>好</button></BottomBar>
    </div>
  );
  if (i >= queue.length) return (
    <div className="center">
      <div className="mark ok">✓</div>
      <div className="ask">{stats.ok} / {stats.n}</div>
      <BottomBar>
        {due.length > 0
          ? <button type="button" className="btn" onClick={() => { setQueue(null); setI(0); setStats({ ok: 0, n: 0 }); }}>再来 {Math.min(due.length, PER_SESSION)} 题</button>
          : <button type="button" className="btn" onClick={() => router.push('/')}>完成</button>}
        {due.length > 0 && <div className="links"><button type="button" className="link" onClick={() => router.push('/')}>先到这里</button></div>}
      </BottomBar>
    </div>
  );
  const pid = queue[i];
  return (
    <>
      <Progress value={i / queue.length} />
      <Practice key={pid + i} pid={pid} mode="review" onResult={ok => setStats(s => ({ ok: s.ok + (ok ? 1 : 0), n: s.n + 1 }))} onDone={() => setI(i + 1)} />
    </>
  );
}
