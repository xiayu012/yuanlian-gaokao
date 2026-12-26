'use client';
// 知识图谱：只画这个学生自己走到的那一片——学会的、正在学的、接下来能学的，节点之间按前置关系连线。
// 年级、学期只在程序内部用，这里一个字都不显示。往外的区域淡淡地露一点，学到了才长出来。
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { zoom as d3zoom, zoomIdentity } from 'd3-zoom';
import { select } from 'd3-selection';
import { useApp, PhScope } from '@/lib/store';
import { phOn } from '@/lib/ph.mjs';
import { BottomBar } from '@/components/ui';
import { nextLesson, known } from '@/lib/engine.mjs';
import { Loading } from '@/components/ui';
import EnMap from '@/components/en/EnMap';
import ZhMap from '@/components/zh/ZhMap';

const STATE_NAME = { mastered: '已掌握', placed: '已掌握', learning: '在学', cur: '现在学', next: '接下来', ghost: '' };
const short = t => (t.length > 7 ? t.slice(0, 6) + '…' : t);

// 四科的地图：学过英语/语文/物理才出现切换
export default function MapPage() {
  const { st, phGraph } = useApp() || {};
  const [sub, setSub] = useState('m');
  const hasEn = !!st?.en?.p, hasZh = !!st?.zh && Object.keys(st.zh.pz || {}).length > 0;
  const hasPh = !!phGraph && !!st?.placedAt && (!!st?.ph?.off || !!st?.ph?.placedAt || phOn(st));
  const sw = hasEn || hasZh || hasPh;
  return (
    <>
      {sw && (
        <div className="kmap-sw">
          <button type="button" className={sub === 'm' ? 'on' : ''} onClick={() => setSub('m')}>数学</button>
          {hasEn && <button type="button" className={sub === 'en' ? 'on' : ''} onClick={() => setSub('en')}>英语</button>}
          {hasZh && <button type="button" className={sub === 'zh' ? 'on' : ''} onClick={() => setSub('zh')}>语文</button>}
          {hasPh && <button type="button" className={sub === 'ph' ? 'on' : ''} onClick={() => setSub('ph')}>物理</button>}
        </div>
      )}
      {sub === 'en' && hasEn ? <EnMap st={st} /> : sub === 'zh' && hasZh ? <ZhMap st={st} /> : sub === 'ph' && hasPh ? <PhMap key="ph" /> : <MathMap key="m" sw={sw} />}
    </>
  );
}

// 物理地图：同样只画走到的那一片；“我不考物理”随时能关、能再打开
function PhMap() {
  const { st, update } = useApp();
  const high = (st.ph?.grade || st.grade || 0) >= 10;
  if (st.ph?.off) return (
    <div className="center">
      <div className="ask">现在不排物理</div>
      <BottomBar><button type="button" className="btn" onClick={() => update(s => { delete s.ph.off; })}>开始学物理</button></BottomBar>
    </div>
  );
  if (!st.ph?.placedAt) return <div className="center"><div className="ask">还没开始学物理</div><div className="line">学到物理时会先测一测起点</div><BottomBar><Link className="btn" href="/go">继续</Link></BottomBar></div>;
  return <PhScope><MathMap sw foot={high ? <button type="button" onClick={() => update(s => { s.ph.off = 1; })}>我不考物理</button> : null} /></PhScope>;
}

function MathMap({ sw, foot = null }) {
  const { graph, st } = useApp() || {};
  const svgRef = useRef(null), gRef = useRef(null), zRef = useRef(null);
  const [k, setK] = useState(1);
  const [sel, setSel] = useState(null);

  const data = useMemo(() => {
    if (!graph?.map || !st) return null;
    const { ids, pos, edges } = graph.map;
    const title = {};
    for (const u of graph.units) for (const p of u.points) title[p.id] = p.title;
    const cur = nextLesson(st, graph)?.id;
    const inc = ids.map(() => []);
    for (const [a, b] of edges) inc[b].push(a);
    const state = {};
    ids.forEach((id, i) => {
      const s = st.pts[id]?.s;
      if (id === cur) state[id] = 'cur';
      else if (s === 'mastered' || s === 'placed') state[id] = s;
      else if (s === 'learning') state[id] = 'learning';
      else if (inc[i].length ? inc[i].every(j => known(st, ids[j])) : !Object.keys(st.pts).length) state[id] = 'next';
    });
    // 再往外一步：淡淡的小点，不写名字
    ids.forEach((id, i) => { if (!state[id] && inc[i].some(j => state[ids[j]] && state[ids[j]] !== 'ghost')) state[id] = 'ghost'; });
    const show = ids.filter(id => state[id]);
    const on = new Set(show);
    const lines = edges.filter(([a, b]) => on.has(ids[a]) && on.has(ids[b])).map(([a, b]) => [ids[a], ids[b]]);
    return { pos, title, state, show, lines, cur };
  }, [graph, st]);

  // 拖动、双指缩放；打开时以“现在学”的点为中心
  useEffect(() => {
    if (!data || !svgRef.current) return;
    const svg = select(svgRef.current);
    const z = d3zoom().scaleExtent([0.06, 3]).on('zoom', e => {
      gRef.current?.setAttribute('transform', e.transform.toString());
      setK(e.transform.k);
    });
    svg.call(z).on('dblclick.zoom', null);
    zRef.current = z;
    center(data.cur ? 1 : null);
    return () => svg.on('.zoom', null);
  }, [data]); // eslint-disable-line

  function center(scale) {
    const svg = svgRef.current; if (!svg || !data) return;
    const { width: w, height: h } = svg.getBoundingClientRect();
    const pts = data.show.filter(id => data.state[id] !== 'ghost').map(id => data.pos[id]);
    let t;
    if (scale && data.cur) {
      const [x, y] = data.pos[data.cur];
      t = zoomIdentity.translate(w / 2 - x * scale, h * 0.45 - y * scale).scale(scale);
    } else {
      const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
      const x0 = Math.min(...xs) - 40, x1 = Math.max(...xs) + 40, y0 = Math.min(...ys) - 40, y1 = Math.max(...ys) + 40;
      const s = Math.max(0.15, Math.min(1.6, w / (x1 - x0), h / (y1 - y0)));
      t = zoomIdentity.translate(w / 2 - ((x0 + x1) / 2) * s, h / 2 - ((y0 + y1) / 2) * s).scale(s);
    }
    select(svg).transition().duration(350).call(zRef.current.transform, t);
  }

  if (!graph || !st) return <Loading />;
  if (!data) return <Loading />;
  const label = id => { const s = data.state[id]; return s === 'cur' || sel === id || (k >= 0.5 && (s === 'next' || s === 'learning')) || (k >= 0.8 && s !== 'ghost'); };
  const r = s => (s === 'cur' ? 11 : s === 'ghost' ? 4 : 8);
  return (
    <div className="kmap">
      <div className={`kmap-leg ${sw ? 'low' : ''}`}>
        <span><i className="d mastered" />已掌握</span>
        <span><i className="d learning" />在学</span>
        <span><i className="d next" />接下来</span>
      </div>
      <svg ref={svgRef} className="kmap-svg" onClick={e => { if (e.target === svgRef.current) setSel(null); }}>
        <g ref={gRef}>
          {data.lines.map(([a, b]) => {
            const [x1, y1] = data.pos[a], [x2, y2] = data.pos[b];
            const faint = data.state[b] === 'ghost' || data.state[b] === 'next';
            return <line key={a + b} x1={x1} y1={y1} x2={x2} y2={y2} className={faint ? 'e f' : 'e'} />;
          })}
          {data.show.map(id => {
            const [x, y] = data.pos[id], s = data.state[id];
            return (
              <g key={id} transform={`translate(${x},${y})`} className={`n ${s} ${sel === id ? 'sel' : ''}`} onClick={s === 'ghost' ? undefined : e => { e.stopPropagation(); setSel(id); }}>
                {s === 'cur' && <circle r={18} className="halo" />}
                <circle r={r(s)} />
                {label(id) && <text y={r(s) + 13} textAnchor="middle">{short(data.title[id])}</text>}
              </g>
            );
          })}
        </g>
      </svg>
      {!sel && <div className="kmap-ctl">
        <button type="button" onClick={() => center(1)}>回到现在</button>
        <button type="button" onClick={() => center(null)}>看全图</button>
        {foot}
      </div>}
      {sel && (
        <div className="kmap-card">
          <div className="kmap-st">{STATE_NAME[data.state[sel]]}</div>
          <div className="kmap-t">{data.title[sel]}</div>
          <Link href={`/learn/${sel}`} className="kmap-go">{data.state[sel] === 'mastered' || data.state[sel] === 'placed' ? '再看一遍' : '去学'}</Link>
        </div>
      )}
    </div>
  );
}
