// 愿联高考 学习引擎：掌握度（BKT）、间隔复习、主线进度、课表、自适应定级、高考预测分。
// 纯函数，浏览器和 Node（模拟学生）共用。

import { nowMs } from './clock.mjs';
import { nextWeak, weakBusy } from './weak.mjs';
export const DAY = 86400000;
// 间隔复习：间隔逐步拉长（spacing effect + retrieval practice）。单位：天。
export const INTERVALS = [1, 3, 7, 16, 35, 80, 180];
// BKT 参数（Corbett & Anderson 1995 常用默认值附近）
const P_INIT = 0.2, P_LEARN = 0.15, P_SLIP = 0.1;
export const MASTERED_AT = 0.95;
const PLACED_PL = 0.85;

export function newState(now = nowMs()) {
  return { v: 1, created: now, grade: null, placedAt: null, startSeq: 0, pts: {}, pace: 5, prefs: {}, seen: {}, streak: { days: 0, last: null }, history: [] };
}

// ---------- 图 ----------
export function indexGraph(graph) {
  if (graph._idx) return graph._idx;
  const order = [], byPoint = {}, byUnit = {};
  for (const u of graph.units) {
    byUnit[u.id] = u;
    u.points.forEach((p, i) => {
      const rec = { id: p.id, title: p.title, unit: u, i, seq: order.length, kind: p.kind || 'point', band: p.band || 1, nsrc: p.nsrc || 0 };
      order.push(rec); byPoint[p.id] = { ...rec, prereq: p.prereq || [], nq: p.nq, nt: p.nt };
    });
  }
  graph._idx = { order, byPoint, byUnit };
  return graph._idx;
}
export const unitOf = pid => String(pid).replace(/[pt]\d+$/, '');
export const isType = pid => /t\d+$/.test(pid);
export function prereqsOf(graph, pid) {
  const { byPoint, byUnit } = indexGraph(graph);
  const p = byPoint[pid];
  const out = [...p.prereq];
  if (p.i === 0) for (const uid of p.unit.prereq) out.push(...byUnit[uid].points.map(x => x.id));
  return out;
}

// ---------- 状态 ----------
export const known = (st, pid) => { const s = st.pts[pid]?.s; return s === 'mastered' || s === 'placed'; };
export const pl = (st, pid) => st.pts[pid]?.pL ?? 0;
function rec(st, pid) { return st.pts[pid] || (st.pts[pid] = { s: 'new', pL: P_INIT, n: 0, ok: 0, run: 0 }); }

function bkt(pL, correct, guess) {
  const post = correct
    ? pL * (1 - P_SLIP) / (pL * (1 - P_SLIP) + (1 - pL) * guess)
    : pL * P_SLIP / (pL * P_SLIP + (1 - pL) * (1 - guess));
  return post + (1 - post) * P_LEARN;
}

// 记录一次作答。mode: learn | review | challenge | placement
// slow：答对了但明显超时（还不够熟）——算对，但证据弱、不延长间隔。qid：题目 id（错题重做用）。unit+src：真题作答（校准预测分）
export const REDO_DAYS = [3, 21, 90];
// book：答错要不要进错题本。上课学新知识时答错是学习的一部分，学会以后靠间隔复习检验，不再进错题本（否则错题重做会挤掉新课）；
// 难题、整卷、复习里答错（以为会了其实不会）才进错题本。graph：给了就把复习的功劳分给前置知识点（见 implicitCredit）
export function recordAnswer(st, pid, correct, { guess = 0.05, mode = 'learn', now = nowMs(), slow = false, qid = null, src = false, book = mode !== 'learn', graph = null } = {}) {
  const r = rec(st, pid);
  if (slow && correct) guess = Math.max(guess, 0.5);
  r.n++; if (correct) { r.ok++; if (!slow) r.run++; } else r.run = 0;
  r.last = now;
  if (src) { const re = (st.real = st.real || {}); const u = unitOf(pid); const x = re[u] || (re[u] = { n: 0, ok: 0 }); x.n++; if (correct) x.ok++; }
  if (mode !== 'placement' && mode !== 'redo' && !correct && book) {
    const w = (st.wrong = st.wrong || {});
    w[pid] = { due: now + REDO_DAYS[0] * DAY, k: 0, run: 0, q: qid };
  }
  if (mode === 'redo') {
    // 错题闭卷重做：连对两次才过关，间隔 3 天 → 3 周 → 3 个月，三关都过就移出错题本
    r.pL = bkt(r.pL, correct, guess);
    redoStep(st, pid, correct, now, qid);
  } else if (mode === 'review') {
    const k = r.rv?.k ?? 0;
    if (correct && slow) {
      r.pL = Math.min(0.995, bkt(r.pL, true, guess));
      r.rv = { k, due: now + INTERVALS[k] * DAY };
    } else if (correct) {
      // 复习时这个点做对了：错题本里同一个点也算过了一次（不然错题越积越多，复习和重做重复考同一个点）
      if (st.wrong?.[pid] && st.wrong[pid].due <= now + 7 * DAY) redoStep(st, pid, true, now);
      const nk = Math.min(k + 1, INTERVALS.length - 1);
      r.rv = { k: nk, due: now + INTERVALS[nk] * DAY };
      r.pL = Math.min(0.995, bkt(r.pL, true, guess));
      if (r.s === 'placed' && nk >= 2) { r.s = 'mastered'; r.masteredAt = r.masteredAt || now; }
      if (graph) implicitCredit(st, graph, pid, now);
    } else {
      r.misses = (r.misses || 0) + 1;
      r.pL = bkt(r.pL, false, guess) * 0.8;
      r.rv = { k: 0, due: now + INTERVALS[0] * DAY };
      // 定级时以为会、复习发现不会：退回主线重学（这就是"随时重新定级"）
      // 退回主线重学时，错题本里这个点就不用再单独重做了（新课会重新教、重新练）
      if (r.pL < 0.6) { r.s = 'learning'; r.rv = null; if (st.wrong) delete st.wrong[pid]; }
    }
  } else {
    r.pL = bkt(r.pL, correct, guess);
    if (r.s === 'new') r.s = 'learning';
    if (r.s === 'learning' && r.pL >= MASTERED_AT && r.n >= 3 && r.run >= 2) {
      r.s = 'mastered'; r.masteredAt = now; r.rv = { k: 0, due: now + INTERVALS[0] * DAY };
      if (graph) implicitCredit(st, graph, pid, now);
    }
  }
  touchStreak(st, now);
  st.history.push([now, pid, correct ? 1 : 0, mode[0]]);
  if (st.history.length > 3000) st.history.splice(0, st.history.length - 3000);
  return r;
}

// 做对一个靠后的知识点，等于顺带复习了它用到的前置知识点（Math Academy 的“隐式复习”思路）：
// 前两层前置里快到期（两天内）的复习往后推一档，不用再单独出题。最多顺带 12 个，免得一次推太多。
export function implicitCredit(st, graph, pid, now = nowMs()) {
  const seen = new Set([pid]);
  let front = [pid], n = 0;
  for (let depth = 0; depth < 2 && n < 12; depth++) {
    const nx = [];
    for (const q of front) for (const pr of prereqsOf(graph, q)) {
      if (seen.has(pr)) continue; seen.add(pr); nx.push(pr);
      const r = st.pts[pr];
      if (!r?.rv || !(r.s === 'mastered' || r.s === 'placed') || r.rv.due > now + 2 * DAY) continue;
      const nk = Math.min(r.rv.k + 1, INTERVALS.length - 1);
      r.rv = { k: nk, due: now + INTERVALS[nk] * DAY }; r.imp = (r.imp || 0) + 1;
      if (++n >= 12) break;
    }
    front = nx;
  }
  return n;
}
function redoStep(st, pid, correct, now, qid = null) {
  const w = st.wrong?.[pid];
  if (!w) return;
  if (correct) {
    w.run++;
    if (w.run >= 2) { w.k++; w.run = 0; if (w.k >= REDO_DAYS.length) delete st.wrong[pid]; else w.due = now + REDO_DAYS[w.k] * DAY; }
  } else { w.k = 0; w.run = 0; w.due = now + REDO_DAYS[0] * DAY; if (qid) w.q = qid; }
}
export function dayKey(t) { const d = new Date(t + 8 * 3600000); return d.toISOString().slice(0, 10); } // 北京时间
function touchStreak(st, now) {
  const k = dayKey(now), s = st.streak;
  if (s.last === k) return;
  const y = dayKey(now - DAY);
  s.days = s.last === y ? s.days + 1 : 1; s.last = k;
}

// ---------- 主线 ----------
// band：只学到自己分数段需要的题型（压轴技巧等目标分上来了再学）
export function nextLesson(st, graph, band = bandOf(st, graph), now = nowMs()) {
  const { order } = indexGraph(graph);
  let parked = null;
  for (const p of order) {
    if (known(st, p.id) || (p.kind === 'type' && p.band > band)) continue;
    // 卡住先放一放的课：到期前先学后面不依赖它的课，回头再来
    const pk = st.park?.[p.id];
    if (pk && pk > now) { parked = parked || p; continue; }
    if (st.park && prereqsOf(graph, p.id).some(q => st.park[q] > now || (st.park[q] && !known(st, q)))) continue;
    return p;
  }
  return parked;
}
// 课前两道难题都对：这一课算已会（和定级一样，几天后抽查确认）
export function testOut(st, pid, now = nowMs()) {
  const r = rec(st, pid);
  Object.assign(r, { s: 'placed', pL: Math.max(r.pL, PLACED_PL), rv: { k: 0, due: now + 3 * DAY }, out: now });
}
// 卡住了：这一课先放一放（默认两天），先去学后面不依赖它的课
export function parkPoint(st, pid, now = nowMs(), days = 2) {
  (st.park = st.park || {})[pid] = now + days * DAY;
}
// 分数段（不用学生自己选）：按预测分自动定，目标 ≈ 预测分 + 20
export function bandOf(st, graph) {
  if (!st?.placedAt) return 1;
  const m = predictScore(st, graph).mid * 150 / (graph.max || 150); // 物理满分 100，折成 150 再分档
  return m < 80 ? 1 : m < 100 ? 2 : 3;
}
export const BAND_FOCUS = ['', '先拿稳选择、填空和大题第一问', '把解三角形、立体几何、概率统计大题拿满', '攻导数和圆锥曲线压轴题'];
export function dueReviews(st, now = nowMs(), limit = 50) {
  return Object.entries(st.pts)
    .filter(([, r]) => r.rv && r.rv.due <= now && (r.s === 'mastered' || r.s === 'placed'))
    .sort((a, b) => a[1].rv.due - b[1].rv.due).slice(0, limit).map(([id]) => id);
}
// 挑战：系统主动找上门的难题——最近学会的知识点里挑难度 3 的题
export function challengePoint(st, graph, now = nowMs()) {
  const { byPoint } = indexGraph(graph);
  const cands = Object.entries(st.pts).filter(([id, r]) => r.s === 'mastered' && byPoint[id] && (!r.ch || now - r.ch > 2 * DAY))
    .sort((a, b) => (b[1].masteredAt || 0) - (a[1].masteredAt || 0)).slice(0, 6);
  if (!cands.length) return null;
  return cands[Math.floor((now / DAY) % cands.length)][0];
}

// ---------- 定级 ----------
// 把"大概几年级"换成课程序列里的单元位置，再用二分法找第一个没掌握的单元。
export function unitStartIndex(graph, grade) {
  const i = graph.units.findIndex(u => u.grade >= grade);
  return i < 0 ? graph.units.length : i;
}
export function createPlacement(graph, gradeGuess, maxQ = 30) {
  const n = graph.units.length;
  const g = Math.max(1, Math.min(12, gradeGuess || 1));
  let lo = unitStartIndex(graph, g - 2), hi = Math.min(n, unitStartIndex(graph, g + 1)); // 第一个没掌握的单元在 [lo, hi]
  if (g <= 1) lo = 0;
  return { lo, hi, n, asked: 0, probe: null, tally: [0, 0], maxQ, steps: [] };
}
// 返回下一个要测的单元下标；null 表示定级结束
export function placementNext(pl) {
  if (pl.lo >= pl.hi || pl.asked >= pl.maxQ) return null;
  const mid = Math.floor((pl.lo + pl.hi) / 2);
  pl.probe = mid; return mid;
}
// 每个单元最多测 3 题，先到 2 对算"会"，先到 2 错算"不会"（一次手滑不会误判）
export function placementRecord(pl, correct) {
  pl.asked++;
  const t = pl.tally; t[correct ? 0 : 1]++;
  let decided = null;
  if (t[1] >= 2) decided = false; else if (t[0] >= 2) decided = true;
  if (decided === null) return false;
  pl.steps.push([pl.probe, decided]);
  if (decided) { pl.lo = pl.probe + 1; pl.loFromPass = true; }
  else { pl.hi = pl.probe; pl.hiFromFail = true; }
  // 比自报的强：一直答对就往后扩；比自报的弱：一直答错就往前扩
  if (pl.lo >= pl.hi && decided && !pl.hiFromFail && pl.hi < pl.n) pl.hi = Math.min(pl.n, pl.hi + 8);
  if (pl.lo >= pl.hi && !decided && !pl.loFromPass && pl.lo > 0) pl.lo = Math.max(0, pl.lo - 8);
  pl.tally = [0, 0];
  return true;
}
// 把定级结果写进状态：之前的单元记为"已会（待复习确认）"
export function applyPlacement(st, graph, firstUnknownUnit, now = nowMs()) {
  const units = graph.units;
  for (let i = 0; i < firstUnknownUnit; i++) {
    const dist = firstUnknownUnit - i; // 越靠近当前位置的越早抽查
    units[i].points.forEach((p, j) => {
      // 题型课（高考通法）定级测不到，不能跳过，照常上课
      if (p.kind === 'type') return;
      const r = st.pts[p.id];
      if (r && (r.s === 'mastered' || r.s === 'learning')) return;
      // 离当前位置近的单元：几天内抽查确认；远的：一个月后抽查一次，答对就直接算掌握
      const near = dist <= 4;
      const dueDays = near ? 1 + j + dist : Math.min(90, 20 + dist);
      st.pts[p.id] = { s: 'placed', pL: PLACED_PL, n: 0, ok: 0, run: 0, rv: { k: near ? 0 : 2, due: now + dueDays * DAY } };
    });
  }
  st.placedAt = now; st.startSeq = firstUnknownUnit; st.scheduleFrom = now;
  st.startUnit = units[firstUnknownUnit]?.id || null;
}

// ---------- 课表 ----------
// 照搬学校节奏：每个单元按教材课时，周一到周五每天一节数学新课；单元内按知识点平分课时。
export function buildTimetable(st, graph, days = 14, now = nowMs()) {
  const { order } = indexGraph(graph);
  const from = st.scheduleFrom || st.placedAt || now;
  // 从定级起点开始，计算每个知识点"按学校进度"应该上课的日期
  const slots = [];
  let d = startOfDay(from);
  const adv = () => { do { d += DAY; } while (isWeekend(d)); };
  if (isWeekend(d)) adv();
  const band = bandOf(st, graph);
  for (const p of order) {
    if (p.unit.seq < (st.startSeq || 0) && p.kind !== 'type') continue;
    if (p.kind === 'type' && p.band > band) continue;
    const periods = Math.max(1, Math.round(p.unit.hours / p.unit.points.length));
    for (let k = 0; k < periods; k++) { slots.push({ date: d, pid: p.id, part: k + 1, of: periods }); adv(); }
    if (slots.length > 900) break;
  }
  const today = startOfDay(now);
  const todaySlot = slots.find(s => s.date >= today) || null;
  const upcoming = slots.filter(s => s.date >= today && s.date < today + days * DAY);
  // 落后/超前多少节：按学校进度今天该到的位置 vs 实际主线位置
  const next = nextLesson(st, graph, band);
  const expectedIdx = slots.findIndex(s => s.date >= today);
  const actualIdx = next ? slots.findIndex(s => s.pid === next.id) : slots.length;
  const lead = expectedIdx < 0 || actualIdx < 0 ? 0 : actualIdx - expectedIdx;
  return { slots, upcoming, todaySlot, lead };
}
export function startOfDay(t) { const off = 8 * 3600000; return Math.floor((t + off) / DAY) * DAY - off; }
function isWeekend(t) { const wd = new Date(t + 8 * 3600000).getUTCDay(); return wd === 0 || wd === 6; }

// ---------- 高考预测分 ----------
// 高考数学 150 分按章节权重分配（新高考卷常见分值分布）。每章得分 = 权重 × 该章知识点平均掌握度。
// 区间宽度随作答证据增多而收窄。只用练习/复习的真实作答，不用任何 AI 对话。
export function predictScore(st, graph) {
  let mid = 0, spread = 0; const byUnit = [];
  for (const u of graph.units) {
    if (!u.gaokao) continue;
    let m = 0, ev = 0;
    // 题型课按 2 倍权重算（高考提分主要靠题型）
    let wsum = 0;
    // 定级答对推断会的点先按一半算，复习时亲手做对确认后才算满
    for (const p of u.points) { const w = p.kind === 'type' ? 2 : 1; const r = st.pts[p.id]; m += w * (!r || r.s === 'new' ? 0 : r.s === 'placed' ? 0.5 * r.pL : r.pL); wsum += w; ev += r ? r.n : 0; }
    m /= wsum || 1;
    // 用真题作答校准：做过 3 道以上真题后，掌握度掺进真题正确率
    const re = st.real?.[u.id];
    if (re && re.n >= 3) m = 0.6 * m + 0.4 * (re.ok + 1) / (re.n + 2);
    const s = u.gaokao * m;
    const unc = u.gaokao * Math.min(m, 1 - m + 0.1) * (0.6 / Math.sqrt(1 + ev / 4));
    mid += s; spread += unc * unc;
    byUnit.push({ id: u.id, title: u.title, weight: u.gaokao, mastery: m, score: s });
  }
  const sd = Math.sqrt(spread);
  const low = Math.max(0, Math.round(mid - sd)), high = Math.min(graph.max || 150, Math.round(mid + sd));
  return { mid: Math.round(mid), low, high, byUnit };
}

// ---------- 出题 ----------
// 根据掌握度选难度；优先没做过的题；计算类知识点混入模板生成的新题（无限练习）
export function pickItem(st, unitData, pid, { rnd = Math.random, mode = 'learn', avoid = null, srcFirst = false, easy = false, hard = false } = {}) {
  const p = unitData.points.find(x => x.id === pid);
  const r = st.pts[pid];
  // easy：刚卡住、换了讲法之后，先从最容易的一步重新站稳
  const target = mode === 'challenge' || hard ? 3 : easy || !r || r.pL < 0.4 ? 1 : r.pL < 0.8 ? 2 : 3;
  const seen = st.seen?.[pid] || [];
  // 竞赛挑战题只在“挑战”时出，并且优先出
  const chQ = new Set(p.questions.filter(q => q.challenge).map(q => q.id));
  const qs = mode === 'challenge' ? p.questions : p.questions.filter(q => !q.challenge);
  const pool = qs.map(q => ({ kind: 'q', id: q.id, d: q.difficulty || 2 }))
    .concat((p.templates || []).map(t => ({ kind: 't', id: t.id, d: t.difficulty || 1 })));
  // 没做过的题永远优先；做过的按“多久之前做的”排，刚做过的几道尽量不再出
  const seenPen = id => {
    const at = seen.lastIndexOf(id);
    if (at < 0) return 0;
    const age = seen.length - 1 - at;
    return age < 3 ? 50 - age : 5 + Math.max(0, 8 - age);
  };
  const exQ = new Set(p.questions.filter(q => q.ex).map(q => q.id));
  // 和课上例题一模一样的题，上课练习时排在没做过的题后面（复习时照常出）
  const exPen = id => (mode === 'learn' && exQ.has(id) ? 30 : 0);
  // 题型课：留最后一步的例题，上课时第一个出
  const leadQ = new Set(p.questions.filter(q => q.lead).map(q => q.id));
  const leadBonus = id => (mode === 'learn' && leadQ.has(id) && !seen.includes(id) ? -100 : 0);
  const srcQ = new Set(p.questions.filter(q => q.src).map(q => q.id));
  const extra = id => (mode === 'challenge' && chQ.has(id) && !seen.includes(id) ? -6 : 0) + leadBonus(id) + (avoid && id === avoid ? 80 : 0) + (srcFirst && !srcQ.has(id) ? 40 : 0) + (mode !== 'learn' && leadQ.has(id) ? 20 : 0);
  const score = it => Math.abs(it.d - target) * 2 + (it.kind === 'q' ? seenPen(it.id) + exPen(it.id) + extra(it.id) : 0.5 + countRecent(seen, it.id) * 2 + (srcFirst ? 40 : 0)) + rnd();
  pool.sort((a, b) => score(a) - score(b));
  return pool[0];
}
function countRecent(seen, id) { return seen.slice(-6).filter(x => x === id).length; }
export function markSeen(st, pid, itemId) {
  const all = st.seen || (st.seen = {});
  const s = all[pid] || (all[pid] = []);
  s.push(itemId); if (s.length > 40) s.shift();
}

// ---------- 一条流水线：系统决定下一步 ----------
// 学生只点"继续"。今天的计划：错题重做 → 到期复习（交错、每天最多 10 题）→ 计算（高中每天一组）→ 一节新课 → 一道难题 →
// "今天的任务完成了"（只出现一次）→ 之后继续上新课。新课学完了（或高三）进入一轮/二轮/三轮。
export const REVIEWS_PER_DAY = 10;
export const REDO_BEFORE = 3, REVIEW_BEFORE = 5; // 新课前最多先做几道错题、几道复习
export function dayState(st, now = nowMs()) {
  const k = dayKey(now);
  if (!st.day || st.day.k !== k) st.day = { k, rv: 0, calc: 0, les: 0, ch: 0, done: 0, ph: 0, paper: 0 };
  return st.day;
}
export function dueRedos(st, now = nowMs(), graph = null) {
  const idx = graph ? indexGraph(graph).byPoint : null;
  return Object.entries(st.wrong || {}).filter(([id, w]) => w.due <= now && (!idx || idx[id])).sort((a, b) => a[1].due - b[1].due).map(([id]) => id);
}
// 交错复习：按单元轮流取，不连着出同一章
export function interleave(pids, graph) {
  const { byPoint } = indexGraph(graph);
  const groups = new Map();
  for (const id of pids) { const u = byPoint[id]?.unit.id || unitOf(id); if (!groups.has(u)) groups.set(u, []); groups.get(u).push(id); }
  const lists = [...groups.values()], out = [];
  for (let i = 0; lists.some(l => i < l.length); i++) for (const l of lists) if (i < l.length) out.push(l[i]);
  return out;
}
export function bjMonth(now) { return new Date(now + 8 * 3600000).getUTCMonth() + 1; }
// 高三阶段：9~2 月一轮（按章复习），3~4 月二轮（专题：题型交错），5~6 月三轮（真题限时）；7~8 月按一轮
export function seniorPhase(now = nowMs()) {
  const m = bjMonth(now);
  return m >= 3 && m <= 4 ? 2 : m >= 5 && m <= 6 ? 3 : 1;
}
export const PHASE_NAMES = ['', '一轮复习', '二轮专题', '三轮真题'];
const hsGaokao = u => u.grade >= 10 && (u.gaokao || 0) > 0;
function phasePick(st, graph, phase, now, band = 3) {
  const { order } = indexGraph(graph);
  const ph = (st.phase = st.phase || {});
  if (ph.p !== phase) { ph.p = phase; ph.seen = {}; }
  let pool = order.filter(p => hsGaokao(p.unit) && !(p.kind === 'type' && p.band > band));
  if (phase === 2) { const t = pool.filter(p => p.kind === 'type'); if (t.length) pool = t; }
  if (phase === 3) { const t = pool.filter(p => p.nsrc > 0); if (t.length) pool = t; else { const ty = pool.filter(p => p.kind === 'type'); if (ty.length) pool = ty; } }
  if (!pool.length) return null;
  let left = pool.filter(p => !ph.seen[p.id]);
  if (!left.length) { ph.seen = {}; left = pool; }
  if (phase === 1) return left[0].id; // 一轮：按章节顺序
  // 二轮、三轮：交错，挑和上一题不同单元的
  const lastU = ph.last ? unitOf(ph.last) : null;
  const cands = interleave(left.map(p => p.id), graph);
  return cands.find(id => unitOf(id) !== lastU) || cands[0];
}
export function markPhaseSeen(st, pid) { const ph = (st.phase = st.phase || {}); ph.seen = ph.seen || {}; ph.seen[pid] = 1; ph.last = pid; }

// ---------- 真题方法层：按“方法/题型”刷真高考题 ----------
// real = content/zhenti/index.json：methods [{id,u(单元或*),k,b(档),name,n(可练真题数),n1,sv}]
// st.meth[mid] = { n 做过, ok 对, run 连对, fast 连续限时内对, lv 熟练级, due 下次, w 错了待重做 }
// 熟：连对 3 题且其中至少 2 题在目标时间内。熟了按间隔复习；错了 3 天后换一道同方法的题重做。
export const METH_REDO_DAYS = 3;
export function methRec(st, mid) { const m = (st.meth = st.meth || {}); return m[mid] || (m[mid] = { n: 0, ok: 0, run: 0, fast: 0, lv: 0, due: 0 }); }
export const methFluent = r => !!r && r.run >= 3 && r.fast >= 2;
export function recordMethod(st, mid, ok, { fast = false, now = nowMs(), main = true } = {}) {
  const r = methRec(st, mid);
  r.n++; r.last = now;
  if (!main) { if (ok) r.ok++; return r; }
  if (ok) {
    r.ok++; r.run++; if (fast) r.fast++;
    if (r.w) { r.w = 0; }
    // 第一次熟练要连对 3 次且至少 2 次够快；熟练后每次到期复习做对一道就把间隔拉长
    if (r.lv > 0 || methFluent(r)) { r.due = now + INTERVALS[Math.min(r.lv, INTERVALS.length - 1)] * DAY; r.lv++; r.run = 0; r.fast = 0; }
    else r.due = 0;
  } else {
    r.run = 0; r.fast = 0; r.w = 1; r.lv = Math.max(0, r.lv - 1);
    r.due = now + METH_REDO_DAYS * DAY;
  }
  return r;
}
// 学生学过的单元（有知识点已掌握）
function unitsKnown(st, graph) {
  const { byPoint } = indexGraph(graph), out = new Set();
  for (const id of Object.keys(st.pts)) if (known(st, id) && byPoint[id]) out.add(byPoint[id].unit.id);
  return out;
}
// 挑下一个要练的方法：到期的错型 > 到期复习 > 还不熟的（按分值×高考出现频率排，单元交错）
export function pickMethod(st, graph, real, { now = nowMs(), band = 3, unit = null, avoidUnit = null, avoidMids = null } = {}) {
  if (!real?.methods?.length) return null;
  const ku = unitsKnown(st, graph);
  const gradeOf = Object.fromEntries(graph.units.map(u => [u.id, u.grade]));
  if (![...ku].some(u => gradeOf[u] >= 10)) return null; // 还没学到高中，不出高考题
  // old.*：旧课标才考的（线性规划、程序框图等），现在不练
  const ok = m => m.n >= 1 && !m.id.startsWith('old.') && m.b <= band && (unit ? m.u === unit : (m.u === '*' || ku.has(m.u)));
  // 正在抓的薄弱处自己会出同类真题验收，这里不重复出
  const pool = real.methods.filter(m => ok(m) && !weakBusy(st, m.id));
  if (!pool.length) return null;
  const M = st.meth || {};
  // 交错练：今天刚练过的方法和上一题的单元先避开（有别的可选时）
  const notLast = list => list.find(m => (!avoidUnit || m.u !== avoidUnit) && !avoidMids?.has(m.id)) || list.find(m => !avoidMids?.has(m.id)) || list[0];
  const wrong = pool.filter(m => M[m.id]?.w && M[m.id].due <= now).sort((a, b) => M[a.id].due - M[b.id].due);
  if (wrong.length) return { mid: notLast(wrong).id, why: 'redo' };
  const due = pool.filter(m => M[m.id] && !M[m.id].w && M[m.id].due && M[m.id].due <= now).sort((a, b) => M[a.id].due - M[b.id].due);
  if (due.length) return { mid: notLast(due).id, why: 'review' };
  const fresh = pool.filter(m => !M[m.id] || (!M[m.id].due && !M[m.id].w));
  if (!fresh.length) return null;
  // 优先：分值高（sv）、高考常考（n1 多）、做过但没熟的先补
  const score = m => (M[m.id]?.n ? 2 : 0) + m.sv + Math.log10(1 + m.n1) - (M[m.id]?.n || 0) * 0.15;
  fresh.sort((a, b) => score(b) - score(a));
  return { mid: notLast(fresh).id, why: 'new' };
}

// 返回下一件事：{ kind: redo|review|calc|lesson|challenge|phase|drill|daydone, pid?, phase?, avoid?, mid? }
// hasCalc：计算专项题库是否存在（没有就跳过）
// lim：每天的上限（物理用，见 ph.mjs）；不给就是数学的安排
export function nextTask(st, graph, now = nowMs(), { hasCalc = false, real = null, lim = {} } = {}) {
  const { rv = REVIEWS_PER_DAY, rvFirst = REVIEW_BEFORE, rd = Infinity, rdFirst = REDO_BEFORE, lesson = true, challenge = true, drill = true, phase: phaseN = 8, paper = true, paperGap = [0, 0, 14, 7] } = lim;
  const day = dayState(st, now);
  const { byPoint } = indexGraph(graph);
  // 薄弱处永远排第一：没过关就不撤（每天有上限，做完这一份再学新课）
  const wk = real?.weak && !st.paperRun ? nextWeak(st, now) : null; // 整卷做到一半的先做完
  if (wk) return wk;
  // 每天先做一点错题和复习，然后一定上一节新课，剩下的错题、复习放在新课后面：
  // 不然基础弱的学生错题和复习越积越多，天天做旧题、学不到新东西
  const redo = (day.rd || 0) < rd ? dueRedos(st, now, graph) : [];
  const redoTask = () => ({ kind: 'redo', pid: redo[0], avoid: st.wrong[redo[0]].q });
  const due = day.rv < rv ? dueReviews(st, now, 60).filter(id => byPoint[id]) : [];
  const reviewTask = () => { const lastU = day.lastRv ? unitOf(day.lastRv) : null; const seq = interleave(due, graph); return { kind: 'review', pid: seq.find(id => unitOf(id) !== lastU) || seq[0] }; };
  if (redo.length && (day.rd || 0) < rdFirst) return redoTask();
  if (due.length && day.rv < rvFirst) return reviewTask();
  const band = bandOf(st, graph);
  const next = nextLesson(st, graph, band);
  const hsNow = (st.grade || 0) >= 10 || (next ? next.unit.grade >= 10 : Object.keys(st.pts).some(id => byPoint[id]?.unit.grade >= 10));
  if (hasCalc && hsNow && !day.calc) return { kind: 'calc' };
  // 高三：主线已到高中内容时，按一轮/二轮/三轮走；一轮里没学会的知识点直接上课
  const senior = (st.grade || 0) >= 12 && (!next || next.unit.grade >= 10);
  if (next && !senior) {
    if (!day.les && lesson) return { kind: 'lesson', pid: next.id };
    if (redo.length) return redoTask();
    if (due.length) return reviewTask();
    if (!day.ch && challenge) { const ch = challengePoint(st, graph, now); if (ch) return { kind: 'challenge', pid: ch }; }
    // 高中学过的章节：每天一道真高考题（按方法挑），让学生知道学的东西在高考里长什么样
    if (!day.dr && real && drill) { const pm = pickMethod(st, graph, real, { now, band: Math.min(band, 2), avoidMids: new Set(day.drs || []) }); if (pm) return { kind: 'drill', mid: pm.mid, why: pm.why }; }
    if (!day.done) return { kind: 'daydone' };
    return { kind: 'lesson', pid: next.id };
  }
  // 新课全部学完（或高三）：复习三轮
  const phase = seniorPhase(now);
  if (redo.length) return redoTask();
  if (due.length) return reviewTask();
  // 整卷实战：三轮每周一套、二轮每两周一套（19 题 120 分钟）；做到一半离开，下次接着做
  if (st.paperRun && paper) return { kind: 'paper', phase };
  if (phase >= 2 && paper && !day.paper && !day.ph && (!st.paperAt || now - st.paperAt >= paperGap[phase] * DAY)) return { kind: 'paper', phase };
  if (day.ph >= phaseN && !day.done) return { kind: 'daydone', phase };
  // 真题方法刷题：错型到期先重做；二轮以刷方法为主（三题里两题），一轮跟着当前章节，三轮补最弱的方法
  if (real) {
    const ph = st.phase || {};
    const lastU = ph.last ? unitOf(ph.last) : null;
    const lastMu = (real.methods.find(m => m.id === day.lastDr) || {}).u || null;
    const wantDrill = phase === 2 ? (day.ph % 3 !== 2) : phase === 3 ? (day.ph % 2 === 1) : (day.ph % 2 === 1);
    const avoidMids = new Set(day.drs || []);
    const pmw = pickMethod(st, graph, real, { now, band, avoidUnit: lastMu, avoidMids });
    if (pmw && pmw.why === 'redo') return { kind: 'drill', phase, mid: pmw.mid, why: 'redo' };
    if (wantDrill) {
      let pm = phase === 1 && lastU ? (pickMethod(st, graph, real, { now, band, unit: lastU, avoidMids }) || pmw) : pmw;
      if (pm && avoidMids.has(pm.mid) && pmw) pm = pmw; // 本章只剩今天做过的方法：换别的章，不连着刷同一种
      if (pm) return { kind: 'drill', phase, mid: pm.mid, why: pm.why };
    }
  }
  const pid = phasePick(st, graph, phase, now, band);
  if (pid) return known(st, pid) || phase !== 1 ? { kind: 'phase', phase, pid } : { kind: 'lesson', pid, phase };
  if (next) return { kind: 'lesson', pid: next.id };
  if (!day.done) return { kind: 'daydone' };
  return { kind: 'done' };
}
// 做完一件事后记账
export function finishTask(st, task, now = nowMs()) {
  const day = dayState(st, now);
  if (task.kind === 'review') { day.rv++; day.lastRv = task.pid; }
  else if (task.kind === 'redo') day.rd = (day.rd || 0) + 1;
  else if (task.kind === 'calc') day.calc = 1;
  else if (task.kind === 'lesson') { day.les++; if (task.phase) { day.ph += 3; markPhaseSeen(st, task.pid); } }
  else if (task.kind === 'challenge') day.ch = 1;
  else if (task.kind === 'daydone') day.done = 1;
  else if (task.kind === 'phase') { day.ph++; markPhaseSeen(st, task.pid); }
  else if (task.kind === 'drill') { day.dr = (day.dr || 0) + 1; day.lastDr = task.mid; day.drs = [...(day.drs || []), task.mid].slice(-6); if (task.phase) day.ph++; }
  else if (task.kind === 'paper') { day.paper = 1; day.ph = Math.max(day.ph, 8); st.paperAt = now; }
}
export function taskLabel(task, graph) {
  const t = graph ? indexGraph(graph).byPoint[task.pid]?.title : '';
  switch (task.kind) {
    case 'redo': return '错题重做';
    case 'review': return '复习';
    case 'calc': return '计算练习';
    case 'lesson': return task.phase ? `${PHASE_NAMES[task.phase]}：${t}` : t ? `新课：${t}` : '新课';
    case 'challenge': return '一道难题';
    case 'phase': return PHASE_NAMES[task.phase];
    case 'drill': return task.why === 'redo' ? '错型重做' : '高考真题';
    case 'paper': return '整卷实战';
    case 'weak': return task.due ? '回头查一次薄弱处' : '补薄弱处';
    case 'daydone': return '今天的任务完成了';
    default: return '';
  }
}
