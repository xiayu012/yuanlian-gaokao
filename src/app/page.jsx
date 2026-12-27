'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { useApp, loadReal } from '@/lib/store';
import { pickAny, isEn, enLabel, isZh, zhLabel, isPh, phLabel } from '@/lib/plan.mjs';
import { loadEn } from '@/lib/enload';
import { loadZh } from '@/lib/zhload';
import { taskLabel, buildTimetable } from '@/lib/engine.mjs';
import { weakLine } from '@/lib/weak.mjs';
import { GRADE_NAMES } from '@/lib/labels';
import { Loading } from '@/components/ui';
import { nowMs } from '@/lib/clock.mjs';

export default function Home() {
  const { graph, phGraph, st, update } = useApp() || {};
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
  return <Today graph={graph} phGraph={phGraph} st={st} />;
}

function Today({ graph, phGraph, st }) {
  const router = useRouter();
  const [real, setReal] = useState(null);
  const [en, setEn] = useState(null);
  const [zh, setZh] = useState(null);
  const [phReal, setPhReal] = useState(null);
  useEffect(() => { loadReal().then(setReal); loadEn().then(setEn); loadZh().then(setZh); loadReal('ph').then(setPhReal); }, []);
  const v = useMemo(() => {
    const t = pickAny(JSON.parse(JSON.stringify(st)), graph, nowMs(), { hasCalc: !!graph.calc, real, en, zh, ph: phGraph ? { graph: phGraph, real: phReal } : null });
    const tt = buildTimetable(st, graph, 1);
    return { label: isPh(t) ? phLabel(t, phGraph) : isEn(t) ? enLabel(t) : isZh(t) ? zhLabel(t, zh) : t.kind === 'weak' && !t.due ? weakLine(st) || taskLabel(t, graph) : taskLabel(t, graph), lead: tt.lead, kind: t.kind };
  }, [graph, phGraph, st, real, en, zh, phReal]);
  const line = [];
  if (v.kind === 'done') line.push('全部学完了');
  else if (v.label) line.push(v.kind === 'daydone' || v.kind === 'weak' ? v.label : `接下来：${v.label}`);
  if (v.lead < -3) line.push(`落后 ${-v.lead} 节`);
  if ((st.streak?.days || 0) >= 2) line.push(`连续 ${st.streak.days} 天`);
  return (
    <div className="home">
      <button type="button" className="btn hero" onClick={() => router.push('/go')}>继续</button>
      {line.length > 0 && <div className="line">{line.join(' · ')}</div>}
    </div>
  );
}
