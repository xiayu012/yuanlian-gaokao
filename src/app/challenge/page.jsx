'use client';
import { Suspense, useRef, useState } from 'react';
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
  // 题只挑一次：做题时记录会变，不能每次重画都换一个知识点（否则题目刚出来就被换掉）
  const chosen = useRef(undefined);
  if (!graph || !st) return <Loading />;
  if (chosen.current === undefined) {
    const { byPoint } = indexGraph(graph);
    chosen.current = pid && byPoint[pid] ? pid : challengePoint(st, graph);
  }
  const p = chosen.current;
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
