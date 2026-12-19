// 模拟“继续”这一条线：错题重做、复习上限与交错、计算练习、每日完成页、高三三轮、分数段。node scripts/sim_flow.mjs
import fs from 'node:fs';
import path from 'node:path';
import * as E from '../src/lib/engine.mjs';
const root = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const load = () => JSON.parse(fs.readFileSync(path.join(root, 'public/content/graph.json'), 'utf8'));
let graph = load();
const { order, byPoint } = E.indexGraph(graph);
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const ok = (c, m) => { if (!c) { console.log('FAIL', m); process.exitCode = 1; } else console.log('ok  ', m); };

// 1. seniorPhase by month
const at = (y, mo, d = 15) => Date.UTC(y, mo - 1, d, 4);
ok([9,10,11,12,1,2].every(m => E.seniorPhase(at(2027, m)) === 1), 'Sep–Feb 一轮');
ok([3,4].every(m => E.seniorPhase(at(2027, m)) === 2), 'Mar–Apr 二轮');
ok([5,6].every(m => E.seniorPhase(at(2027, m)) === 3), 'May–Jun 三轮');
ok([7,8].every(m => E.seniorPhase(at(2027, m)) === 1), 'Jul–Aug 一轮');

// 2. redo cycle
{
  let now = at(2027, 3, 1);
  const st = E.newState(now); st.grade = 10;
  const hsU = graph.units.find(u => u.grade >= 10);
  E.applyPlacement(st, graph, graph.units.indexOf(hsU), now);
  const pid = hsU.points[0].id;
  E.recordAnswer(st, pid, false, { mode: 'learn', now, qid: 'q1' });
  ok(!st.wrong?.[pid], 'learning a new lesson: a wrong answer does not go into the redo book');
  E.recordAnswer(st, pid, false, { mode: 'learn', now, qid: 'q3', book: true });
  ok(st.wrong[pid] && st.wrong[pid].k === 0 && Math.round((st.wrong[pid].due - now) / E.DAY) === 3 && st.wrong[pid].q === 'q3', 'wrong → redo in 3 days');
  ok(E.dueRedos(st, now + 2 * E.DAY, graph).length === 0 && E.dueRedos(st, now + 3 * E.DAY, graph)[0] === pid, 'redo due on day 3');
  const t = E.nextTask(st, graph, now + 3 * E.DAY);
  ok(t.kind === 'redo' && t.pid === pid && t.avoid === 'q3', 'nextTask serves redo first, avoiding the original question');
  now += 3 * E.DAY;
  E.recordAnswer(st, pid, true, { mode: 'redo', now }); E.recordAnswer(st, pid, true, { mode: 'redo', now });
  ok(st.wrong[pid].k === 1 && Math.round((st.wrong[pid].due - now) / E.DAY) === 21, 'two correct → 21 days');
  now += 21 * E.DAY;
  E.recordAnswer(st, pid, true, { mode: 'redo', now }); E.recordAnswer(st, pid, false, { mode: 'redo', now });
  ok(st.wrong[pid].k === 0 && Math.round((st.wrong[pid].due - now) / E.DAY) === 3, 'wrong redo resets to 3 days');
  for (const d of [3, 21, 90]) { now += d * E.DAY; E.recordAnswer(st, pid, true, { mode: 'redo', now }); E.recordAnswer(st, pid, true, { mode: 'redo', now }); }
  ok(!st.wrong[pid], 'passing the 90-day redo deletes the entry');
  E.recordAnswer(st, pid, false, { mode: 'placement', now });
  ok(!st.wrong[pid], 'placement answers do not create redo entries');
}

// 3. a month of days through nextTask for a mid-school and a high-school student
function runDays(grade, unitIdx, start, days, hasCalc, eager = false) {
  let now = start;
  const st = E.newState(now); st.grade = grade;
  E.applyPlacement(st, graph, unitIdx, now);
  const log = [];
  for (let d = 0; d < days; d++) {
    now = start + d * E.DAY + 3600000;
    const kinds = []; let daydone = 0, reviews = 0;
    for (let step = 0; step < 40; step++) {
      const t = E.nextTask(st, graph, now, { hasCalc });
      kinds.push(t.kind);
      if (t.kind === 'done') break;
      if (t.kind === 'daydone') { daydone++; E.finishTask(st, t, now); if (step > 20 || !eager) break; continue; }
      if (t.kind === 'calc') { st.calc = { last: now }; E.finishTask(st, t, now); continue; }
      if (t.kind === 'lesson') {
        for (let k = 0; k < 20; k++) { const r = E.recordAnswer(st, t.pid, rnd() < 0.8, { mode: 'learn', now, guess: 0.05, qid: 'q' + k }); if (r.s === 'mastered') break; }
      } else if (t.kind === 'redo') {
        E.recordAnswer(st, t.pid, rnd() < 0.8, { mode: 'redo', now }); E.recordAnswer(st, t.pid, rnd() < 0.8, { mode: 'redo', now });
      } else {
        if (t.kind === 'review') reviews++;
        const m = t.kind === 'phase' ? (E.known(st, t.pid) ? 'review' : 'learn') : t.kind === 'challenge' ? 'learn' : 'review';
        E.recordAnswer(st, t.pid, rnd() < 0.85, { mode: m, now, guess: 0.05, qid: 'q1' });
        if (t.kind === 'challenge') st.pts[t.pid].ch = now;
      }
      E.finishTask(st, t, now);
      now += 60000;
    }
    log.push({ d, kinds, daydone, reviews, rv: st.day.rv });
  }
  return { st, log };
}
const juniorIdx = graph.units.findIndex(u => u.grade === 8);
const a = runDays(8, juniorIdx, at(2027, 3, 1), 30, true);
ok(a.log.every(l => l.rv <= E.REVIEWS_PER_DAY), 'reviews ≤ 10 per day (grade 8)');
ok(a.log.every((l, i) => !l.kinds.includes('calc')), 'no calc drill for grade 8 while on junior content');
const a2 = runDays(8, juniorIdx, at(2027, 3, 1), 2, true, true);
console.log('  eager grade 8 day 0:', a2.log[0].kinds.join(' '));
ok(a.log.every(l => l.kinds.filter(k => k === 'daydone').length <= 2), 'daydone at most once per day plus the final stop (grade 8)');
ok(a.log.some(l => l.kinds.includes('challenge')), 'a challenge appears on some day');
ok(a.log.every(l => l.kinds[0] !== 'done'), 'never a dead end (grade 8)');
console.log('  grade 8 day 0:', a.log[0].kinds.slice(0, 12).join(' '));
console.log('  grade 8 day 9:', a.log[9].kinds.slice(0, 16).join(' '));

// review interleave: consecutive reviews from different units where possible
{
  const st = a.st; const now = at(2027, 6, 1);
  st.day = null; st.wrong = {};
  const seq = []; for (let i = 0; i < 10; i++) { const t = E.nextTask(st, graph, now); if (t.kind !== 'review') break; seq.push(t.pid); E.finishTask(st, t, now); }
  const units = seq.map(E.unitOf);
  const distinct = new Set(units).size;
  const same = units.filter((u, i) => i && u === units[i - 1]).length;
  console.log(`  reviews served in a row: ${seq.length}, units ${distinct}, same-unit neighbours ${same}`);
  ok(seq.length <= 10 && (distinct === 1 || same === 0), 'reviews interleaved by unit');
}

const hsIdx = graph.units.findIndex(u => u.grade >= 10);
const b = runDays(10, hsIdx, at(2027, 3, 1), 20, true);
ok(b.log.every(l => l.kinds.filter(k => k === 'calc').length === 1), 'calc drill exactly once per day (grade 10, calc present)');
const b2 = runDays(10, hsIdx, at(2027, 3, 1), 3, false);
ok(b2.log.every(l => !l.kinds.includes('calc')), 'no calc when calc.json is absent');
console.log('  grade 10 day 5:', b.log[5].kinds.slice(0, 14).join(' '));

// 4. senior phases: grade 12 placed at the end → phases by month
const lastIdx = graph.units.length;
for (const [mo, ph] of [[10, 1], [3, 2], [5, 3], [7, 1]]) {
  const c = runDays(12, lastIdx, at(2027, mo, 3), 2, false, true);
  const k = c.log[0].kinds;
  const phases = k.filter(x => x === 'phase' || x === 'lesson');
  ok(phases.length > 0 && k.filter(x => x === 'daydone').length >= 1, `grade 12 in month ${mo}: phase tasks then daydone (${k.slice(0, 12).join(' ')})`);
  const t = E.nextTask(c.st, graph, at(2027, mo, 5));
  ok(t.kind === 'redo' || t.kind === 'review' || t.phase === ph, `month ${mo} → phase ${ph}`);
}

// 5. band skips types above band (synthetic graph)
{
  const g = load();
  const u = g.units.find(x => x.grade >= 10);
  u.points.splice(1, 0, { id: u.id + 't01', title: 'T hard', kind: 'type', band: 3, prereq: [] }, { id: u.id + 't02', title: 'T easy', kind: 'type', band: 1, prereq: [] });
  const st = E.newState(); st.grade = 10; E.applyPlacement(st, g, g.units.indexOf(u));
  st.pts[u.points[0].id] = { s: 'mastered', pL: 0.99, n: 3, ok: 3, run: 3, rv: { k: 0, due: Date.now() + 9e9 } };
  ok(E.bandOf(st, g) === 1, 'fresh student is band 1');
  const n1 = E.nextLesson(st, g);
  ok(n1.id === u.id + 't02', 'nextLesson skips band-3 type and serves band-1 type');
  ok(E.unitOf(u.id + 't02') === u.id && E.unitOf(u.id + 'p03') === u.id, 'unitOf strips p/t suffix');
  const tt = E.buildTimetable(st, g, 60);
  ok(!tt.slots.some(s => s.pid === u.id + 't01') && tt.slots.some(s => s.pid === u.id + 't02'), 'timetable includes band-fitting types only');
}
// 6. slow answers
{
  const st = E.newState(); const pid = order[0].id;
  E.recordAnswer(st, pid, true, { mode: 'learn', guess: 0.05 });
  const run1 = st.pts[pid].run;
  E.recordAnswer(st, pid, true, { mode: 'learn', guess: 0.05, slow: true });
  ok(st.pts[pid].run === run1, 'slow correct does not extend run');
}
console.log('done');
