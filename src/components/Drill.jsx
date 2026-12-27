'use client';
// 按“方法/题型”刷一道真高考题：系统挑方法，这里从这个方法的真题里挑一道没做过的（整卷实战要用的卷子留着不拿）。
// 做完记到 st.meth：连对 3 题且 2 题在时间内算熟；错了 3 天后换一道同方法的题重做。
import { useEffect, useMemo, useRef, useState } from 'react';
import { Question } from './Practice';
import { Loading } from './ui';
import { useApp, loadRealMethod, loadRealPaper, logEvent } from '@/lib/store';
import { recordMethod, bandOf } from '@/lib/engine.mjs';
import { targetSec } from '@/lib/scoring.mjs';
import { enqueue } from '@/lib/weak.mjs';
import { nowMs } from '@/lib/clock.mjs';
import { baseKeys, itemKeys, completeGroups, sortKeys } from '@/lib/mathinput';
import { physKeys } from '@/lib/phys.mjs';

// 高中键盘：固定键 + 这道题答案用到的字母、三角函数（和别的高中题一样，不因题而透露答案形式）
export const realKeys = q => q.ph ? physKeys(q, 12) : sortKeys(completeGroups(q.type === 'fill' ? itemKeys(q, new Set(baseKeys('g12a'))) : new Set(baseKeys('g12a'))));

const SEEN_MAX = 4000;
export const realId = (slug, q) => `${slug}#${q}`;

// 从引用里挑一道：没做过的、难度在这个分数段够得着的、主方法就是它的、年份新的优先
export function pickRef(refs, { seen, exam, band, avoid }) {
  const maxD = band >= 3 ? 5 : band === 2 ? 4 : 3;
  const usable = refs.filter(r => !exam.has(r[0]) && realId(r[0], r[1]) !== avoid);
  if (!usable.length) return null;
  const year = r => r[3] > 1900 ? r[3] : +(String(r[0]).match(/\d{4}/) || [])[0] || 2000;
  // 逐题读过、知道用到哪几步的真题先出：万一做错，能直接问到那几步（r[5] 由 build-content 标上）
  const known = usable.some(r => r[5]);
  const rank = r => (known && !r[5] ? 8 : 0) + (seen.has(realId(r[0], r[1])) ? 100 : 0) + ((r[4] || 3) > maxD ? 20 : 0) + (r[2] ? 0 : 5) + (2026 - year(r)) * 0.25 + Math.random() * 3;
  return usable.slice().sort((a, b) => rank(a) - rank(b))[0];
}

export default function Drill({ mid, real, onDone }) {
  const { st, graph, update } = useApp();
  const [item, setItem] = useState(null);
  const [failed, setFailed] = useState(false);
  const stRef = useRef(st); stRef.current = st;
  const band = useMemo(() => (graph ? bandOf(st, graph) : 1), [graph]); // eslint-disable-line
  const meth = useMemo(() => Object.fromEntries((real?.methods || []).map(m => [m.id, m])), [real]);
  useEffect(() => {
    let on = true;
    (async () => {
      const refs = await loadRealMethod(mid);
      const s = stRef.current;
      const exam = new Set((real?.papers || []).filter(p => p.exam).map(p => p.s));
      const r = pickRef(refs, { seen: new Set(s.realSeen || []), exam, band, avoid: s.meth?.[mid]?.wq });
      if (!r) { if (on) setFailed(true); return; }
      const paper = await loadRealPaper(r[0]);
      const q = paper.qs.find(x => x.q === r[1]);
      if (!q) { if (on) setFailed(true); return; }
      const names = (q.m || []).slice(0, 2).map(id => meth[id]?.name).filter(Boolean);
      if (on) setItem({ ...q, id: realId(r[0], r[1]), src: q.src || `${paper.title} 第 ${q.q} 题`, mnames: names, keys: realKeys(q) });
    })().catch(() => on && setFailed(true));
    return () => { on = false; };
  }, [mid]); // eslint-disable-line
  // 这个方法暂时没有能做的题：直接往下走
  useEffect(() => { if (failed) onDone?.(); }, [failed]); // eslint-disable-line
  if (!item) return <Loading />;
  const onAnswer = (ok, _input, info = {}) => {
    // 压轴大题：还没到冲压轴的分数段时，第一问做对就算这题达标
    const okM = ok || (item.type === 'steps' && (item.d || 3) >= 4 && band < 3 && !!info.part1);
    const target = item.xsec ? Math.max(60, Math.min(targetSec(item), item.xsec * 1.5)) : targetSec(item);
    const fast = okM && (info.ms || 0) / 1000 <= target;
    update(s => {
      s.realSeen = [...(s.realSeen || []).filter(x => x !== item.id), item.id].slice(-SEEN_MAX);
      const r = recordMethod(s, mid, okM, { fast, now: nowMs() });
      if (!okM) r.wq = item.id;
      for (const m of item.m || []) if (m !== mid) recordMethod(s, m, okM, { main: false, now: nowMs() });
      // 做错了：下一件事就是找出卡在哪
      if (!okM && real?.weak) enqueue(s, real, { mid, qm: item.m, qid: item.id, skip: !!info.skipped, d: item.d, now: nowMs() });
    });
    logEvent({ k: 'ans', real: item.id, mid, ok: okM ? 1 : 0, m: 'drill', d: item.d || 0, ms: info.ms || 0, sc: info.score ?? null });
  };
  return (
    <Question item={item} onAnswer={onAnswer} meta={{ hs: true, label: item.src, pts: item.pts, title: item.src }}
      onContinue={() => onDone?.()} continueLabel="继续" />
  );
}
