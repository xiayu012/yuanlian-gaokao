// 模拟学生检查英语引擎：词汇量估得准不准、每天排的事合不合理、60 天后学了多少。
// node scripts/sim_en.mjs
import fs from 'node:fs';
import { newState, DAY } from '../src/lib/engine.mjs';
import { enState, createTest, testNext, testRecord, testFinish, vocabSize, nextEn, finishEn, nextNewWord, dueWords, learnWord, recordWord, reviewMode, recordItem, recordListen, enDay, NEW_PER_SET, REVIEWS_PER_SET, coverage } from '../src/lib/en.mjs';
const W = JSON.parse(fs.readFileSync(new URL('../public/content/en/words.json', import.meta.url)));
const idx = JSON.parse(fs.readFileSync(new URL('../public/content/en/idx.json', import.meta.url)));
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
let fails = 0;
const check = (c, m) => { if (!c) { fails++; console.log('  FAIL', m); } };

for (const [name, trueN, grade] of [['小学生', 250, 4], ['初中生', 1500, 8], ['高一', 2600, 10], ['高三好', 4500, 12], ['学霸', 7000, 12], ['一年级', 0, 1]]) {
  const t0 = Date.UTC(2026, 8, 1);
  const st = newState(t0); st.grade = grade;
  const knows = new Set(); for (let w = 0; w < W.length; w++) if (w < trueN ? rnd() < 0.95 : rnd() < 0.04) knows.add(w);
  let now = t0;
  const first = nextEn(st, idx, W.length, now);
  if (grade < 3) { check(first === null, '一年级不该有英语'); console.log(name, 'no English ok'); continue; }
  check(first?.kind === 'entest', 'first task is test');
  const t = createTest(rnd); let asked = 0, it;
  while ((it = testNext(t))) { asked++; const k = knows.has(it.w); const skip = !k && rnd() < 0.6; testRecord(t, k || (!skip && rnd() < 0.25), skip); }
  testFinish(st, t, now);
  const est = vocabSize(st);
  console.log(`${name}: 真实约 ${knows.size}，测 ${asked} 题，估 ${est}，从第 ${st.en.start} 个词开始背`);
  check(Math.abs(est - knows.size) < Math.max(400, knows.size * 0.25), `估计偏差太大 ${est} vs ${knows.size}`);
  const counts = { enwords: 0, enread: 0, enex: 0, enlisten: 0 }; const kinds = {};
  for (let d = 0; d < 60; d++) {
    now = t0 + d * DAY + 10 * 3600000;
    for (let s = 0; s < 12; s++) {
      const task = nextEn(st, idx, W.length, now);
      if (!task) break;
      counts[task.kind] = (counts[task.kind] || 0) + 1;
      const en = st.en;
      if (task.kind === 'enwords') {
        const due = dueWords(en, now).slice(0, REVIEWS_PER_SET);
        for (const w of due) { const ok = knows.has(w) || rnd() < 0.85; recordWord(en, w, ok, { now }); if (ok && reviewMode(en.w[w]) === 'spell') knows.add(w); }
        const day = enDay(en, now);
        for (let i = 0; i < NEW_PER_SET && day.nw < 10; i++) { const w = nextNewWord(en, W.length); if (w == null) break; learnWord(en, w, now); recordWord(en, w, true, { now, first: true }); day.nw++; }
      } else if (task.kind === 'enlisten') {
        const x = idx.items.find(i => i.id === task.id); kinds['lis:' + x.f] = (kinds['lis:' + x.f] || 0) + 1;
        check(coverage(en, x) >= 0.93, `听力太难 ${x.id}`);
        recordListen(en, { id: x.id, fmt: x.f }, Array.from({ length: x.nq }, () => ({ ok: rnd() < coverage(en, x) - 0.15, t: 'detail' })), now);
      } else if (task.kind === 'enread' || task.kind === 'enex') {
        const ids = task.ids || [task.id];
        for (const id of ids) { const x = idx.items.find(i => i.id === id); kinds[x.k] = (kinds[x.k] || 0) + 1; recordItem(en, { id, kind: x.k }, Array.from({ length: x.nq }, () => ({ ok: rnd() < coverage(en, x) - 0.2 }))); }
      }
      finishEn(st, task, now);
      now += 20 * 60000;
    }
  }
  const learned = Object.values(st.en.w).filter(r => r.s === 'known').length;
  console.log(`  60 天：背词 ${counts.enwords} 组，阅读 ${counts.enread} 篇，听力 ${counts.enlisten} 段，题型 ${counts.enex} 次；背会 ${learned}，估计词汇量 ${vocabSize(st)}`, JSON.stringify(kinds));
  check(counts.enwords >= 60, '背词组数太少');
  if (trueN >= 2600) check(counts.enread >= 10, '高中生阅读太少');
  if (trueN <= 250) check(!kinds.read, '小学生不该推高考阅读');
  if (trueN >= 250 && trueN < 2600) check((kinds.ext || 0) >= 10, '小学初中该有简单文章读');
  if (trueN >= 1500) check(counts.enlisten >= 20, '听力太少');
  if (trueN >= 2600) check((kinds['lis:gk1'] || 0) + (kinds['lis:gk2'] || 0) >= 10, '高中生该练仿高考听力');
}
// 数学英语同一条“继续”：轮流出，英语今天的事做完才出“今天完成”
{
  const { applyPlacement } = await import('../src/lib/engine.mjs');
  const { pickAny, finishAny, isEn } = await import('../src/lib/plan.mjs');
  const graph = JSON.parse(fs.readFileSync(new URL('../public/content/graph.json', import.meta.url)));
  const t0 = Date.UTC(2026, 9, 12, 2);
  const st = newState(t0); st.grade = 10;
  applyPlacement(st, graph, graph.units.find(u => u.grade === 10).id, t0);
  const seq = [];
  let now = t0;
  for (let i = 0; i < 40; i++) {
    const t = pickAny(st, graph, now, { en: { idx, n: W.length } });
    seq.push(t.kind);
    if (t.kind === 'daydone') break;
    if (t.kind === 'entest') { st.en.p = [1, 1, 1, .95, .9, .8, .6, .4, .2, .1]; st.en.start = 2216; }
    if (t.kind === 'enwords') { const en = st.en; for (let j = 0; j < 5; j++) { const w = nextNewWord(en, W.length); learnWord(en, w, now); enDay(en, now).nw++; } }
    if (t.kind === 'lesson') { const r = st.pts[t.pid] || (st.pts[t.pid] = { s: 'new', pL: .2, n: 0, ok: 0, run: 0 }); r.s = 'mastered'; r.pL = .99; r.masteredAt = now; r.rv = { k: 0, due: now + DAY }; }
    finishAny(st, t, now); now += 10 * 60000;
  }
  console.log('一天的顺序：', seq.join(' → '));
  check(seq[0] !== 'entest', '刚定级完第一件不该是英语测试');
  check(seq.includes('entest') && seq.includes('enwords') && seq.includes('enread'), '一天里该有英语测试、背词、阅读');
  check(seq[seq.length - 1] === 'daydone', '最后是今天完成');
}
console.log(fails ? `${fails} FAIL` : 'all ok');
process.exit(fails ? 1 : 0);
