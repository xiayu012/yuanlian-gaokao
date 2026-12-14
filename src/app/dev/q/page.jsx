'use client';
// 开发用：直接打开某一道题（/dev/q?pid=…&qid=…），看这道题在学生那里长什么样
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Question } from '@/components/Practice';
import { Loading } from '@/components/ui';
import { useApp, loadUnit } from '@/lib/store';
import { unitOf, indexGraph } from '@/lib/engine.mjs';
import { pointKeys } from '@/lib/mathinput';

export default function DevQuestion() {
  const { graph } = useApp() || {};
  const router = useRouter();
  const [item, setItem] = useState(null);
  const [miss, setMiss] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const pid = q.get('pid'), qid = q.get('qid');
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
  const hs = !!m && m.unit.grade >= 10;
  return (
    <Question item={item} onAnswer={() => {}} meta={{ hs, label: item.src || m?.title || '' }}
      onContinue={() => router.push('/dev/features')} continueLabel="回到功能列表" />
  );
}
