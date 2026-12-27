// 模拟学生走“抓薄弱处”全程：做错真题 → 追问找病因 → 补 → 验收两次。用真的病因单、真题和 src/lib/weak.mjs。
// 学生心里“真的不会”的地方是预先埋好的，看系统找不找得到、补完是不是真的会了。不是真人数据。
// node scripts/sim_weak.mjs [每种情况几人]
import fs from 'node:fs';
import * as E from '../src/lib/engine.mjs';
import * as W from '../src/lib/weak.mjs';
const C = new URL('../content/', import.meta.url).pathname;
const rj = f => JSON.parse(fs.readFileSync(C + f, 'utf8'));
const real = rj('zhenti/index.json');
const trees = {}; for (const f of fs.readdirSync(C + 'weak')) { const T = rj('weak/' + f); trees[T.mid] = T; }
real.weak = Object.keys(trees);
const papers = {}, paper = s => papers[s] || (papers[s] = rj(`zhenti/p/${s}.json`));
const Q = id => { const [s, n] = id.split('#'); return paper(s).qs.find(q => q.q === +n); };
const exam = new Set(real.papers.filter(p => p.exam).map(p => p.s));
const refs = {}; for (const m of real.weak) refs[m] = rj(`zhenti/m/${m}.json`);
globalThis.NOORIG = +process.env.NOORIG;
globalThis.NOEARLY = +process.env.NOEARLY;
let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const pick = a => a[Math.floor(rnd() * a.length)];
const N = +process.argv[2] || 1500;
const T0 = Date.UTC(2027, 2, 1, 11);
const all = real.weak.flatMap(m => Object.keys(trees[m].need).map(id => [m, id])).filter(([m, id]) => (Q(id)?.m || []).includes(m));

// 一个学生：gaps = 真不会的节点（同一课的别处也一起不会）
function student(kind, nGaps, cfg) {
  const [mid, qid] = pick(all); const q = Q(qid);
  const nodes = W.caseNodes(mid, qid, q.m, trees);
  const mine = nodes.filter(n => n.k.startsWith(mid + ':'));
  const gaps = new Set(), gp = new Set();
  if (kind === 'gap') while (gaps.size < Math.min(nGaps, mine.length)) { const n = pick(cfg.cross ? nodes : mine); gaps.add(n.k); if (n.pid) gp.add(n.pid); }
  const st = E.newState(T0); st.placedAt = T0; st.grade = 12;
  // 学习记录：真不会的地方，记录上多半以为会（定级猜的或早忘了）；会的地方大多是掌握
  for (const T of Object.values(trees)) for (const n of T.nodes) if (n.pid && !st.pts[n.pid]) {
    const bad = gp.has(n.pid), x = rnd();
    st.pts[n.pid] = bad ? (x < 0.5 ? { s: 'placed', pL: 0.85, n: 0, ok: 0, run: 0, rv: { k: 0, due: T0 + 9e9 } } : x < 0.8 ? { s: 'mastered', pL: 0.96, n: 5, ok: 4, run: 2, rv: { k: 2, due: T0 + 9e9 } } : { s: 'learning', pL: 0.4, n: 2, ok: 1, run: 0 })
      : (x < 0.35 ? { s: 'placed', pL: 0.85, n: 0, ok: 0, run: 0, rv: { k: 0, due: T0 + 9e9 } } : { s: 'mastered', pL: 0.96, n: 5, ok: 5, run: 3, rv: { k: 2, due: T0 + 9e9 } });
  }
  return { st, mid, qid, q, nodes, gaps, gp, whole: kind === 'whole', slip: kind === 'slip' };
}
const isGap = (S, k) => { const n = W.nodeOf(trees, k); return S.gaps.has(k) || (n?.pid && S.gp.has(n.pid) && S.gaps.size && [...S.gaps].some(g => W.nodeOf(trees, g)?.pid === n.pid)); };
function canDo(S, nodes, k) { for (const n of nodes) if (isGap(S, n.k)) { for (let x = n.k; x; x = nodes.find(z => z.k === x)?.of) if (x === k) return false; } return true; }
function solveExam(S, id, cfg) {
  const q = Q(id), nodes = W.caseNodes(S.mid, id, q.m, trees).filter(n => n.w >= 0.5);
  const bad = S.whole || nodes.some(n => isGap(S, n.k));
  const g = q.type === 'choice' ? 0.25 : q.type === 'multi' ? 0.07 : 0.03;
  // 当初做错的那道，看过解析，隔几天还有两成机会只是记住了答案
  if (bad && id === S.qid && rnd() < 0.2) return true;
  return rnd() < (bad ? g : 1 - cfg.slip);
}
function cure(S, k, p) { if (rnd() >= p) return; const pid = W.nodeOf(trees, k)?.pid; for (const g of [...S.gaps]) if (g === k || (pid && W.nodeOf(trees, g)?.pid === pid)) S.gaps.delete(g); S.gp = new Set([...S.gaps].map(g => W.nodeOf(trees, g)?.pid).filter(Boolean)); }

// cfg.blind：系统不知道这道题用到哪几步（没逐题读过的真题）；cfg.wrongTag：病因单漏了真正那一步的机会
const bare = T => ({ ...T, need: {} });
export function run(S, cfg, out) {
  const see = cfg.blind ? Object.fromEntries(Object.entries(trees).map(([k, T]) => [k, bare(T)])) : trees;
  const { st, mid } = S; let now = T0, first = null, asks = 0, fixQ = 0, exams = 0, lessons = 0;
  W.enqueue(st, real, { mid, qm: S.q.m, qid: S.qid, d: S.q.d || 3, now });
  let days = 0;
  for (let guard = 0; guard < 400; guard++) {
    const t = W.nextWeak(st, now);
    if (!t) { if (!st.wk.c[mid]) break; now += E.DAY; if (++days > 60) { out.stuck++; break; } continue; }
    const c = W.openCase(st, t.mid, now);
    if (c.stage === 'wait') { c.stage = 'exam'; c.again = 1; }
    let nodes = W.caseNodes(mid, c.qid, Q(c.qid).m, see);
    if (S.hide) nodes = nodes.filter(n => !S.hide.has(n.k));
    if (c.stage === 'probe') {
      const p = W.nextProbe(st, c, nodes, trees);
      if (p.found) {
        if (first === null) { first = p.found; S.asked1 = asks; }
        W.setFound(st, c, p.found, nodes, trees, now); continue;
      }
      const nd = W.nodeOf(trees, p.k), i = W.pickQ(c, nd, p.k);
      W.recordProbe(st, c, p.k, i, canDo(S, nodes, p.k) ? rnd() < 1 - cfg.slip : rnd() < cfg.guess ? true : rnd() < (cfg.giveUp ?? 0.4) ? -1 : false, now); asks++; now += 60e3; continue;
    }
    if (c.stage === 'fix') {
      const nd = c.k === W.WHOLE ? null : W.nodeOf(trees, c.k);
      if (!nd) { if (S.whole && rnd() < cfg.learn) S.whole = false; W.toExam(st, c, nd, now); continue; }
      if (c.lesson) { W.demote(st, nd.pid); lessons++; cure(S, c.k, cfg.lessonLearn); st.pts[nd.pid] = { s: 'mastered', pL: 0.96, n: 9, ok: 8, run: 3, rv: { k: 0, due: now + E.DAY } }; now += 20 * 60e3; W.toExam(st, c, nd, now); continue; }
      if (!c.fixN) cure(S, c.k, cfg.learn);
      const i = W.pickQ(c, nd, c.k), ok = rnd() < (canDo(S, nodes, c.k) ? 1 - cfg.slip : cfg.guess);
      W.recordFix(st, c, i, ok, nd, now); fixQ++; now += 60e3; continue;
    }
    const r = W.pickExam(st, c, refs[mid], trees[mid], W.caseNodes(mid, c.qid, Q(c.qid).m, trees), { exam, rnd });
    if (!r) { out.noexam++; W.dropCase(st, mid); break; }
    const id = `${r[0]}#${r[1]}`; const ok = solveExam(S, id, cfg); exams++; now += 8 * 60e3;
    st.realSeen = [...(st.realSeen || []), id];
    W.recordExam(st, c, id, ok, now);
  }
  // 过关以后，拿原来那道题再做一遍会不会对（不算手滑）
  const again = !S.whole && !W.caseNodes(mid, S.qid, S.q.m, trees).filter(n => n.w >= 0.5).some(n => isGap(S, n.k));
  return { again, first, asks1: S.asked1, asks, fixQ, exams, lessons, days, left: S.gaps.size + (S.whole ? 1 : 0), cured: st.wk.h.length > 0 };
}
const pct = (a, b) => (100 * a / Math.max(1, b)).toFixed(0) + '%';
function trial(name, kind, g, cfg) {
  const out = { stuck: 0, noexam: 0 }; let exact = 0, near = 0, lessonOk = 0, a1 = 0, q = 0, cured = 0, truly = 0, days = 0, rounds = 0, ex = 0, redo = 0;
  const miss = {};
  for (let i = 0; i < N; i++) {
    const S = student(kind, g, cfg), g0 = new Set(S.gaps), pids = new Set(S.gp), nodes = S.nodes;
    if (cfg.wrongTag && rnd() < cfg.wrongTag) { S.hide = new Set(S.gaps); for (const n of S.nodes) if (n.pid && S.gp.has(n.pid)) S.hide.add(n.k); }
    const r = run(S, cfg, out);
    if (r.cured && r.again) redo++;
    if (kind === 'gap') {
      const hit = g0.has(r.first) || (W.nodeOf(trees, r.first || '')?.pid && pids.has(W.nodeOf(trees, r.first).pid));
      if (hit) exact++;
      if (hit || [...g0].some(x => W.stepOf(nodes, x) === (r.first && r.first !== 'whole' ? W.stepOf(nodes, r.first) : 0))) near++;
      else miss[S.mid] = (miss[S.mid] || 0) + 1;
    } else if (r.first === 'whole') { exact++; near++; }
    a1 += r.asks1 || 0; q += r.asks + r.fixQ + r.exams; days += r.days; rounds += r.lessons; ex += r.exams;
    if (r.cured) { cured++; if (!r.left) truly++; }
  }
  console.log(`${name}：找对 ${pct(exact, N)}（同一步 ${pct(near, N)}），追问 ${(a1 / N).toFixed(1)} 道；过关 ${pct(cured, N)}，过关的里原题能做对 ${pct(redo, cured)}、一处不剩 ${pct(truly, cured)}；全程 ${(q / N).toFixed(0)} 道小题和真题，真题 ${(ex / N).toFixed(1)} 道，整课 ${(rounds / N).toFixed(1)} 次，${(days / N).toFixed(0)} 天；卡死 ${out.stuck}，没有验收题 ${out.noexam}`);
  return miss;
}
const base = { slip: 0.1, guess: 0.05, learn: 0.7, lessonLearn: 0.85 };
if (import.meta.url === 'file://' + process.argv[1]) {
  const m = trial('一处不会（本方法）', 'gap', 1, base);
  trial('一处不会（可能在别的章节）', 'gap', 1, { ...base, cross: 1 });
  trial('两处不会', 'gap', 2, base);
  trial('三处不会', 'gap', 3, base);
  trial('每步都会、连不起来', 'whole', 0, base);
  trial('只是手滑', 'slip', 0, base);
  trial('一处不会，更粗心（两成手滑、一成蒙对）', 'gap', 1, { ...base, slip: 0.2, guess: 0.1 });
  trial('一处不会，学得慢（讲解只有四成听懂）', 'gap', 1, { ...base, learn: 0.4, lessonLearn: 0.6 });
  trial('一处不会，题没逐题读过', 'gap', 1, { ...base, blind: 1 });
  trial('一处不会，病因单漏了这一步（每五人一个）', 'gap', 1, { ...base, wrongTag: 0.2 });
  trial('全漏（最坏情况）', 'gap', 1, { ...base, wrongTag: 1 });
  console.log('找偏最多的方法：', Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => k + ' ' + n).join('，'));
}
