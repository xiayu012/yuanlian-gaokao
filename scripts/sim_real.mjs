// 模拟高考真题按方法练：各预设学生连续多天点“继续”，看真题练习、错型重做、真卷有没有按设计出现。node scripts/sim_real.mjs
import fs from 'node:fs';
import path from 'node:path';
import * as E from '../src/lib/engine.mjs';
import { makePreset, PRESETS } from '../src/lib/devpresets.mjs';
const root = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const graph = JSON.parse(fs.readFileSync(path.join(root, 'public/content/graph.json'), 'utf8'));
const real = JSON.parse(fs.readFileSync(path.join(root, 'public/content/zhenti/index.json'), 'utf8'));
const ok = (c, m) => { if (!c) { console.log('FAIL', m); process.exitCode = 1; } else console.log('ok  ', m); };
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const mids = new Set(real.methods.map(m => m.id));

function run(id, days, pOk = 0.7) {
  const { state: st, at } = makePreset(id, graph);
  let now = at; const per = [];
  for (let d = 0; d < days; d++) {
    const kinds = [];
    for (let i = 0; i < 60; i++) {
      const t = E.nextTask(st, graph, now, { hasCalc: !!graph.calc, real });
      kinds.push(t.kind === 'drill' ? `drill:${t.why}` : t.kind);
      if (t.kind === 'done') break;
      if (t.kind === 'drill') {
        if (!mids.has(t.mid)) throw new Error('unknown method ' + t.mid);
        const good = rnd() < pOk;
        E.recordMethod(st, t.mid, good, { fast: good && rnd() < 0.7, now, main: true });
        if (!good) st.meth[t.mid].wq = 'x#1';
      } else if (t.pid) {
        const good = rnd() < 0.8;
        E.recordAnswer(st, t.pid, good, { mode: t.kind === 'lesson' ? 'learn' : t.kind, now, qid: 'q1' });
        if (t.kind === 'lesson' && good) { E.recordAnswer(st, t.pid, true, { mode: 'learn', now }); E.recordAnswer(st, t.pid, true, { mode: 'learn', now }); }
      }
      E.finishTask(st, t, now);
      now += 90e3;
      if (t.kind === 'daydone') break;
    }
    per.push(kinds);
    now = at + (d + 1) * E.DAY;
  }
  return { st, per };
}
for (const p of PRESETS) {
  const { st, per } = run(p.id, 14);
  const drills = per.flat().filter(k => k.startsWith('drill'));
  const redo = drills.filter(k => k === 'drill:redo').length;
  console.log(`  ${p.name}: 14 天 真题 ${drills.length}（重做 ${redo}），方法练过 ${Object.keys(st.meth || {}).length} 个`);
  console.log('    第 5 天:', per[4].join(' '));
  if (p.id.startsWith('s')) console.log('    整卷:', per.flat().filter(k => k === 'paper').length, '套');
  if (p.id === 'p3' || p.id === 'g9') ok(drills.length === 0, `${p.name}: 还没学到高中，不出高考真题`);
  if (p.id.startsWith('s')) {
    ok(drills.length >= 14 * 2, `${p.name}: 每天都有真题按方法练`);
    ok(redo > 0, `${p.name}: 做错的方法会过几天重做`);
    ok(per.every(k => k.filter(x => x === 'daydone').length <= 1), `${p.name}: 每天最多一次完成页`);
  }
}
// 熟练度：连对且快 3 次 → 进入间隔复习
{
  const st = E.newState(); const now = Date.UTC(2027, 2, 1);
  for (let i = 0; i < 3; i++) E.recordMethod(st, 'tri.graph', true, { fast: true, now, main: true });
  const r = st.meth['tri.graph'];
  ok(r && r.lv === 1 && Math.round((r.due - now) / E.DAY) === E.INTERVALS[0], '连对且快 3 次算熟练，进入间隔复习');
  const t1 = r.due;
  E.recordMethod(st, 'tri.graph', true, { now: t1, main: true });
  ok(st.meth['tri.graph'].lv === 2 && Math.round((st.meth['tri.graph'].due - t1) / E.DAY) === E.INTERVALS[1], '熟练后到期复习做对一道，间隔拉长');
  E.recordMethod(st, 'tri.graph', false, { now, main: true });
  ok(Math.round((st.meth['tri.graph'].due - now) / E.DAY) === 3, '做错 → 3 天后换题重做');
}
console.log('done');
