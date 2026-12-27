// 抓薄弱处：做错一道真高考题 → 用几道小填空题问出卡在哪一步、底下缺哪个旧知识 → 只补那一点 → 换同类真题验收两次（隔几天）。
// 没过关就一直排在“继续”的第一位。纯函数，浏览器和 Node（模拟学生）共用。
// 病因单 content/weak/<方法>.json：nodes（步骤；of = 撑着某一步的旧知识；pid = 不会时回去学的那一课），need（每道真题用到哪几步）。
import { DAY, known, dayState, methRec } from './engine.mjs';

export const SURE = 0.88, MAX_ASK = 12;      // 有这么大把握就停；最多问几道
export const OPEN_MAX = 2, ROUNDS_PER_DAY = 3; // 同时最多抓两个；一天最多几轮（剩下的时间照常学新课）
export const WAIT_DAYS = 3;                  // 第一次验收过了，隔几天再查一次
const P_SLIP = 0.1, P_GUESS = 0.05;          // 会的也有一成手滑；不会的填空很少蒙对
const WHOLE = 'whole', SLIP = 'slip';

export const wkOf = st => (st.wk = st.wk || { c: {}, q: [], h: [] });

// 这道题用到的步骤和底下的基础。除了主方法，题目挂的其他方法也有病因单的话一起放进来（综合题常卡在别的章节）
export function caseNodes(mid, qid, qm, trees) {
  const out = [], names = new Set();
  for (const m of [mid, ...(qm || []).filter(x => x !== mid)]) {
    const T = trees[m]; if (!T) continue;
    const listed = T.need?.[qid];
    const w = m === mid ? 1 : listed ? 0.7 : 0.35;
    // 没逐题读过的真题：主方法的每一步都有可能（最常用的几步可能性大），别的方法只算最常用的几步
    const steps = listed || T.nodes.filter(n => n.core || (m === mid && !n.of)).map(n => n.id);
    const lw = n => (listed || m !== mid || n.core ? 1 : 0.4);
    const byId = Object.fromEntries(T.nodes.map(n => [n.id, n]));
    const take = new Set(steps);
    // 基础节点跟着它撑的那一步走
    for (let grew = true; grew;) { grew = false; for (const n of T.nodes) if (n.of && take.has(n.of) && !take.has(n.id)) { take.add(n.id); grew = true; } }
    for (const n of T.nodes) {
      if (!take.has(n.id) || (m !== mid && names.has(n.t))) continue;
      names.add(n.t);
      out.push({ k: `${m}:${n.id}`, w: w * (n.of ? 0.8 * lw(byId[n.of] || n) : lw(n)), of: n.of && take.has(n.of) ? `${m}:${n.of}` : null, pid: n.pid || null });
    }
  }
  return out;
}
export const nodeOf = (trees, k) => { const [m, id] = k.split(':'); return trees[m]?.nodes.find(n => n.id === id) || null; };
// 某个节点不会，上面靠它的那几步也就做不出来
function chain(nodes, k) { const by = Object.fromEntries(nodes.map(n => [n.k, n])); const s = new Set(); for (let x = k; x && !s.has(x); x = by[x]?.of) s.add(x); return s; }
export const stepOf = (nodes, k) => [...chain(nodes, k)].pop();

// 一开始各种可能有多大：学过且一直做得对的，可能性小；没学过、定级时猜会的，可能性大
function priors(st, c, nodes) {
  const P = {};
  for (const n of nodes) {
    const r = n.pid ? st.pts[n.pid] : null;
    const kf = !n.pid ? 1 : !r || r.s === 'new' ? 1.3 : r.s === 'learning' ? 1.3 : r.s === 'placed' ? 0.9 : Math.max(0.25, 1.2 - r.pL);
    P[n.k] = n.w * kf * (c.fixed?.includes(n.k) ? 0.25 : 1);
  }
  const s = Object.values(P).reduce((a, b) => a + b, 0) || 1;
  // “每步都会、连不起来”和“手滑”合起来先算两成多
  const N = nodes.length;
  P[WHOLE] = s * (N > 6 ? 0.18 : 0.22) * (c.fixed?.includes(WHOLE) ? 0.4 : 1);
  P[SLIP] = s * (c.skip ? 0.02 : c.round ? 0.05 : 0.12);
  const t = Object.values(P).reduce((a, b) => a + b, 0);
  for (const k in P) P[k] /= t;
  return P;
}
const update = (P, nodes, k, ok) => {
  const Q = {}; let s = 0;
  for (const h in P) {
    const un = h !== WHOLE && h !== SLIP && nodes._ch[h].has(k);
    // ok：1 对、0 错、-1 直接点“不会”（会的人几乎不点，比答错更能说明问题）
    Q[h] = P[h] * (ok === -1 ? (un ? 0.5 : 0.01) : un ? (ok ? P_GUESS : 1 - P_GUESS) : (ok ? 1 - P_SLIP : P_SLIP)); s += Q[h];
  }
  for (const h in Q) Q[h] /= s;
  return [Q, s];
};
const entropy = P => { let e = 0; for (const h in P) if (P[h] > 0) e -= P[h] * Math.log(P[h]); return e; };
function posterior(st, c, nodes) {
  if (!nodes._ch) nodes._ch = Object.fromEntries(nodes.map(n => [n.k, chain(nodes, n.k)]));
  let P = priors(st, c, nodes);
  for (const [k, , ok] of c.ask) if (nodes._ch[k]) [P] = update(P, nodes, k, ok);
  return P;
}

// ---------- 开案、排队 ----------
// 做错一道真题：排进来（这里只记题号，题目和病因单到那一屏再载入）
export function enqueue(st, real, { mid, qm = [], qid, skip = false, d = 3, now }) {
  const has = new Set(real?.weak || []);
  const m = has.has(mid) ? mid : qm.find(x => has.has(x));
  if (!m) return false;
  const wk = wkOf(st);
  if (wk.c[m] || wk.q.some(x => x.mid === m)) return false;
  const info = real.methods.find(x => x.id === m) || {};
  wk.q.push({ mid: m, qid, d, skip: skip ? 1 : 0, at: now, v: (info.sv || 1.5) + Math.log10(1 + (info.n1 || 0)) });
  wk.q.sort((a, b) => b.v - a.v); if (wk.q.length > 30) wk.q.length = 30;
  return true;
}
export const weakBusy = (st, mid) => !!(st.wk && (st.wk.c[mid] || st.wk.q.some(x => x.mid === mid)));
const active = (c, now) => c.stage !== 'wait' || c.due <= now;
// 现在该抓哪一个；null = 今天不用抓
export function nextWeak(st, now) {
  const wk = st.wk; if (!wk) return null;
  const day = dayState(st, now);
  if ((day.wk || 0) >= ROUNDS_PER_DAY) return null;
  const cs = Object.values(wk.c).filter(c => active(c, now));
  if (cs.length) {
    // 正在抓的先抓完，再查到期的
    cs.sort((a, b) => (a.stage === 'wait') - (b.stage === 'wait') || (b.last || 0) - (a.last || 0));
    return { kind: 'weak', mid: cs[0].mid, due: cs[0].stage === 'wait' ? 1 : 0 };
  }
  return wk.q.length ? { kind: 'weak', mid: wk.q[0].mid } : null;
}
// 开案：同时抓的不超过 OPEN_MAX 个（等着复查的不算）
export function openCase(st, mid, now) {
  const wk = wkOf(st);
  if (wk.c[mid]) return wk.c[mid];
  const i = wk.q.findIndex(x => x.mid === mid); if (i < 0) return null;
  if (Object.values(wk.c).filter(c => c.stage !== 'wait').length >= OPEN_MAX) return null;
  const [x] = wk.q.splice(i, 1);
  return (wk.c[mid] = { mid, qid: x.qid, orig: x.qid, d: x.d, skip: x.skip, at: now, last: now, stage: 'probe', round: 0, ask: [], used: {}, fixed: [], pass: 0, exams: [x.qid] });
}
export const dropCase = (st, mid) => { if (st.wk) { delete st.wk.c[mid]; st.wk.q = st.wk.q.filter(x => x.mid !== mid); } };

// ---------- 追问 ----------
// 下一道小题问哪一步：挑最能分清病因的。返回 { k } 或 { found }（已经有把握）
export function nextProbe(st, c, nodes, trees) {
  const P = posterior(st, c, nodes);
  const top = Object.keys(P).filter(h => h !== WHOLE && h !== SLIP).sort((a, b) => P[b] - P[a])[0];
  const rest = P[WHOLE] + P[SLIP];
  const end = () => (top && P[top] >= rest ? top : WHOLE);
  if (!top) return { found: WHOLE, P };
  if (P[top] >= SURE) return { found: top, P };
  if (rest >= SURE) return { found: WHOLE, P };
  // 每一步都答对过、一道没错：不用再问，差的不在单独哪一步
  if (!globalThis.NOEARLY && !c.ask.some(a => a[2] !== 1) && nodes.every(n => n.of || n.w < 0.3 || c.ask.some(a => a[0] === n.k))) return { found: WHOLE, P };
  if (c.ask.length >= MAX_ASK) return { found: end(), P };
  let best = null;
  for (const n of nodes) {
    if (c.ask.filter(a => a[0] === n.k).length >= Math.min(3, nodeOf(trees, n.k)?.q.length || 0)) continue;
    const [Q1, s1] = update(P, nodes, n.k, true), [Q0, s0] = update(P, nodes, n.k, false);
    const e = s1 * entropy(Q1) + s0 * entropy(Q0);
    if (!best || e < best.e - 1e-9) best = { e, k: n.k };
  }
  return best ? { k: best.k, P } : { found: end(), P };
}
// 这一步出哪道小题：没做过的先出，都做过就出最久没做的
export function pickQ(c, node, k) {
  const u = c.used[k] || [];
  const left = node.q.map((_, i) => i).filter(i => !u.includes(i));
  return left.length ? left[0] : u[0];
}
const mark = (c, k, i) => { c.used[k] = [...(c.used[k] || []).filter(x => x !== i), i]; };
export function recordProbe(st, c, k, i, ok, now) { c.ask.push([k, i, ok === -1 ? -1 : ok ? 1 : 0]); mark(c, k, i); c.last = now; }

// ---------- 补 ----------
// 找到了：先给小讲解和几道小题；这一课本来就没学会、或者小题还是不会，就回去把那一课从头学
export function setFound(st, c, found, nodes, trees, now) {
  c.k = found; c.last = now; c.dem = 0; c.fixRun = 0; c.fixBad = 0; c.fixN = 0;
  const n = found === WHOLE ? null : nodeOf(trees, found);
  c.t = n ? n.t : '把几步连起来';
  const pid = n?.pid;
  if (pid) {
    const r = st.pts[pid];
    c.lesson = !known(st, pid) || (r?.pL ?? 0) < 0.6 || (c.deep || []).includes(found) ? 1 : 0;
  } else c.lesson = 0;
  c.stage = 'fix';
}
// 去上课之前：把这一课标成没学会，课上才会一直练到会
export function demote(st, pid) {
  const r = st.pts[pid];
  if (!r) return;
  if (r.s === 'mastered' || r.s === 'placed') r.s = 'learning';
  r.pL = Math.min(r.pL ?? 0.2, 0.4); r.rv = null; r.run = 0;
  if (st.wrong) delete st.wrong[pid];
  if (st.park) delete st.park[pid];
}
// 补的小题：连对两道就去验收；错两道，有课就回去上课，没有对应的课就再讲一遍接着练
// 返回 'more' | 'again' | 'lesson' | 'exam'
export function recordFix(st, c, i, ok, node, now) {
  mark(c, c.k, i); c.last = now; c.fixN++;
  if (ok) c.fixRun++; else { c.fixRun = 0; c.fixBad++; }
  if (c.fixRun >= 2) { toExam(st, c, node, now); return 'exam'; }
  if (c.fixBad >= 2 && node?.pid) { c.lesson = 1; return 'lesson'; }
  if (c.fixN >= 7) { toExam(st, c, node, now); return 'exam'; }
  if (!ok && c.fixBad % 2 === 0) return 'again';
  return 'more';
}
export function toExam(st, c, node, now) {
  c.stage = 'exam'; c.last = now;
  if (!c.fixed.includes(c.k)) c.fixed.push(c.k);
  // 刚补的这一课：第二天起进复习，免得过几天又忘
  const r = node?.pid ? st.pts[node.pid] : null;
  if (r && known(st, node.pid) && r.rv) r.rv = { k: 0, due: Math.min(r.rv.due, now + DAY) };
}

// ---------- 验收 ----------
// 同方法、用到刚补的那一步、不比原题难多少、没做过的真题。refs：[卷, 题号, 是不是主方法, , 难度]
export function pickExam(st, c, refs, T, nodes, { exam = new Set(), rnd = Math.random } = {}) {
  // 第二关（隔几天）：回到当初做错的那道题，自己从头做对才算补好
  if (c.pass === 1 && c.orig && !globalThis.NOORIG) { const o = refs.find(r => `${r[0]}#${r[1]}` === c.orig); if (o) return o; }
  const seen = new Set(st.realSeen || []);
  const step = c.k && c.k !== WHOLE ? stepOf(nodes, c.k) : null;
  const sid = step && step.split(':')[0] === c.mid ? step.split(':')[1] : null;
  // 原题用到的步骤，验收题最好也都用到：不然补好一处就过关，另一处不会的查不出来
  const want = T.need?.[c.orig || c.qid] || null;
  const l = refs.filter(r => !exam.has(r[0]) && !c.exams.includes(`${r[0]}#${r[1]}`));
  const rank = r => {
    const id = `${r[0]}#${r[1]}`, nd = T.need?.[id];
    const y = +(String(r[0]).match(/\d{4}/) || [])[0] || 2000;
    return (seen.has(id) ? 30 : 0) + (r[2] ? 0 : 8) + (!nd ? 14 : sid && !nd.includes(sid) ? 16 : 0) + (nd && want ? want.filter(x => !nd.includes(x)).length * 6 : 0)
      + Math.max(0, (r[4] || 3) - Math.max(2, c.d || 3)) * 4 + (2026 - y) * 0.15 + rnd() * 2;
  };
  let best = null;
  for (const r of l) { const v = rank(r); if (!best || v < best.v) best = { r, v }; }
  return best?.r || null;
}
// 返回 'wait'（过了第一次，几天后再查）| 'cured' | 'again'（没过，接着找）| 'rest'（今天先到这，明天接着）
export function recordExam(st, c, qid, ok, now) {
  const day = dayState(st, now); day.wk = (day.wk || 0) + 1;
  c.exams.push(qid); c.last = now;
  const r = methRec(st, c.mid);
  if (ok) {
    c.pass++;
    if (c.pass >= 2) {
      delete st.wk.c[c.mid]; r.w = 0; r.due = now + 7 * DAY; r.lv = Math.max(1, r.lv || 0);
      st.wk.h.push({ mid: c.mid, t: c.t, k: c.k, at: c.at, done: now, round: c.round }); if (st.wk.h.length > 200) st.wk.h.shift();
      return 'cured';
    }
    c.stage = 'wait'; c.due = now + WAIT_DAYS * DAY; r.w = 0;
    return 'wait';
  }
  c.pass = 0; c.round++;
  // 同一处补过还是不行：下次直接回那一课从头学
  if (c.k && c.k !== WHOLE) c.deep = [...new Set([...(c.deep || []), c.k])];
  c.qid = qid; c.ask = []; c.k = null; c.skip = 0;
  if (c.round >= 4 && c.round % 4 === 0) { c.stage = 'wait'; c.due = now + 2 * DAY; c.fixed = []; return 'rest'; }
  c.stage = 'probe';
  return 'again';
}
// 首页和标签上显示的一句话
export function weakLine(st) {
  const cs = Object.values(st?.wk?.c || {}).filter(c => c.stage !== 'wait').sort((a, b) => b.last - a.last);
  if (!cs.length) return st?.wk?.q?.length ? '先找出刚才那道题卡在哪' : null;
  const c = cs[0];
  return c.t && c.stage !== 'probe' ? `先补：${c.t}` : '先找出卡在哪一步';
}
export { WHOLE };
