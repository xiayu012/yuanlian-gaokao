'use client';
// 开发用：直接打开某一道题（/dev/q?pid=…&qid=…），看这道题在学生那里长什么样
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Question } from '@/components/Practice';
import { Loading } from '@/components/ui';
import { useApp, loadUnit, loadReal, loadRealPaper } from '@/lib/store';
import { realKeys, realId } from '@/components/Drill';
import { unitOf, indexGraph } from '@/lib/engine.mjs';
import { pointKeys } from '@/lib/mathinput';

export default function DevQuestion() {
  const { graph } = useApp() || {};
  const router = useRouter();
  const [item, setItem] = useState(null);
  const [miss, setMiss] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const pid = q.get('pid'), qid = q.get('qid'), slug = q.get('real');
    // 真高考题：/dev/q?real=<试卷>&q=<题号>
    if (slug) {
      Promise.all([loadRealPaper(slug), loadReal()]).then(([P, R]) => {
        const it = P.qs.find(x => String(x.q) === q.get('q')) || P.qs[0];
        const names = Object.fromEntries((R?.methods || []).map(m => [m.id, m.name]));
        setItem({ ...it, id: realId(slug, it.q), real: 1, src: `${P.title} 第 ${it.q} 题`, mnames: (it.m || []).slice(0, 2).map(m => names[m]).filter(Boolean), keys: realKeys(it) });
      }).catch(() => setMiss(true));
      return;
    }
    if (!pid) { setMiss(true); return; }
    loadUnit(unitOf(pid)).then(ud => {
      const p = ud.points.find(x => x.id === pid);
      const it = p && (p.questions.find(x => x.id === qid) || p.questions[0]);
      if (!it) { setMiss(true); return; }
      setItem({ ...it, pid, keys: pointKeys(p) });
    }).catch(() => setMiss(true));
  }, []);
  if (miss) return <div className="center"><div className="ask">没有这道题</div></div>;
  if (!item || !graph) return <Loading />;
  const m = indexGraph(graph).byPoint[item.pid];
  const hs = item.real ? true : !!m && m.unit.grade >= 10;
  return (
    <Question item={item} onAnswer={() => {}} meta={{ hs, label: item.src || m?.title || '', pts: item.pts }}
      onContinue={() => router.push('/dev/features')} continueLabel="回到功能列表" />
  );
}
