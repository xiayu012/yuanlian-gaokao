'use client';
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { useApp } from '@/lib/store';
import { challengePoint, indexGraph } from '@/lib/engine.mjs';
import Practice from '@/components/Practice';

export default function ChallengePage() { return <Suspense fallback={<div className="mute">加载中…</div>}><Challenge /></Suspense>; }
function Challenge() {
  const { graph, st } = useApp() || {};
  const sp = useSearchParams();
  const router = useRouter();
  const [pid] = useState(() => sp.get('p'));
  const [done, setDone] = useState(null);
  if (!graph || !st) return <div className="mute">加载中…</div>;
  const { byPoint } = indexGraph(graph);
  const p = pid && byPoint[pid] ? pid : challengePoint(st, graph);
  if (!p) return <div className="card"><p>先学会几个知识点，挑战才会出现。</p><Link className="btn" href="/">回到今天</Link></div>;
  return (
    <div>
      <h1>挑战</h1>
      <div className="card">
        <div className="mute small">{byPoint[p].unit.title} · {byPoint[p].title} · 难题</div>
        <Practice pid={p} mode="challenge" onResult={ok => setDone(ok)} onDone={() => router.push('/')} />
        {done !== null && <p className="small mute" style={{ marginTop: 8 }}>{done ? '漂亮，这个知识点是真的会了。' : '没关系，这个知识点的掌握度已经下调，之后会多练几道。'}</p>}
      </div>
    </div>
  );
}
