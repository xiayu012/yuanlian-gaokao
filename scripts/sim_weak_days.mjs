// 抓薄弱处放进每天的“继续”以后，新课和复习还排不排得上。node scripts/sim_weak_days.mjs（先跑 build-content）
import fs from 'node:fs';
import * as E from '../src/lib/engine.mjs';
import * as W from '../src/lib/weak.mjs';
import { makePreset } from '../src/lib/devpresets.mjs';
const C = new URL('../public/content/', import.meta.url).pathname, rj = f => JSON.parse(fs.readFileSync(C + f, 'utf8'));
const graph = rj('graph.json'), real = rj('zhenti/index.json'); E.indexGraph(graph);
const trees = Object.fromEntries(real.weak.map(m => [m, rj(`weak/${m}.json`)]));
const refs = m => rj(`zhenti/m/${m}.json`), P = {}, Q = r => (P[r[0]] = P[r[0]] || rj(`zhenti/p/${r[0]}.json`)).qs.find(q => q.q === r[1]);
let seed = 11; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
for (const [id, pOk] of [['g10', 0.5], ['s1', 0.45], ['s2', 0.6]]) for (const on of [0, 1]) {
  const { state: st, at } = makePreset(id, graph); const R = on ? real : { ...real, weak: undefined };
  const n = {}, small = []; let full = 0, cured = 0;
  for (let d = 0; d < 30; d++) {
    let now = at + d * E.DAY, asks = 0;
    for (let i = 0; i < 80; i++) {
      const t = E.nextTask(st, graph, now, { hasCalc: true, real: R, lim: { paper: false } });
      n[t.kind] = (n[t.kind] || 0) + 1; now += 3 * 60e3;
      if (t.kind === 'daydone') { full++; break; }
      const ok = rnd() < pOk;
      if (t.kind === 'weak') {
        const c = W.openCase(st, t.mid, now); if (c.stage === 'wait') c.stage = 'exam';
        const [s, q] = c.qid.split('#'), o = Q([s, +q]), nodes = W.caseNodes(t.mid, c.qid, o.m, trees);
        const gap = nodes[Math.floor(rnd() * nodes.length)].k;
        while (c.stage === 'probe') { const p = W.nextProbe(st, c, nodes, trees); if (p.found) { W.setFound(st, c, p.found, nodes, trees, now); break; } asks++; W.recordProbe(st, c, p.k, W.pickQ(c, W.nodeOf(trees, p.k), p.k), p.k !== gap && rnd() < 0.9, now); }
        if (c.stage === 'fix') { asks += 2; W.toExam(st, c, c.k === W.WHOLE ? null : W.nodeOf(trees, c.k), now); }
        const r = W.pickExam(st, c, refs(t.mid), trees[t.mid], nodes, { rnd }); if (!r) { W.dropCase(st, t.mid); continue; }
        asks++; if (W.recordExam(st, c, `${r[0]}#${r[1]}`, rnd() < 0.65, now) === 'cured') cured++;
      } else if (t.kind === 'drill') {
        const l = refs(t.mid).filter(r => r[5]), r = l[Math.floor(rnd() * l.length)] || refs(t.mid)[0]; const x = E.recordMethod(st, t.mid, ok, { fast: ok, now }); if (!ok) x.wq = `${r[0]}#${r[1]}`;
        if (!ok && on) W.enqueue(st, R, { mid: t.mid, qm: Q(r).m, qid: `${r[0]}#${r[1]}`, d: r[4], now });
      } else if (t.pid) { const mode = t.kind === 'lesson' ? 'learn' : 'review'; for (let k = 0; k < (mode === 'learn' ? 6 : 1); k++) E.recordAnswer(st, t.pid, mode === 'learn' ? rnd() < 0.85 : rnd() < 0.8, { mode: t.kind === 'redo' ? 'redo' : mode, guess: 0.05, now, book: true, graph }); }
      E.finishTask(st, t, now);
    }
    small.push(asks);
  }
  console.log(id, on ? '有抓薄弱处' : '没有', JSON.stringify(n), `做完当天 ${full}/30 天`, on ? `每天多做 平均 ${(small.reduce((a, b) => a + b) / 30).toFixed(1)}、最多 ${Math.max(...small)} 道；补好 ${cured}，还排着 ${st.wk?.q.length || 0}` : '');
}
