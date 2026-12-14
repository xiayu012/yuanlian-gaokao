'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useApp } from '@/lib/store';
import { predictScore, dueReviews } from '@/lib/engine.mjs';

// 顶部只有一行：左边是菜单（首页）或 ×（其他页），右边是预测分
export default function Header() {
  const { graph, st, update, reset } = useApp() || {};
  const path = usePathname();
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  const score = useMemo(() => (graph && st?.placedAt ? predictScore(st, graph) : null), [graph, st]);
  const due = useMemo(() => (st?.placedAt ? dueReviews(st, Date.now(), 99).length : 0), [st]);
  const home = path === '/';
  if (home && !st?.placedAt) return null;
  const go = h => { setMenu(false); router.push(h); };
  return (
    <>
      <header className="top">
        <div className="top-in">
          {home
            ? <button type="button" className="icon" aria-label="菜单" onClick={() => setMenu(true)}><span className="burger" />{due > 0 && <i className="dot" />}</button>
            : <button type="button" className="icon" aria-label="关闭" onClick={() => router.push('/')}>×</button>}
          {score && <Link href="/score" className="pred">预测 <b>{score.mid}</b></Link>}
        </div>
      </header>
      {menu && (
        <>
          <div className="sheet-bg" onClick={() => setMenu(false)} />
          <div className="sheet" role="dialog" aria-label="菜单">
            <div className="sheet-in">
              <button type="button" onClick={() => go('/schedule')}>课表</button>
              <button type="button" onClick={() => go('/map')}>知识地图</button>
              <button type="button" onClick={() => go('/score')}>预测分</button>
              <button type="button" onClick={() => { setMenu(false); update(s => { s.placedAt = null; }); router.push('/'); }}>重新定级</button>
              <button type="button" className="quiet" onClick={() => { if (confirm('清空这台设备上的全部学习记录？')) { setMenu(false); reset(); router.push('/'); } }}>清空记录</button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
