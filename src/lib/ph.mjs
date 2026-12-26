// 物理：和数学用同一套引擎（定级、讲解、练到学会、间隔复习、错题重做、真题方法、整卷），是单独的一份进度 st.ph。
// 这里只管三件事：什么时候开始学物理、物理一天排多少、开发者模式指定下一件。
import { newState, indexGraph, nextTask, finishTask, dayState, applyPlacement, unitStartIndex, nextLesson, known, taskLabel, startOfDay, dueReviews, DAY, INTERVALS } from './engine.mjs';
import { nowMs } from './clock.mjs';

export const PH_FROM_GRADE = 8;
// 现在几年级：选的年级 + 之后过了几个 9 月 1 日
export function gradeNow(st, now = nowMs()) {
  if (st?.grade == null) return null;
  const sy = t => { const d = new Date(t + 8 * 3600000); return d.getUTCFullYear() - (d.getUTCMonth() < 8 ? 1 : 0); };
  return Math.min(12, st.grade + Math.max(0, sy(now) - sy(st.placedAt || st.created || now)));
}
// mGrade：数学主线现在学到几年级（选“说不清”的人按这个判断）
export function phOn(st, now = nowMs(), mGrade = 0) {
  if (!st || st.ph?.off) return false;
  if (st.ph?.placedAt) return true;
  const g = gradeNow(st, now);
  return g == null ? true : g >= PH_FROM_GRADE || mGrade > PH_FROM_GRADE;
}
export function ensurePh(st, now = nowMs()) {
  if (!st.ph || !st.ph.pts) st.ph = { ...newState(now), ...(st.ph?.off ? { off: 1 } : {}) };
  return st.ph;
}
export const phHigh = st => (st?.ph?.grade || st?.grade || 0) >= 10;
// 测起点：只测几个单元，十来道题以内
export const PH_TEST_MAX = 14;

// 隔几天上一节新课：按“学段结束前两个月学完”倒推，时间充裕就隔两三天一节，来不及就每天一节
export function lessonGap(sub, graph, now) {
  const g = sub.grade || 10;
  if (g >= 12) return 1;
  const last = g <= 9 ? 9 : 12; // 初中：九年级结束前学完初中物理；高中：高二结束前学完高中物理（高三复习）
  const d = new Date(now + 8 * 3600000), m = d.getUTCMonth();
  const schoolYear = d.getUTCFullYear() - (m < 8 ? 1 : 0);
  const end = Date.UTC(schoolYear + 1 + ((g <= 9 ? 9 : 11) - g), 5, 1);
  const left = indexGraph(graph).order.filter(p => p.unit.grade <= last && !known(sub, p.id) && !(p.kind === 'type' && p.band > 2)).length;
  const days = Math.max(1, (end - now) / DAY - 60);
  return Math.max(1, Math.min(3, Math.floor(days * 0.85 / Math.max(1, left))));
}
// 四科一起学，物理一天的量要小：复习最多 6 题、错题最多 3 个；不上新课的那天才出难题和真题
function limits(sub, graph, now, { mathPaper = false } = {}) {
  const gap = lessonGap(sub, graph, now);
  // 初中物理学完了、还没上高中：先巩固，不自动往高中的内容赶（今天的事做完还想学，照样能往后学）
  const ahead = sub.grade <= 9 && (nextLesson(sub, graph)?.unit.grade || 12) >= 10;
  const lesson = ahead ? false : !sub.lesAt || startOfDay(now) - sub.lesAt >= gap * DAY || sub.lesAt === startOfDay(now);
  const did = dayState(sub, now).les > 0;
  const backlog = dueReviews(sub, now, 60).length;
  return { rv: backlog > 25 ? 10 : 6, rvFirst: 3, rd: 3, rdFirst: 2, lesson: lesson && backlog < 40, challenge: !lesson && !did, drill: !lesson && !did && sub.grade >= 10, phase: 4, paper: !mathPaper, paperGap: [0, 0, 21, 14] };
}
// PH = { graph, real }。返回今天物理的下一件（带 subj:'ph'），没有了返回 null
export function nextPh(st, PH, now = nowMs(), { extra = false, mGrade = 0, mathPaper = false } = {}) {
  if (!PH?.graph || !st?.placedAt) return null;
  if (st.ph?.force) return { ...st.ph.force, subj: 'ph' }; // 开发者模式：指定下一件
  if (!phOn(st, now, mGrade)) return null;
  const sub = ensurePh(st, now), g = gradeNow(st, now);
  sub.grade = Math.max(PH_FROM_GRADE, g != null && g >= PH_FROM_GRADE ? g : mGrade || 10);
  if (!sub.placedAt) {
    if (sub.grade > PH_FROM_GRADE) return { kind: 'phtest', subj: 'ph' };
    applyPlacement(sub, PH.graph, 0, now); // 刚开始学物理的那一年：不用测，从头学
  }
  const day = dayState(sub, now);
  if (extra) day.done = 1;
  const t = nextTask(sub, PH.graph, now, { real: PH.real, lim: limits(sub, PH.graph, now, { mathPaper }) });
  if (t.kind === 'daydone' || t.kind === 'done') return null;
  return { ...t, subj: 'ph' };
}
export function finishPh(st, task, now = nowMs()) {
  const sub = ensurePh(st, now);
  delete sub.force;
  if (task.kind === 'phtest') return;
  if (task.kind === 'lesson') sub.lesAt = startOfDay(now);
  finishTask(sub, task, now);
}
export function phLabel(t, graph) { return t.kind === 'phtest' ? '物理：先测一测' : `物理 · ${taskLabel(t, graph)}`; }

// ---------- 开发者模式 ----------
// 把物理进度设成“学到这个年级”的样子
export function devPhState(graph, grade, now = nowMs()) {
  const s = newState(now - 200 * DAY); s.grade = Math.max(8, grade || 10);
  if (s.grade < 12) { applyPlacement(s, graph, unitStartIndex(graph, s.grade), now - 30 * DAY); return s; }
  applyPlacement(s, graph, graph.units.length, now - 100 * DAY);
  indexGraph(graph).order.forEach((p, i) => { if (p.kind === 'type' && p.band > 1) return; const k = 2 + (i * 7) % 3; s.pts[p.id] = { s: 'mastered', pL: 0.78 + (i * 13 % 20) / 100, n: 5, ok: 4, run: 2, last: now - 9 * DAY, masteredAt: now - (5 + i % 60) * DAY, rv: { k, due: now + (1 + (i * 11) % INTERVALS[k]) * DAY } }; });
  return s;
}
// k：test | next | lesson[:知识点] | review[:知识点] | redo | challenge | phase | drill[:方法] | paper | paperend | off
export function devForcePh(st, PH, k, now = nowMs()) {
  const [kind, arg] = [k.split(':')[0], k.split(':').slice(1).join(':')];
  if (kind === 'test') { st.ph = newState(now); return; }
  if (kind === 'off') { ensurePh(st, now).off = 1; return; }
  if (!st.ph?.placedAt || st.ph.off) st.ph = devPhState(PH.graph, gradeNow(st, now), now);
  const sub = st.ph, { order, byPoint } = indexGraph(PH.graph);
  if (kind === 'next') return;
  const learnt = order.filter(p => known(sub, p.id) && p.kind !== 'type');
  const pid = byPoint[arg] ? arg : kind === 'lesson' ? nextLesson(sub, PH.graph)?.id : (learnt[learnt.length - 1] || order[0]).id;
  if (kind === 'drill') sub.force = { kind, mid: arg || PH.real?.methods.find(m => m.n1 > 3)?.id, why: 'new' };
  else if (kind === 'paper') { delete sub.paperRun; sub.force = { kind, phase: 3 }; }
  else if (kind === 'paperend') { // 直接看整卷的出分页（模拟作答）
    const P = [4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 6, 9, 13, 15, 13], got = [4, 4, 0, 4, 4, 4, 5, 3, 0, 5, 4, 6, 9, 5, 0];
    sub.paperRun = { t0: now - 73 * 60000, real: 'ph-hn2021', title: '2021 年湖南卷', qs: P.map((pts, i) => ({ real: 'ph-hn2021', q: i + 1, t: i < 6 ? 'choice' : i < 10 ? 'multi' : 'steps', pts, d: 3 })),
      ans: got.map((pts, i) => ({ ok: pts === P[i] ? 1 : 0, pts, ms: (i < 10 ? 2.9 : 8) * 60000, skip: 0, at: now })) };
    sub.force = { kind: 'paper', phase: 3 };
  }
  else sub.force = { kind, pid, ...(kind === 'phase' ? { phase: 2 } : {}) };
}
