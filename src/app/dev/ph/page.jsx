'use client';
// 开发用：把物理互动图排在一页里看
// /dev/ph?u=phab05,phab06 这些单元的“动手看”；?svg=phab05 配图；?grid=0 全部互动图每屏 8 张（宽屏），grid=8 接着看
import { useEffect, useState } from 'react';
import Rich from '@/components/Rich';
import Explore from '@/components/explore';
import { loadUnit, useApp } from '@/lib/store';

export default function DevPh() {
  const { phGraph } = useApp() || {};
  const [list, setList] = useState([]);
  const [grid, setGrid] = useState(false);
  useEffect(() => {
    if (!phGraph) return;
    const q = new URLSearchParams(location.search), g = q.get('grid'), svg = q.get('svg');
    const us = g != null && !svg && !q.get('u') ? phGraph.units.map(u => u.id) : (q.get('u') || svg || 'phab05').split(',');
    Promise.all(us.map(u => loadUnit(u))).then(ds => {
      let l = ds.flatMap(d => [...d.points, ...(d.types || [])].flatMap(p => (svg
        ? (p.questions || []).filter(x => x.svg).map(x => ({ id: `${p.id} ${x.id}`, svg: x.svg, body: x.stem }))
        : (p.ways || []).filter(w => w.explore).map(w => ({ id: `${p.id} ${w.explore.kind} ${w.explore.mode || ''}`, explore: w.explore, title: w.title, body: w.body })))));
      if (g != null) {
        const seen = new Set();
        if (!svg) l = l.filter(x => { const k = JSON.stringify(x.explore); if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => (a.explore.kind === 'graph') - (b.explore.kind === 'graph') || a.explore.kind.localeCompare(b.explore.kind));
        l = l.slice(+g, +g + (+q.get('n') || 8));
        setGrid(true);
      }
      setList(l);
    });
  }, [phGraph]);
  return (
    <div style={grid ? { position: 'absolute', left: 0, top: 0, width: '100vw', display: 'flex', flexWrap: 'wrap', gap: 10, background: '#fff', zIndex: 50 } : { maxWidth: 480, margin: '0 auto', padding: 12 }}>
      {list.map((x, i) => (
        <div key={x.id + i} style={grid ? { width: 375, border: '1px solid #ccc', padding: 8 } : { borderBottom: '2px solid #1f6f5c', padding: '10px 0' }}>
          <div style={{ fontSize: 12, color: '#8a938e' }}>{x.id}</div>
          {x.explore ? <Explore e={x.explore} /> : <div className="diagram" dangerouslySetInnerHTML={{ __html: x.svg }} />}
          {(!grid || x.svg) && <div style={grid ? { fontSize: 12 } : null}><Rich text={x.body} /></div>}
        </div>
      ))}
    </div>
  );
}
