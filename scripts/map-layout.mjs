// 知识图谱的位置：所有知识点一次排好（构建时算，固定随机种子，每次一样），
// 学生的图谱只是其中自己走到的那一片，往外长的时候旧节点不挪位置。
import { forceSimulation, forceLink, forceManyBody, forceCollide, forceX, forceY } from 'd3-force';

export function mapLayout(units) {
  const pts = [], idx = new Map(), unitOf = new Map();
  for (const u of units) for (const p of u.points) { idx.set(p.id, pts.length); unitOf.set(p.id, u); pts.push(p); }
  const edges = new Set();
  const add = (a, b) => { if (a !== b && idx.has(a) && idx.has(b)) edges.add(idx.get(a) + ',' + idx.get(b)); };
  const uById = new Map(units.map(u => [u.id, u]));
  for (const u of units) {
    u.points.forEach((p, i) => {
      for (const q of p.prereq || []) add(q, p.id);
      // 单元里没写前置的点，接在上一个点后面，一个单元是一条路
      if (!(p.prereq || []).length && i > 0) add(u.points[i - 1].id, p.id);
    });
    // 单元之间：前置单元的最后一个点连到这个单元的第一个点
    for (const pu of u.prereq || []) { const v = uById.get(pu); if (v?.points.length && u.points.length) add(v.points[v.points.length - 1].id, u.points[0].id); }
  }
  const E = [...edges].map(s => s.split(',').map(Number));
  // 单元层级：沿单元前置关系的最长路径，决定大致的上下位置（基础在下，往上长）
  const ud = new Map();
  const depth = u => { if (ud.has(u.id)) return ud.get(u.id); ud.set(u.id, 0); let d = 0; for (const pu of u.prereq || []) { const v = uById.get(pu); if (v) d = Math.max(d, depth(v) + 1); } ud.set(u.id, d); return d; };
  units.forEach(depth);
  const nodes = pts.map((p, i) => { const u = unitOf.get(p.id); const k = u.points.indexOf(p); return { i, ty: -(ud.get(u.id) * 150 + k * 46), x: ((u.seq * 37) % 400) * 2 - 400, y: -(ud.get(u.id) * 150 + k * 46) }; });
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const sim = forceSimulation(nodes).randomSource(rnd)
    .force('link', forceLink(E.map(([s, t]) => ({ source: s, target: t }))).distance(72).strength(0.6))
    .force('charge', forceManyBody().strength(-170).distanceMax(450))
    .force('collide', forceCollide(30))
    .force('x', forceX(0).strength(0.015))
    .force('y', forceY(d => d.ty).strength(0.12))
    .stop();
  for (let t = 0; t < 500; t++) sim.tick();
  const pos = {};
  for (const n of nodes) pos[pts[n.i].id] = [Math.round(n.x), Math.round(n.y)];
  return { ids: pts.map(p => p.id), pos, edges: E };
}
