// 模拟不同水平的学生连续很多天只点“继续”：定级 → 上课（练到学会；连错两题换讲法 → 补前置 → 先放一放）→ 复习 → 错题重做 → 真题 → 整卷。
// 学生有“真实掌握度”（看不见），答对概率由掌握度、题目难度、能力决定；做题会学会，不复习会忘。
// 找卡点：同一课反复卡住、一天里同一件事反复出现、复习/错题越积越多、学了很多天没进展。
// node scripts/sim_students.mjs [天数]
import fs from 'node:fs';
import path from 'node:path';
import * as E from '../src/lib/engine.mjs';

const root = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const pub = path.join(root, 'public/content');
const graph = JSON.parse(fs.readFileSync(path.join(pub, 'graph.json'), 'utf8'));
const real = JSON.parse(fs.readFileSync(path.join(pub, 'zhenti/index.json'), 'utf8'));
const units = {};
const unitData = id => units[id] || (units[id] = JSON.parse(fs.readFileSync(path.join(pub, 'u', id + '.json'), 'utf8')));
const { byPoint, order } = E.indexGraph(graph);
const DAYS = Number(process.argv[2] || 60);

let seed = 12345;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const sig = x => 1 / (1 + Math.exp(-x));
const B = { 1: -0.8, 2: 0, 3: 0.8 };

function makeStudent({ name, ability, grade, offset, known, budget, start }) {
  const st = E.newState(start);
  st.grade = grade;
  const F = Math.max(0, Math.min(graph.units.length, E.unitStartIndex(graph, grade) + offset));
  const k = {}; // 真实掌握度
  graph.units.forEach((u, i) => u.points.forEach(p => {
    k[p.id] = i < F ? Math.max(0.05, Math.min(0.97, known + (rnd() - 0.5) * 0.25)) : 0.05;
  }));
  return { name, ability, grade, F, k, last: {}, S: {}, budget, st, start, log: { q: 0, ok: 0, lessons: 0, mastered: 0, parks: {}, ways: 0, repairs: 0, stuckLoops: 0, kinds: {}, maxDayRepeat: 0, daysNoNew: 0, errors: [], qPerLesson: [], firstDays: [] } };
}
// 遗忘：上次碰这个点以后过了多少天
function kEff(S, pid, now) {
  const k = S.k[pid] ?? 0.05, t = S.last[pid];
  if (t == null) return k;
  const dd = (now - t) / E.DAY, s = S.S[pid] || 4;
  return k * (0.7 + 0.3 * Math.exp(-dd / s));
}
function touch(S, pid, now, good) { S.k[pid] = kEff(S, pid, now); S.last[pid] = now; if (good) S.S[pid] = Math.min(400, (S.S[pid] || 4) * 1.8); }
function prereqK(S, pid, now) {
  const pr = E.prereqsOf(graph, pid).slice(0, 8);
  if (!pr.length) return 1;
  return pr.reduce((a, q) => a + kEff(S, q, now), 0) / pr.length;
}
function answer(S, pid, d, type, now) {
  const g = type === 'choice' ? 0.25 : type === 'judge' ? 0.5 : 0.03;
  const p = g + (1 - g - 0.04) * sig(4 * (kEff(S, pid, now) - 0.5) + S.ability - (B[d] ?? 0));
  return rnd() < p;
}
function learn(S, pid, now, boost = 1) {
  const r = 0.1 * Math.exp(0.45 * S.ability) * (0.35 + 0.65 * prereqK(S, pid, now)) * boost;
  S.k[pid] = Math.min(0.99, kEff(S, pid, now) + r * (1 - kEff(S, pid, now)));
  S.last[pid] = now;
}
function item(S, pid, mode, opts = {}) {
  const ud = unitData(E.unitOf(pid));
  const it = E.pickItem(S.st, ud, pid, { mode, rnd, ...opts });
  if (!it) return { id: 'none', d: 2, type: 'fill' };
  const p = ud.points.find(x => x.id === pid);
  const q = it.kind === 'q' ? p.questions.find(x => x.id === it.id) : null;
  return { id: it.id, d: it.d || 2, type: q?.type || 'fill', gen: it.kind === 't' };
}
// 上课：先看讲解，再练到学会；连错两题 → 换讲法（最多几种）→ 补最弱的前置 → 先放一放
function lesson(S, pid, now) {
  const L = S.log; L.lessons++;
  const p = byPoint[pid];
  const ud = unitData(E.unitOf(pid)), pd = ud.points.find(x => x.id === pid);
  let minutes = 5; learn(S, pid, now, 2); // 讲解本身
  const ways = (pd.ways || []).length;
  let usedWays = 1, repaired = false, boostLeft = 0, wrongRun = 0, n = 0, easy = 0;
  for (let guard = 0; guard < 60; guard++) {
    const it = item(S, pid, 'learn', { easy: easy > 0 });
    if (easy > 0) easy--;
    const ok = answer(S, pid, it.d, it.type, now);
    E.markSeen(S.st, pid, it.id);
    const r = E.recordAnswer(S.st, pid, ok, { mode: 'learn', now, qid: it.gen ? null : it.id, guess: it.type === 'choice' ? 0.25 : 0.05, graph });
    learn(S, pid, now, boostLeft-- > 0 ? 1.8 : 1);
    n++; L.q++; if (ok) L.ok++; minutes += 1.3;
    if (r.s === 'mastered') { L.mastered++; L.qPerLesson.push(n); return minutes; }
    wrongRun = ok ? 0 : wrongRun + 1;
    if (wrongRun >= 2) {
      wrongRun = 0;
      if (usedWays < ways + (pd.lesson ? 0 : 0)) { usedWays++; L.ways++; minutes += 2; learn(S, pid, now, 1.5); boostLeft = 3; easy = 2; continue; }
      if (!repaired) {
        repaired = true;
        // 最弱的前置：真实掌握度最低的那个
        const pr = E.prereqsOf(graph, pid).filter(q => byPoint[q]);
        if (pr.length) {
          const weak = pr.sort((a, b) => kEff(S, a, now) - kEff(S, b, now))[0];
          L.repairs++; minutes += 3;
          const ok2 = answer(S, weak, 1, 'fill', now);
          if (ok2) { learn(S, weak, now, 1.5); easy = 2; continue; }
          const rr = S.st.pts[weak]; if (rr && (rr.s === 'mastered' || rr.s === 'placed')) { rr.s = 'learning'; rr.pL = Math.min(rr.pL, 0.5); rr.rv = null; }
          return minutes; // 回去先学前置
        }
      }
      E.parkPoint(S.st, pid, now); L.parks[pid] = (L.parks[pid] || 0) + 1;
      return minutes;
    }
  }
  L.errors.push(`上课 60 题还没学会：${pid}`);
  return minutes;
}
function practiceOne(S, pid, mode, now, opts = {}) {
  const it = item(S, pid, mode === 'redo' || mode === 'phase' ? 'review' : mode, opts);
  const ok = answer(S, pid, it.d, it.type, now);
  E.markSeen(S.st, pid, it.id);
  const rec = mode === 'challenge' ? 'learn' : mode === 'phase' ? (E.known(S.st, pid) ? 'review' : 'learn') : mode;
  E.recordAnswer(S.st, pid, ok, { mode: rec, now, qid: it.gen ? null : it.id, guess: it.type === 'choice' ? 0.25 : 0.05, book: mode !== 'learn' && mode !== 'challenge', graph });
  touch(S, pid, now, ok); learn(S, pid, now, 0.6);
  S.log.q++; if (ok) S.log.ok++;
  return ok;
}
function drill(S, mid, now) {
  const m = real.methods.find(x => x.id === mid);
  const pts = m.u === '*' ? [] : (graph.units.find(u => u.id === m.u)?.points || []).map(p => p.id);
  const ku = pts.length ? pts.reduce((a, q) => a + kEff(S, q, now), 0) / pts.length : 0.5;
  const d = 1.5 + (m.b || 1) + rnd();
  const ok = rnd() < 0.03 + 0.93 * sig(4 * (ku - 0.5) + S.ability - (d - 2.5) * 0.7);
  E.recordMethod(S.st, mid, ok, { fast: ok && rnd() < 0.6, now });
  return ok;
}
function placement(S) {
  const pl = E.createPlacement(graph, S.grade);
  let u;
  while ((u = E.placementNext(pl)) != null) {
    const unit = graph.units[u];
    const pid = unit.points.find(p => p.kind !== 'type')?.id || unit.points[0].id;
    E.placementRecord(pl, answer(S, pid, 2, 'fill', S.start));
  }
  E.applyPlacement(S.st, graph, pl.lo, S.start);
  return pl.lo;
}

function run(S) {
  const placedAt = placement(S);
  const L = S.log;
  let prevMastered = 0;
  const backlog = [];
  for (let day = 0; day < DAYS; day++) {
    let now = S.start + day * E.DAY + 19 * 3600e3 - 8 * 3600e3; // 北京时间晚上 7 点
    let mins = 0; const seen = {};
    for (let i = 0; i < 200 && mins < S.budget; i++) {
      let t;
      try { t = E.nextTask(S.st, graph, now, { hasCalc: !!graph.calc, real }); } catch (e) { L.errors.push(`第 ${day} 天 nextTask 出错：${e.message}`); break; }
      const key = `${t.kind}:${t.pid || t.mid || ''}`;
      seen[key] = (seen[key] || 0) + 1;
      L.kinds[t.kind] = (L.kinds[t.kind] || 0) + 1;
      if (t.kind === 'done') { L.errors.push(`第 ${day} 天：全部学完了`); break; }
      if (t.kind === 'daydone') { E.finishTask(S.st, t, now); continue; }
      let m = 1.5;
      if (t.kind === 'lesson') m = lesson(S, t.pid, now);
      else if (t.kind === 'review') practiceOne(S, t.pid, 'review', now);
      else if (t.kind === 'redo') { let ok = practiceOne(S, t.pid, 'redo', now, { avoid: t.avoid }); if (ok) practiceOne(S, t.pid, 'redo', now); m = 3; }
      else if (t.kind === 'challenge') { practiceOne(S, t.pid, 'challenge', now); m = 3; }
      else if (t.kind === 'phase') { practiceOne(S, t.pid, 'phase', now); m = 2.5; }
      else if (t.kind === 'calc') m = 5;
      else if (t.kind === 'drill') { drill(S, t.mid, now); m = 4; }
      else if (t.kind === 'paper') { for (let j = 0; j < 19; j++) { const mm = real.methods[Math.floor(rnd() * real.methods.length)]; if (mm.u !== '*' && !mm.id.startsWith('old.')) drill(S, mm.id, now); } (S.st.papers = S.st.papers || []).push({ at: now }); m = 120; }
      E.finishTask(S.st, t, now);
      mins += m; now += m * 60e3;
    }
    const rep = Math.max(...Object.values(seen), 0);
    if (rep >= 4 && process.env.WHY) console.log('   重复', S.name, day, Object.entries(seen).filter(([, v]) => v >= 4));
    L.maxDayRepeat = Math.max(L.maxDayRepeat, rep);
    if (rep >= 6) L.stuckLoops++;
    if (L.mastered === prevMastered) L.daysNoNew++;
    prevMastered = L.mastered;
    backlog.push([E.dueReviews(S.st, now + 3600e3, 999).length, E.dueRedos(S.st, now + 3600e3, graph).length]);
    if (day === 6) L.firstDays = { ...L.kinds };
  }
  const repeatParks = Object.entries(L.parks).filter(([, n]) => n >= 2);
  const placedUnit = graph.units[placedAt]?.title;
  return { placedAt, placedUnit, backlog, repeatParks };
}

const START = Date.UTC(2027, 8, 1); // 9 月 1 日开学
const STUDENTS = [
  { name: '初一 基础弱', ability: -1.2, grade: 7, offset: -12, known: 0.55, budget: 30 },
  { name: '初一 中等', ability: -0.2, grade: 7, offset: -2, known: 0.75, budget: 40 },
  { name: '高一 基础弱', ability: -1.0, grade: 10, offset: -10, known: 0.55, budget: 40 },
  { name: '高一 中等', ability: 0, grade: 10, offset: -1, known: 0.8, budget: 45 },
  { name: '高一 尖子', ability: 1.3, grade: 10, offset: 2, known: 0.92, budget: 60 },
  { name: '高三 中等', ability: 0.2, grade: 12, offset: -6, known: 0.7, budget: 60 },
  { name: '高三 尖子', ability: 1.2, grade: 12, offset: 0, known: 0.9, budget: 80 },
  { name: '小学三年级 中等', ability: 0, grade: 3, offset: 0, known: 0.8, budget: 25 },
];
const rows = [];
for (const s of STUDENTS) {
  seed = 777 + rows.length * 101;
  const S = makeStudent({ ...s, start: START });
  const r = run(S);
  const L = S.log;
  const qpl = L.qPerLesson.length ? (L.qPerLesson.reduce((a, b) => a + b, 0) / L.qPerLesson.length).toFixed(1) : '-';
  const parks = Object.values(L.parks).reduce((a, b) => a + b, 0);
  const last = r.backlog[r.backlog.length - 1];
  const maxBack = r.backlog.reduce((m, b) => Math.max(m, b[0]), 0);
  console.log(`\n${s.name}（真实会到第 ${S.F} 单元，定级到第 ${r.placedAt} 单元 ${r.placedUnit || ''}）`);
  console.log(`  ${DAYS} 天：上课 ${L.lessons} 次，学会 ${L.mastered} 个点，平均每课 ${qpl} 题，换讲法 ${L.ways}，补前置 ${L.repairs}，先放一放 ${parks}（同一课放了 2 次以上：${r.repeatParks.length} 个）`);
  console.log(`  正确率 ${(L.ok / Math.max(1, L.q) * 100).toFixed(0)}%，共 ${L.q} 题；没有新进展的天数 ${L.daysNoNew}；一天里同一件事最多重复 ${L.maxDayRepeat} 次`);
  console.log(`  待复习 最多 ${maxBack}，最后一天 ${last[0]}；待重做错题 最后一天 ${last[1]}`);
  console.log(`  任务分布：${Object.entries(L.kinds).map(([k, v]) => `${k} ${v}`).join('，')}`);
  if (L.errors.length) console.log('  问题：', [...new Set(L.errors)].slice(0, 5).join('；'));
  if (r.repeatParks.length) console.log('  反复卡住的课：', r.repeatParks.slice(0, 6).map(([pid, n]) => `${byPoint[pid].title}×${n}`).join('，'));
  rows.push({ name: s.name, F: S.F, placed: r.placedAt, ...L, backlog: r.backlog, repeatParks: r.repeatParks });
}
const outI = process.argv.indexOf('--json');
if (outI > 0) fs.writeFileSync(process.argv[outI + 1], JSON.stringify(rows));
