'use client';
import { useMemo } from 'react';
import Link from 'next/link';
import { useApp } from '@/lib/store';
import { predictScore } from '@/lib/engine.mjs';

export default function Score() {
  const { graph, st } = useApp() || {};
  const sc = useMemo(() => (graph && st?.placedAt ? predictScore(st, graph) : null), [graph, st]);
  if (!graph || !st) return <div className="mute">加载中…</div>;
  if (!sc) return <div className="card">做完定级就能看到预测分。<Link href="/">去定级</Link></div>;
  return (
    <div>
      <h1>高考数学预测分</h1>
      <div className="card celebrate">
        <div className="big" style={{ fontSize: 40 }}>{sc.low === sc.high ? sc.mid : `${sc.low} – ${sc.high}`} <span className="mute" style={{ fontSize: 18 }}>/ 150</span></div>
        <p className="mute small">每学会一个高考考点，分数就往上走；做的题越多，区间越窄。</p>
      </div>
      <div className="card">
        <h2>每一章能拿多少</h2>
        <table className="tt">
          <thead><tr><th>章节</th><th>高考约占</th><th>你的掌握</th><th>预计得分</th></tr></thead>
          <tbody>
            {sc.byUnit.map(u => (
              <tr key={u.id}>
                <td>{u.title}</td><td>{u.weight}</td>
                <td><div className="bar" style={{ width: 120 }}><i style={{ width: `${Math.round(u.mastery * 100)}%` }} /></div></td>
                <td>{u.score.toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card small mute">
        <b>怎么算的</b>
        <p>高考数学 150 分按新高考卷各章节的常见分值分配。每章得分＝该章分值 × 你在这一章所有知识点上的掌握度。掌握度只来自你真实做题的对错（用“贝叶斯知识追踪”估计），定级跳过的知识点先按 85% 计，复习抽查后再修正。区间表示不确定性：证据越多越窄。这只是估计，不代表真实考试成绩。</p>
      </div>
    </div>
  );
}
