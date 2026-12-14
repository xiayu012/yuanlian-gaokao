'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '@/lib/store';
import { predictScore } from '@/lib/engine.mjs';
import Chat from '@/components/Chat';

// 顶部只有一行：左边是菜单（首页）或 ×（其他页），右边是预测分
export default function Header() {
  const { graph, st, update, reset } = useApp() || {};
  const path = usePathname();
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  const [sure, setSure] = useState(false);
  const score = useMemo(() => (graph && st?.placedAt ? predictScore(st, graph) : null), [graph, st]);
  // 菜单打开时按 Esc 关掉（点空白处也关）
  useEffect(() => {
    if (!menu) return;
    const k = e => { if (e.key === 'Escape') { setMenu(false); setSure(false); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [menu]);
  const home = path === '/';
  if (home && !st?.placedAt) return null;
  const close = () => { setMenu(false); setSure(false); };
  const go = h => { close(); router.push(h); };
  return (
    <>
      <header className="top">
        <div className="top-in">
          {home
            ? <button type="button" className="icon" aria-label="菜单" onClick={() => setMenu(true)}><span className="burger" /></button>
            : <button type="button" className="icon" aria-label="关闭" onClick={() => router.push('/')}>×</button>}
          <div className="top-r">
            <Chat />
            {score && <Link href="/score" className="pred">预测 <b>{score.mid}</b></Link>}
          </div>
        </div>
      </header>
      {menu && (
        <>
          <div className="sheet-bg" onClick={close} />
          <div className="sheet" role="dialog" aria-label="菜单">
            <div className="sheet-in">
              <button type="button" onClick={() => go('/schedule')}>课表</button>
              <button type="button" onClick={() => go('/map')}>知识地图</button>
              <button type="button" onClick={() => go('/score')}>预测分</button>
              <button type="button" onClick={() => { close(); update(s => { s.placedAt = null; }); router.push('/'); }}>重新定级</button>
              <button type="button" className={sure ? 'danger' : 'quiet'} onClick={() => { if (!sure) { setSure(true); return; } close(); reset(); router.push('/'); }}>{sure ? '再点一次，清空全部学习记录' : '清空记录'}</button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
