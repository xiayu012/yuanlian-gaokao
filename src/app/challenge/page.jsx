'use client';
import { Suspense, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useApp } from '@/lib/store';
import { challengePoint, indexGraph } from '@/lib/engine.mjs';
import Practice from '@/components/Practice';
import { BottomBar, Loading } from '@/components/ui';

export default function ChallengePage() { return <Suspense fallback={<Loading />}><Challenge /></Suspense>; }
function Challenge() {
  const { graph, st } = useApp() || {};
  const sp = useSearchParams();
  const router = useRouter();
  const [pid] = useState(() => sp.get('p'));
  if (!graph || !st) return <Loading />;
  const { byPoint } = indexGraph(graph);
  const p = pid && byPoint[pid] ? pid : challengePoint(st, graph);
  if (!p) return (
    <div className="center">
      <div className="ask">先学会几课</div>
      <BottomBar><button type="button" className="btn" onClick={() => router.push('/')}>好</button></BottomBar>
    </div>
  );
  return (
    <>
      <div className="tag">难题</div>
      <Practice pid={p} mode="challenge" onDone={() => router.push('/')} />
    </>
  );
}
