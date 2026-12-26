'use client';
// 开发用：把物理互动图排在一页里看（/dev/ph?u=phab05,phab06 看这些单元的“动手看”；/dev/ph?svg=phab05 看配图）
import { useEffect, useState } from 'react';
import Rich from '@/components/Rich';
import Explore from '@/components/explore';
import { loadUnit } from '@/lib/store';

export default function DevPh() {
  const [list, setList] = useState([]);
  useEffect(() => {
    const q = new URLSearchParams(location.search), us = (q.get('u') || q.get('svg') || 'phab05').split(',');
    Promise.all(us.map(u => loadUnit(u))).then(ds => setList(ds.flatMap(d => d.points.flatMap(p => (q.get('svg')
      ? (p.questions || []).filter(x => x.svg).map(x => ({ id: `${p.id} ${x.id}`, svg: x.svg, body: x.stem }))
      : (p.ways || []).filter(w => w.explore).map(w => ({ id: `${p.id} ${w.title} ${w.explore.kind}`, explore: w.explore, body: w.body })))))));
  }, []);
  return (
    <div style={{ maxWidth: 480, margin: '0 auto', padding: 12 }}>
      {list.map((x, i) => (
        <div key={i} style={{ borderBottom: '2px solid #1f6f5c', padding: '10px 0' }}>
          <div style={{ fontSize: 12, color: '#8a938e' }}>{x.id}</div>
          {x.explore ? <Explore e={x.explore} /> : <div className="diagram" dangerouslySetInnerHTML={{ __html: x.svg }} />}
          <Rich text={x.body} />
        </div>
      ))}
    </div>
  );
}
