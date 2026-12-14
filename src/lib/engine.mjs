// 愿联高考 学习引擎：掌握度（BKT）、间隔复习、主线进度、课表、自适应定级、高考预测分。
// 纯函数，浏览器和 Node（模拟学生）共用。

export const DAY = 86400000;
// 间隔复习：间隔逐步拉长（spacing effect + retrieval practice）。单位：天。
export const INTERVALS = [1, 3, 7, 16, 35, 80, 180];
// BKT 参数（Corbett & Anderson 1995 常用默认值附近）
const P_INIT = 0.2, P_LEARN = 0.15, P_SLIP = 0.1;
export const MASTERED_AT = 0.95;
const PLACED_PL = 0.85;

export function newState(now = Date.now()) {
  return { v: 1, created: now, grade: null, placedAt: null, startSeq: 0, pts: {}, pace: 5, prefs: {}, seen: {}, streak: { days: 0, last: null }, history: [] };
}

// ---------- 图 ----------
export function indexGraph(graph) {
  if (graph._idx) return graph._idx;
  const order = [], byPoint = {}, byUnit = {};
  for (const u of graph.units) {
    byUnit[u.id] = u;
    u.points.forEach((p, i) => {
      const rec = { id: p.id, title: p.title, unit: u, i, seq: order.length };
      order.push(rec); byPoint[p.id] = { ...rec, prereq: p.prereq || [], nq: p.nq, nt: p.nt };
    });
  }
  graph._idx = { order, byPoint, byUnit };
  return graph._idx;
}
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
export function recordAnswer(st, pid, correct, { guess = 0.05, mode = 'learn', now = Date.now() } = {}) {
  const r = rec(st, pid);
  r.n++; if (correct) { r.ok++; r.run++; } else r.run = 0;
  r.last = now;
  if (mode === 'review') {
    const k = r.rv?.k ?? 0;
    if (correct) {
      const nk = Math.min(k + 1, INTERVALS.length - 1);
      r.rv = { k: nk, due: now + INTERVALS[nk] * DAY };
      r.pL = Math.min(0.995, bkt(r.pL, true, guess));
      if (r.s === 'placed' && nk >= 2) { r.s = 'mastered'; r.masteredAt = r.masteredAt || now; }
    } else {
      r.misses = (r.misses || 0) + 1;
      r.pL = bkt(r.pL, false, guess) * 0.8;
      r.rv = { k: 0, due: now + INTERVALS[0] * DAY };
      // 定级时以为会、复习发现不会：退回主线重学（这就是"随时重新定级"）
      if (r.pL < 0.6) { r.s = 'learning'; r.rv = null; }
    }
  } else {
    r.pL = bkt(r.pL, correct, guess);
    if (r.s === 'new') r.s = 'learning';
    if (r.s === 'learning' && r.pL >= MASTERED_AT && r.n >= 3 && r.run >= 2) {
      r.s = 'mastered'; r.masteredAt = now; r.rv = { k: 0, due: now + INTERVALS[0] * DAY };
    }
  }
  touchStreak(st, now);
  st.history.push([now, pid, correct ? 1 : 0, mode[0]]);
  if (st.history.length > 3000) st.history.splice(0, st.history.length - 3000);
  return r;
}

function dayKey(t) { const d = new Date(t + 8 * 3600000); return d.toISOString().slice(0, 10); } // 北京时间
function touchStreak(st, now) {
  const k = dayKey(now), s = st.streak;
  if (s.last === k) return;
  const y = dayKey(now - DAY);
  s.days = s.last === y ? s.days + 1 : 1; s.last = k;
}

// ---------- 主线 ----------
export function nextLesson(st, graph) {
  const { order } = indexGraph(graph);
  for (const p of order) if (!known(st, p.id)) return p;
  return null;
}
export function dueReviews(st, now = Date.now(), limit = 50) {
  return Object.entries(st.pts)
    .filter(([, r]) => r.rv && r.rv.due <= now && (r.s === 'mastered' || r.s === 'placed'))
    .sort((a, b) => a[1].rv.due - b[1].rv.due).slice(0, limit).map(([id]) => id);
}
// 挑战：系统主动找上门的难题——最近学会的知识点里挑难度 3 的题
export function challengePoint(st, graph, now = Date.now()) {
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
export function createPlacement(graph, gradeGuess) {
  const n = graph.units.length;
  const g = Math.max(1, Math.min(12, gradeGuess || 1));
  let lo = unitStartIndex(graph, g - 2), hi = Math.min(n, unitStartIndex(graph, g + 1)); // 第一个没掌握的单元在 [lo, hi]
  if (g <= 1) lo = 0;
  return { lo, hi, n, asked: 0, probe: null, tally: [0, 0], maxQ: 30, steps: [] };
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
export function applyPlacement(st, graph, firstUnknownUnit, now = Date.now()) {
  const units = graph.units;
  for (let i = 0; i < firstUnknownUnit; i++) {
    const dist = firstUnknownUnit - i; // 越靠近当前位置的越早抽查
    units[i].points.forEach((p, j) => {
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
export function buildTimetable(st, graph, days = 14, now = Date.now()) {
  const { order } = indexGraph(graph);
  const from = st.scheduleFrom || st.placedAt || now;
  // 从定级起点开始，计算每个知识点"按学校进度"应该上课的日期
  const slots = [];
  let d = startOfDay(from);
  const adv = () => { do { d += DAY; } while (isWeekend(d)); };
  if (isWeekend(d)) adv();
  for (const p of order) {
    if (p.unit.seq < (st.startSeq || 0)) continue;
    const periods = Math.max(1, Math.round(p.unit.hours / p.unit.points.length));
    for (let k = 0; k < periods; k++) { slots.push({ date: d, pid: p.id, part: k + 1, of: periods }); adv(); }
    if (slots.length > 900) break;
  }
  const today = startOfDay(now);
  const todaySlot = slots.find(s => s.date >= today) || null;
  const upcoming = slots.filter(s => s.date >= today && s.date < today + days * DAY);
  // 落后/超前多少节：按学校进度今天该到的位置 vs 实际主线位置
  const next = nextLesson(st, graph);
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
    // 定级时推断"会"的点（placed）不算分，复习中亲手做对确认后才算——分数只能靠真实作答涨
    for (const p of u.points) { const r = st.pts[p.id]; m += r && r.s !== 'new' && r.s !== 'placed' ? r.pL : 0; ev += r ? r.n : 0; }
    m /= u.points.length;
    const s = u.gaokao * m;
    const unc = u.gaokao * Math.min(m, 1 - m + 0.1) * (0.6 / Math.sqrt(1 + ev / 4));
    mid += s; spread += unc * unc;
    byUnit.push({ id: u.id, title: u.title, weight: u.gaokao, mastery: m, score: s });
  }
  const sd = Math.sqrt(spread);
  const low = Math.max(0, Math.round(mid - sd)), high = Math.min(150, Math.round(mid + sd));
  return { mid: Math.round(mid), low, high, byUnit };
}

// ---------- 出题 ----------
// 根据掌握度选难度；优先没做过的题；计算类知识点混入模板生成的新题（无限练习）
export function pickItem(st, unitData, pid, { rnd = Math.random, mode = 'learn' } = {}) {
  const p = unitData.points.find(x => x.id === pid);
  const r = st.pts[pid];
  const target = mode === 'challenge' ? 3 : !r || r.pL < 0.4 ? 1 : r.pL < 0.8 ? 2 : 3;
  const seen = st.seen?.[pid] || [];
  const pool = p.questions.map(q => ({ kind: 'q', id: q.id, d: q.difficulty || 2 }))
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
  const score = it => Math.abs(it.d - target) * 2 + (it.kind === 'q' ? seenPen(it.id) + exPen(it.id) : 0.5 + countRecent(seen, it.id) * 2) + rnd();
  pool.sort((a, b) => score(a) - score(b));
  return pool[0];
}
function countRecent(seen, id) { return seen.slice(-6).filter(x => x === id).length; }
export function markSeen(st, pid, itemId) {
  const all = st.seen || (st.seen = {});
  const s = all[pid] || (all[pid] = []);
  s.push(itemId); if (s.length > 40) s.shift();
}
