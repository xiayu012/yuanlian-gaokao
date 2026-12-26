// 四科一起点“继续”：长期跑下去，看每天多少分钟、复习会不会越积越多、每科是不是都轮得到、物理能不能学完、高三有没有真题和整卷。
// node scripts/sim_ph.mjs            四种学生各跑一段；  WHO=高一 DAYS=400 node scripts/sim_ph.mjs
import fs from 'node:fs';
import * as E from '../src/lib/engine.mjs';
import * as EN from '../src/lib/en.mjs';
import * as ZH from '../src/lib/zh.mjs';
import { pickAny, finishAny, isPh, isEn, isZh } from '../src/lib/plan.mjs';
import { gradeNow, phOn, lessonGap, devForcePh, PH_TEST_MAX } from '../src/lib/ph.mjs';
const J = f => JSON.parse(fs.readFileSync(new URL('../' + f, import.meta.url)));
const graph = J('public/content/graph.json'), real = J('public/content/zhenti/index.json');
const phG = J('public/content/ph/graph.json'), phR = J('public/content/ph/zhenti/index.json');
E.indexGraph(graph); E.indexGraph(phG);
const W = J('public/content/en/words.json'), idx = J('public/content/en/idx.json');
const P = J('content/zh/poems.json'), ZW = J('content/zh/words.json');
const zh0 = { P, W: ZW, R: J('content/zh/real.json').map(r => ({ id: r.id, k: r.k, y: r.y })), T: J('content/zh/read.json').map(t => ({ id: t.id, lv: t.lv, g: t.g, n: t.n })), B: J('content/zh/books.json').map(b => ({ id: b.id, t: b.t, st: b.st, ch: b.ch.map(c => ({ n: c.n, len: c.len })) })) };
let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('  FAIL', m); } else if (process.env.V) console.log('  ok', m); };
const { DAY } = E;

// 做一件事，返回大约几分钟
function doTask(st, t, now, p) {
  if (isEn(t)) {
    const en = st.en;
    if (t.kind === 'entest') { en.p = st.grade >= 10 ? [1, 1, 1, .95, .9, .8, .6, .4, .2, .1] : [1, .8, .5, .3, .2, .1, .1, 0, 0, 0]; en.start = st.grade >= 10 ? 2216 : 700; return 5; }
    if (t.kind === 'enwords') { const due = EN.dueWords(en, now).slice(0, EN.REVIEWS_PER_SET); for (const w of due) EN.recordWord(en, w, rnd() < p + 0.05, { now }); const day = EN.enDay(en, now); let k = 0; for (; k < EN.NEW_PER_SET && day.nw < 10; k++) { const w = EN.nextNewWord(en, W.length); if (w == null) break; EN.learnWord(en, w, now); EN.recordWord(en, w, true, { now, first: true }); day.nw++; } return due.length * 0.12 + k * 0.4; }
    for (const id of t.ids || [t.id]) { const x = idx.items.find(i => i.id === id); if (!x) continue; if (t.kind === 'enlisten') EN.recordListen(en, { id, fmt: x.f }, Array.from({ length: x.nq }, () => ({ ok: rnd() < p, t: 'detail' })), now); else EN.recordItem(en, { id, kind: x.k }, Array.from({ length: x.nq }, () => ({ ok: rnd() < p }))); }
    return t.kind === 'enlisten' ? 5 : 8;
  }
  if (isZh(t)) {
    const zh = ZH.zhState(st), g = st.grade;
    if (t.kind === 'zhpoem') { const q = P.find(x => x.id === t.pid); for (const i of ZH.chunks(q)[t.c]) ZH.recordUnit(zh, q.id, i, rnd() < 0.9, { now, first: true }); const z = zh.pz[q.id] || (zh.pz[q.id] = { s: 'learn', c: 0 }); z.c = t.c + 1; if (z.c >= ZH.chunks(q).length) z.s = 'known'; return 5; }
    if (t.kind === 'zhcheck') { const q = P.find(x => x.id === t.pid); if (rnd() < 0.6) ZH.markKnown(zh, q, now); else zh.pz[q.id] = { s: 'learn', c: 0 }; return 2; }
    if (t.kind === 'zhrecite') { const u = ZH.dueUnits(zh, now, ZH.RECITE_PER_SET); for (const x of u) ZH.recordUnit(zh, x.pid, x.i, rnd() < p, { now }); return u.length * 0.5; }
    if (t.kind === 'zhwords') { const day = ZH.zhDay(zh, now); const d = ZH.dueSenses(zh, now).slice(0, ZH.SENSES_PER_SET); for (const k of d) ZH.recordSense(zh, k, rnd() < p, { now }); let n = 0; for (const k of ZH.nextNewSenses(zh, ZW, Math.max(0, ZH.NEW_SENSES - day.nw))) { ZH.recordSense(zh, k, true, { now, first: true }); day.nw++; n++; } return (d.length + n) * 0.25; }
    if (t.kind === 'zhreal') { zh.it[t.id] = { at: now, got: 5, tot: 10 }; return 9; }
    if (t.kind === 'zhtext') { const x = zh0.T.find(y => y.id === t.id); ZH.recordText(ZH.rdState(zh, g), x, [0, 1, 2].filter(() => rnd() < p).length, 3, now); return 6; }
    if (t.kind === 'zhbook') { const b = zh0.B.find(y => y.id === t.b), c = b.ch.find(y => y.n === t.n); ZH.recordChapter(ZH.zhState(st).rd, b, t.n, 2, 2, c.len, now); return 8; }
    return 5;
  }
  const S = isPh(t) ? st.ph : st, G = isPh(t) ? phG : graph, R = isPh(t) ? phR : real;
  switch (t.kind) {
    case 'phtest': { // 真实水平：到 phF 单元之前都会
      const pl = E.createPlacement(G, S.grade, PH_TEST_MAX); let u; while ((u = E.placementNext(pl)) != null) E.placementRecord(pl, u < st._phF ? rnd() < 0.9 : rnd() < 0.15);
      E.applyPlacement(S, G, pl.lo, now); st._asked = pl.asked; st._lo = pl.lo; return 1 + pl.asked; }
    case 'lesson': { let n = 0; for (; n < 25; n++) { const r = E.recordAnswer(S, t.pid, rnd() < p, { mode: 'learn', now, qid: 'q' + n, graph: G }); if (r.s === 'mastered') break; } return 5 + (n + 1) * 1.2; }
    case 'review': E.recordAnswer(S, t.pid, rnd() < p + 0.05, { mode: 'review', now, qid: 'q', graph: G }); return 1.3;
    case 'redo': { const a = rnd() < p; E.recordAnswer(S, t.pid, a, { mode: 'redo', now }); if (a) E.recordAnswer(S, t.pid, rnd() < p, { mode: 'redo', now }); return a ? 3 : 1.5; }
    case 'challenge': E.recordAnswer(S, t.pid, rnd() < p - 0.2, { mode: 'learn', now, graph: G }); S.pts[t.pid].ch = now; return 3;
    case 'phase': E.recordAnswer(S, t.pid, rnd() < p, { mode: E.known(S, t.pid) ? 'review' : 'learn', now, qid: 'q', graph: G }); return 3;
    case 'calc': return 4;
    case 'drill': { ok(R.methods.some(m => m.id === t.mid && m.n > 0), `方法 ${t.mid} 没有题`); const g = rnd() < p - 0.05; E.recordMethod(S, t.mid, g, { fast: g && rnd() < 0.7, now }); return 5; }
    case 'paper': { const done = new Set(S.realPapersDone || []); const pp = R.papers.filter(x => x.exam && !done.has(x.s))[0]; if (pp) S.realPapersDone = [...done, pp.s]; return isPh(t) ? 75 : 120; }
    default: return 0;
  }
}
const PEOPLE = [
  { name: '小学四年级', grade: 4, start: [2026, 9, 1], days: 60, p: 0.8, phF: 0 },
  { name: '初二', grade: 8, start: [2026, 9, 1], days: 640, p: 0.8, phF: 0 },
  { name: '初三', grade: 9, start: [2026, 9, 1], days: 290, p: 0.8, phF: 12 },
  { name: '高一', grade: 10, start: [2026, 9, 1], days: 730, p: 0.8, phF: 22 },
  { name: '高一基础弱', grade: 10, start: [2026, 9, 1], days: 365, p: 0.68, phF: 14 },
  { name: '高三', grade: 12, start: [2026, 9, 1], days: 280, p: 0.82, phF: 44 },
  { name: '高三不考物理', grade: 12, start: [2026, 9, 1], days: 60, p: 0.82, phF: 44, off: 1 },
];
const avg = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
for (const s of PEOPLE) {
  if (process.env.WHO && s.name !== process.env.WHO) continue;
  seed = 91;
  const t0 = Date.UTC(s.start[0], s.start[1] - 1, s.start[2], 11), st = E.newState(t0);
  st.grade = s.grade; st._phF = s.phF;
  E.applyPlacement(st, graph, Math.max(0, E.unitStartIndex(graph, s.grade) - 1), t0);
  const log = [], kinds = {}; let firstPh = null; const total = +process.env.DAYS || s.days;
  for (let d = 0; d < total; d++) {
    const now0 = t0 + d * DAY; let now = now0; const min = { m: 0, en: 0, zh: 0, ph: 0 }, seq = [], what = {};
    let end = false;
    for (let i = 0; i < 120; i++) {
      const t = pickAny(st, graph, now, { hasCalc: !!graph.calc, real, en: { idx, n: W.length }, zh: zh0, ph: { graph: phG, real: phR } });
      if (t.kind === 'daydone' || t.kind === 'done') { end = true; finishAny(st, t, now); break; }
      const k = isPh(t) ? 'ph' : isEn(t) ? 'en' : isZh(t) ? 'zh' : 'm';
      if (k === 'ph' && !firstPh) firstPh = { d, i, kind: t.kind };
      seq.push(k); what[`${k}:${t.kind}`] = (what[`${k}:${t.kind}`] || 0) + 1; if (k === 'ph') kinds[t.kind] = (kinds[t.kind] || 0) + 1;
      if (t.kind === 'phtest' && s.off) { st.ph.off = 1; finishAny(st, t, now); continue; }
      min[k] += doTask(st, t, now, s.p); finishAny(st, t, now); now += 60000;
    }
    ok(end, `${s.name} 第 ${d} 天没有结束 ${end ? '' : JSON.stringify(what)}`);
    log.push({ d, ...min, all: min.m + min.en + min.zh + min.ph, seq, rv: st.ph?.pts ? E.dueReviews(st.ph, now, 999).length : 0, rd: st.ph?.pts ? E.dueRedos(st.ph, now, phG).length : 0, mrv: E.dueReviews(st, now, 999).length, paper: seq.length && (min.m > 100 || min.ph > 70) });
  }
  const norm = log.filter(l => !l.paper && l.d > 0), tail = norm.slice(-60);
  const ords = E.indexGraph(phG).order, g2 = gradeNow(st, t0 + (total - 1) * DAY);
  const mine = ords.filter(p => p.unit.grade <= (s.grade <= 9 ? 9 : 12)), pts = mine.filter(p => p.kind !== 'type'), kn = pts.filter(p => st.ph?.pts && E.known(st.ph, p.id)).length, ty = mine.filter(p => p.kind === 'type'), kt = ty.filter(p => st.ph?.pts && E.known(st.ph, p.id)).length;
  console.log(`\n${s.name}（${total} 天，结束时 ${g2} 年级）`);
  console.log(`  每天分钟（不算整卷日）：平均 ${avg(norm.map(l => l.all)).toFixed(0)}，最多 ${Math.max(...norm.map(l => l.all)).toFixed(0)}；数学 ${avg(norm.map(l => l.m)).toFixed(0)} 英语 ${avg(norm.map(l => l.en)).toFixed(0)} 语文 ${avg(norm.map(l => l.zh)).toFixed(0)} 物理 ${avg(norm.map(l => l.ph)).toFixed(0)}（物理最多 ${Math.max(...norm.map(l => l.ph)).toFixed(0)}）`);
  if (!firstPh) { console.log('  没有物理'); ok(s.grade < 8, `${s.name} 应该有物理`); continue; }
  console.log(`  第一件物理：第 ${firstPh.d + 1} 天第 ${firstPh.i + 1} 件 ${firstPh.kind}${st._asked ? `，测 ${st._asked} 题，定到第 ${st._lo} 单元（真实 ${s.phF}）` : ''}`);
  console.log(`  物理件数：${JSON.stringify(kinds)}；会的知识点 ${kn}/${pts.length}，题型课 ${kt}/${ty.length}；最后两个月平均积压 复习 ${avg(tail.map(l => l.rv)).toFixed(1)} 错题 ${avg(tail.map(l => l.rd)).toFixed(1)}（最多 ${Math.max(...log.map(l => l.rv))} / ${Math.max(...log.map(l => l.rd))}）`);
  console.log('  第 3 天顺序：', log[2].seq.join(' '));
  if (s.off) { ok(!kinds.lesson && Object.keys(kinds).length === 1, '关掉以后不该再有物理'); continue; }
  ok(s.grade >= 8, `${s.name} 不该有物理`);
  ok(avg(norm.map(l => l.ph)) <= (s.grade === 12 ? 32 : 25), `${s.name} 物理每天太多`);
  ok(Math.max(...norm.map(l => l.ph)) <= 65, `${s.name} 某天物理太多`);
  ok(avg(tail.map(l => l.rv)) < 12, `${s.name} 物理复习积压`);
  ok(avg(tail.map(l => l.rd)) < 8, `${s.name} 物理错题积压`);
  if (total >= 280) ok(kn >= pts.length * (s.grade === 10 && total < 500 ? 0.65 : s.grade === 12 ? 0.94 : 0.97), `${s.name} 物理没学完 ${kn}/${pts.length}`);
  // 每科都轮得到：每个正常日子四科都有
  const four = norm.filter(l => new Set(l.seq).size === 4).length / norm.length;
  console.log(`  四科都出现的日子 ${(four * 100).toFixed(0)}%`);
  ok(four > 0.6, `${s.name} 四科不均`);
  // 只学 40 分钟就停的人，最早几件里也要有物理
  ok(avg(norm.map(l => l.seq.indexOf('ph') < 0 ? 9 : l.seq.indexOf('ph'))) < 5, `${s.name} 物理排得太靠后`);
  if (s.grade >= 10) ok((kinds.drill || 0) > total / 20, `${s.name} 真题太少`);
  if (s.grade === 12) { ok((kinds.paper || 0) >= 3, '高三物理整卷太少'); ok(log.every(l => !(l.m > 100 && l.ph > 70)), '同一天出了两套整卷'); }
}
// 老用户的进度（没有 st.ph）能接上；年级边界；选“说不清”的人
if (!process.env.WHO || process.env.WHO === 'edge') {
  const now = Date.UTC(2026, 11, 26, 4);
  for (const [g, want] of [[1, false], [7, false], [8, true], [10, true], [12, true]]) { const st = E.newState(now); st.grade = g; E.applyPlacement(st, graph, E.unitStartIndex(graph, g), now); delete st.ph; ok(phOn(st, now) === want, `年级 ${g} 物理 ${want}`); }
  const a = E.newState(now); a.grade = 7; E.applyPlacement(a, graph, 60, Date.UTC(2026, 5, 1)); ok(gradeNow(a, now) === 8 && phOn(a, now), '七年级过了 9 月升八年级，开始有物理');
  const b = E.newState(now); b.grade = 4; b.placedAt = now; ok(phOn(b, now, 10) && !phOn(b, now, 5), '“说不清”按数学学到的位置判断');
  const c = E.newState(now); c.grade = 10; E.applyPlacement(c, graph, 90, now); c.lastSubj = 'zh';
  const t = pickAny(c, graph, now, { ph: { graph: phG, real: phR } }); ok(t.subj === 'ph' && t.kind === 'phtest', '老用户第一次轮到物理是测起点');
  c.ph.off = 1; ok(pickAny(c, graph, now, { ph: { graph: phG, real: phR } }).subj !== 'ph', '关掉后不出'); delete c.ph.off; ok(pickAny(c, graph, now, { ph: { graph: phG, real: phR } }).subj === 'ph', '打开后又出');
  for (const k of ['next', 'lesson', 'review', 'redo', 'challenge', 'phase', 'drill', 'paper', 'lesson:phab05p03', 'drill:ph.kin.graph']) { devForcePh(c, { graph: phG, real: phR }, k, now); const x = pickAny(c, graph, now, { ph: { graph: phG, real: phR } }); ok(x && x.subj === 'ph', `开发者 ${k}`); }
  for (const g of [8, 9, 10, 11, 12]) { const s = E.newState(now); s.grade = g; console.log(`  ${g} 年级 12 月从头学：每 ${lessonGap(s, phG, now)} 天一节`); }
}
console.log(fails ? `${fails} FAIL` : 'all ok');
process.exit(fails ? 1 : 0);
