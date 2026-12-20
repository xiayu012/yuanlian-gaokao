// 模拟学生用语文（引擎层，不经过页面）：每天把语文任务做完，看排课、复习、抽查是否合理
import fs from 'node:fs';
import { nextZh, finishZh, zhState, chunks, units, recordUnit, dueUnits, checkUnits, markKnown, nextNewSenses, dueSenses, recordSense, senseChoices, cloze, checkRecite, diffChars, clauses, RECITE_PER_SET, NEW_SENSES, SENSES_PER_SET, zhDay, stageOf } from '../src/lib/zh.mjs';
import { DAY } from '../src/lib/engine.mjs';
const P = JSON.parse(fs.readFileSync('content/zh/poems.json'));
const W = JSON.parse(fs.readFileSync('content/zh/words.json'));
const R = JSON.parse(fs.readFileSync('content/zh/real.json'));
const data = { P, W, R: R.map(r => ({ id: r.id, k: r.k, y: r.y })) };
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
// 基础：挖空、判分
ok(checkRecite('黄河入海流', '黄河入海流。'), 'check ignores punct');
ok(!checkRecite('黄河人海流', '黄河入海流。'), 'one wrong char');
ok(cloze('白日依山尽，黄河入海流。', 0).ans === '黄河入海流。', 'cloze back half');
ok(cloze('白日依山尽，黄河入海流。', 1).ans === '白日依山尽，', 'cloze front half');
ok(diffChars('黄河人海', '黄河入海流').filter(x => !x[1]).length === 2, 'diff');
for (const p of P) {
  const us = units(p); ok(us.length > 0, p.id + ' units');
  const flat = chunks(p).flat(); ok(flat.length === us.length && flat.every((x, i) => x === i), p.id + ' chunks cover');
  for (const [i, u] of us.entries()) for (const n of [0, 1]) { const c = cloze(u, n); ok(c.ans && (c.pre + c.ans + c.post) === clauses(u).join(''), `${p.id}:${i} cloze ${n}`); ok(c.ans.replace(/[^\u3400-\u9fff\u{20000}-\u{3ffff}]/gu, '').length <= 30, `${p.id}:${i} long blank ${c.ans}`); }
}
for (const [wi, w] of W.entries()) for (const si of w.s.keys()) { const { opts, right } = senseChoices(W, wi + ':' + si); ok(opts.length >= 3 && new Set(opts).size === opts.length && opts.includes(right), `choices ${w.w}${si}`); for (const e of w.s[si].ex) ok(e[0].includes(w.w), 'ex has char ' + w.w); }
// 模拟
function sim(grade, days, pRight) {
  const st = { grade, placedAt: 1 };
  let now = Date.UTC(2027, 0, 1, 2), counts = {}, perDay = [];
  for (let d = 0; d < days; d++) {
    let n = 0;
    for (let guard = 0; guard < 30; guard++) {
      const t = nextZh(st, data, now);
      if (!t) break;
      n++; counts[t.kind] = (counts[t.kind] || 0) + 1;
      const zh = zhState(st);
      if (t.kind === 'zhpoem') { const p = P.find(x => x.id === t.pid); for (const i of chunks(p)[t.c]) recordUnit(zh, p.id, i, Math.random() < 0.9, { now, first: true }); const z = zh.pz[p.id] || (zh.pz[p.id] = { s: 'learn', c: 0 }); z.c = t.c + 1; if (z.c >= chunks(p).length) z.s = 'known'; }
      if (t.kind === 'zhcheck') { const p = P.find(x => x.id === t.pid); if (Math.random() < 0.6) markKnown(zh, p, now); else zh.pz[p.id] = { s: 'learn', c: 0 }; }
      if (t.kind === 'zhrecite') for (const u of dueUnits(zh, now, RECITE_PER_SET)) recordUnit(zh, u.pid, u.i, Math.random() < pRight, { now });
      if (t.kind === 'zhwords') { const day = zhDay(zh, now); for (const k of dueSenses(zh, now).slice(0, SENSES_PER_SET)) recordSense(zh, k, Math.random() < pRight, { now }); for (const k of nextNewSenses(zh, W, Math.max(0, NEW_SENSES - day.nw))) { recordSense(zh, k, true, { now, first: true }); day.nw++; } }
      if (t.kind === 'zhreal') zh.it[t.id] = { at: now, got: 5, tot: 10 };
      finishZh(st, t, now);
    }
    perDay.push(n); now += DAY;
  }
  const zh = st.zh;
  const known = Object.values(zh.pz).filter(x => x.s === 'known').length;
  const mine = P.filter(p => p.st === stageOf(grade)).length;
  console.log(`grade ${grade}: ${days} 天，每天语文 ${Math.min(...perDay)}~${Math.max(...perDay)} 件，${JSON.stringify(counts)}，会背 ${known} 篇（本学段 ${mine}），到期 ${dueUnits(zh, now).length} 句，义项 ${Object.keys(zh.w).length}，真题 ${Object.keys(zh.it).length}`);
  ok(Math.max(...perDay) <= 9, 'too many tasks per day grade ' + grade);
  return st;
}
sim(2, 60, 0.85); sim(5, 60, 0.85); sim(8, 90, 0.85); sim(10, 120, 0.85); sim(12, 120, 0.7);
console.log(fails ? `${fails} FAIL` : 'all ok');
// 三科同一条“继续”：轮流出，三科今天的事都做完才出“今天完成”
{
  const { newState, applyPlacement } = await import('../src/lib/engine.mjs');
  const { pickAny, finishAny } = await import('../src/lib/plan.mjs');
  const graph = JSON.parse(fs.readFileSync('public/content/graph.json'));
  const t0 = Date.UTC(2026, 9, 12, 2);
  const st = newState(t0); st.grade = 10;
  applyPlacement(st, graph, graph.units.find(u => u.grade === 10).id, t0);
  const seq = []; let now = t0;
  for (let i = 0; i < 40; i++) {
    const t = pickAny(st, graph, now, { zh: data });
    seq.push(t.kind);
    if (t.kind === 'daydone') break;
    if (t.kind === 'lesson') { const r = st.pts[t.pid] || (st.pts[t.pid] = { s: 'new', pL: .2, n: 0, ok: 0, run: 0 }); r.s = 'mastered'; r.pL = .99; r.masteredAt = now; r.rv = { k: 0, due: now + 86400000 }; }
    if (t.kind === 'zhpoem') { const p = P.find(x => x.id === t.pid); const zh = zhState(st); const z = zh.pz[p.id] || (zh.pz[p.id] = { s: 'learn', c: 0 }); z.c = t.c + 1; if (z.c >= chunks(p).length) z.s = 'known'; }
    if (t.kind === 'zhcheck') markKnown(zhState(st), P.find(x => x.id === t.pid), now);
    if (t.kind === 'zhwords') { const zh = zhState(st); for (const k of nextNewSenses(zh, W, 6)) { recordSense(zh, k, true, { now, first: true }); zhDay(zh, now).nw++; } }
    if (t.kind === 'zhreal') zhState(st).it[t.id] = { at: now };
    finishAny(st, t, now); now += 10 * 60000;
  }
  console.log('一天的顺序：', seq.join(' → '));
  ok(seq[seq.length - 1] === 'daydone', 'day ends with daydone');
  ok(seq.slice(0, 4).some(k => k.startsWith('zh')), 'zh in rotation early');
}
console.log(fails ? `${fails} FAIL` : 'all ok (rotation)');
