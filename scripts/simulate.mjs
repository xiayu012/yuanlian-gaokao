// 模拟学生自测：定级准不准、一个学期下来进度/复习/预测分是否合理。
// node scripts/simulate.mjs [学生数]
import fs from 'node:fs';
import path from 'node:path';
import * as E from '../src/lib/engine.mjs';
import { genFromTemplate } from '../src/lib/templates.mjs';
import { checkAnswer } from '../src/lib/check.mjs';

const root = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const graph = JSON.parse(fs.readFileSync(path.join(root, 'public/content/graph.json'), 'utf8'));
const unitCache = {};
const unitData = id => unitCache[id] || (unitCache[id] = JSON.parse(fs.readFileSync(path.join(root, 'public/content/u', id + '.json'), 'utf8')));
let seed = 42; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const N = +process.argv[2] || 40;
const { order } = E.indexGraph(graph);

// 题目可用性检查：每个知识点都能出题、模板能生成、标准答案能被判对
let itemErrs = 0;
for (const u of graph.units) for (const p of unitData(u.id).points) {
  for (const q of p.questions) if (q.type === 'fill' && !checkAnswer(q, q.answer)) { itemErrs++; if (itemErrs < 10) console.log('self-check fail', p.id, q.id, q.answer); }
  for (const t of p.templates || []) { const g = genFromTemplate(t, rnd); if (!g || !checkAnswer(g, g.answer)) { itemErrs++; console.log('template self-check fail', p.id, t.id); } }
}
console.log(`题库自检：标准答案被判对检查，失败 ${itemErrs} 处`);

function makeItem(ud, pid, it) {
  const p = ud.points.find(x => x.id === pid);
  if (it.kind === 't') { const g = genFromTemplate(p.templates.find(t => t.id === it.id), rnd); return { ...g, type: g.type || 'fill' }; }
  return p.questions.find(q => q.id === it.id);
}
// 学生：真实前沿 frontier（单元下标），前沿之前会（失误率 8%），之后不会（填空蒙对 3%，选择 1/选项数）
function student(frontier) {
  const skill = {};
  return {
    frontier,
    answers(item, pid, unitSeq) {
      const knows = unitSeq < frontier || (skill[pid] || 0) >= 1;
      if (knows) return rnd() > 0.08;
      return item.type === 'choice' ? rnd() < 1 / item.choices.length : rnd() < 0.03;
    },
    study(pid) { skill[pid] = (skill[pid] || 0) + (rnd() < 0.45 ? 1 : 0); }, // 每做一题有 45% 概率学会
  };
}
const results = [];
for (let s = 0; s < N; s++) {
  const frontier = Math.floor(rnd() * graph.units.length);
  const claimed = Math.max(1, Math.min(12, graph.units[Math.min(frontier, graph.units.length - 1)].grade + Math.round((rnd() - 0.5) * 4)));
  const stu = student(frontier);
  let now = Date.UTC(2027, 1, 22, 1); // 春季开学
  const st = E.newState(now); st.grade = claimed;
  const pl = E.createPlacement(graph, claimed);
  let probe;
  while ((probe = E.placementNext(pl)) !== null) {
    const u = graph.units[probe], ud = unitData(u.id);
    const pid = u.points[Math.floor(u.points.length / 2)].id;
    const it = E.pickItem(st, ud, pid, { rnd, mode: 'placement' });
    const item = makeItem(ud, pid, it);
    E.placementRecord(pl, stu.answers(item, pid, u.seq));
  }
  E.applyPlacement(st, graph, pl.lo, now);
  const placeErr = pl.lo - frontier;
  const score0 = E.predictScore(st, graph);
  // 一个学期：18 周 × 5 天，每天 1 节新课（最多 12 题）+ 到期复习
  let lessons = 0, reviews = 0, relearn = 0, answered = 0;
  for (let day = 0; day < 126; day++) {
    now += E.DAY;
    const wd = new Date(now + 8 * 3600000).getUTCDay(); if (wd === 0 || wd === 6) continue;
    for (const pid of E.dueReviews(st, now, 10)) {
      const p = E.indexGraph(graph).byPoint[pid]; const ud = unitData(p.unit.id);
      const item = makeItem(ud, pid, E.pickItem(st, ud, pid, { rnd, mode: 'review' }));
      const ok = stu.answers(item, pid, p.unit.seq); answered++;
      const r = E.recordAnswer(st, pid, ok, { mode: 'review', now, guess: item.type === 'choice' ? 1 / item.choices.length : 0.05 });
      reviews++; if (r.s === 'learning') relearn++;
    }
    const next = E.nextLesson(st, graph); if (!next) continue;
    const ud = unitData(next.unit.id);
    for (let k = 0; k < 12; k++) {
      const it = E.pickItem(st, ud, next.id, { rnd }); const item = makeItem(ud, next.id, it);
      E.markSeen(st, next.id, it.id);
      const ok = stu.answers(item, next.id, next.unit.seq); answered++;
      if (!ok) stu.study(next.id); else if (rnd() < 0.3) stu.study(next.id);
      const r = E.recordAnswer(st, next.id, ok, { now, guess: item.type === 'choice' ? 1 / item.choices.length : 0.05 });
      if (r.s === 'mastered') { lessons++; break; }
    }
  }
  const score1 = E.predictScore(st, graph);
  const tt = E.buildTimetable(st, graph, 14, now);
  results.push({ frontier, claimed, placedAt: pl.lo, placeErr, asked: pl.asked, lessons, reviews, relearn, answered, s0: `${score0.low}-${score0.high}`, s1: `${score1.low}-${score1.high}`, lead: tt.lead });
}
console.table(results.slice(0, 15));
const abs = results.map(r => Math.abs(r.placeErr));
const avg = a => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(2);
console.log(`定级：平均 ${avg(results.map(r => r.asked))} 题；|误差| 平均 ${avg(abs)} 个单元，误差≤3单元占 ${(abs.filter(x => x <= 3).length / abs.length * 100).toFixed(0)}%`);
console.log(`一学期：平均掌握新知识点 ${avg(results.map(r => r.lessons))} 个，复习 ${avg(results.map(r => r.reviews))} 次，复习发现退回重学 ${avg(results.map(r => r.relearn))} 次`);
