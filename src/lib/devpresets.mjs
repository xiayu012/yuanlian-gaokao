// 开发者模式的预设学生：一键变成某个阶段的学生，系统接下来就按这个阶段排内容。
import { newState, indexGraph, applyPlacement, unitStartIndex, dayKey, DAY, INTERVALS, REVIEWS_PER_DAY } from './engine.mjs';

// 北京时间某天上午 9 点
const bj = (y, m, d) => Date.UTC(y, m - 1, d, 1, 0, 0);

export const PRESETS = [
  { id: 'p3', name: '小学三年级', note: '刚定级到三年级，童趣界面' },
  { id: 'g9', name: '初三', note: '刚定级到初三' },
  { id: 'g10', name: '高一刚开学', note: '试卷样式、计算专项、题型课' },
  { id: 's1', name: '高三一轮刚开始', note: '9 月，按章复习，高中新课都学完了', date: [2026, 9, 7] },
  { id: 's2', name: '高三二轮中等生', note: '3 月，专题交错，预测分 90 多，有错题和复习到期', date: [2027, 3, 10] },
  { id: 's3', name: '高三三轮冲刺尖子', note: '5 月，真题限时、每周一套整卷', date: [2027, 5, 12] },
];

const WEAK_DEMO = '2022-beijing#19';
// 简单可复现的随机数
function rng(seed) { let x = seed >>> 0 || 1; return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296); }

function master(st, pid, now, pL, rnd, dueSoon) {
  const k = 2 + Math.floor(rnd() * 3);
  const ago = (5 + Math.floor(rnd() * 120)) * DAY;
  const due = dueSoon ? now - Math.floor(rnd() * 3) * DAY - 3600e3 : now + (1 + Math.floor(rnd() * INTERVALS[k])) * DAY;
  st.pts[pid] = { s: 'mastered', pL, n: 5, ok: 4, run: 2, last: now - ago, masteredAt: now - ago, rv: { k, due } };
}

// 返回 { state, at }：at 是这个学生“现在”的时间（开发者模式据此拨动时钟）
export function makePreset(id, graph, mod = null) {
  const p = PRESETS.find(x => x.id === id);
  const at = p.date ? bj(...p.date) : Date.now();
  const { order } = indexGraph(graph);
  const rnd = rng(id.charCodeAt(0) * 97 + id.charCodeAt(1));
  const grade = { p3: 3, g9: 9, g10: 10, s1: 12, s2: 12, s3: 12 }[id];
  const st = newState(at - 400 * DAY);
  st.grade = grade;
  if (!p.date) {
    applyPlacement(st, graph, unitStartIndex(graph, grade), at);
  } else {
    // 高三：高中新课都学完了（按学校节奏高二末学完）
    applyPlacement(st, graph, unitStartIndex(graph, 10), at - 300 * DAY);
    const lvl = { s1: [0.86, 0.95], s2: [0.55, 0.85], s3: [0.95, 0.99] }[id];
    const band = { s1: 1, s2: 2, s3: 3 }[id];
    const hs = order.filter(x => x.unit.grade >= 10);
    let soon = 0;
    for (const x of hs) {
      if (x.kind === 'type' && (id === 's1' || x.band > band)) continue; // 一轮刚开始：题型课还没上
      const dueSoon = id !== 's1' && soon < 14 && rnd() < 0.18;
      if (dueSoon) soon++;
      master(st, x.id, at, lvl[0] + rnd() * (lvl[1] - lvl[0]), rnd, dueSoon);
    }
    // 初中以前的也都会了
    for (const x of order) if (x.unit.grade < 10 && x.kind !== 'type') master(st, x.id, at, 0.97, rnd, false);
    st.placedAt = at - 300 * DAY; st.scheduleFrom = st.placedAt;
    if (id !== 's1') {
      // 几道到期的错题
      const pick = hs.filter(x => st.pts[x.id]).filter((_, i) => i % 23 === 5).slice(0, 3);
      st.wrong = {};
      for (const x of pick) st.wrong[x.id] = { due: at - 2 * 3600e3, k: id === 's3' ? 1 : 0, run: 0, q: null };
      // 真题作答记录（校准预测分）
      st.real = {};
      for (const u of graph.units) if (u.grade >= 10 && u.gaokao) st.real[u.id] = id === 's3' ? { n: 8, ok: 7 } : { n: 6, ok: 4 };
    }
    // 近两周的作答记录
    for (let d = 14; d >= 1; d--) for (let j = 0; j < 6; j++) {
      const x = hs[Math.floor(rnd() * hs.length)];
      st.history.push([at - d * DAY + j * 600e3, x.id, rnd() < (id === 's3' ? 0.9 : 0.75) ? 1 : 0, 'r']);
    }
    st.streak = { days: 14, last: dayKey(at - DAY) };
  }
  // 功能演示用的小改动：noWrong 去掉错题（直接看复习）；paperNow 今天其他事都做完了（直接到整卷）
  if (mod === 'noWrong' || mod === 'paperNow') st.wrong = {};
  if (mod === 'paperNow') st.day = { k: dayKey(at), rv: REVIEWS_PER_DAY, calc: 1, les: 0, ch: 0, done: 0, ph: 0, paper: 0 };
  // drillNow：今天别的都做完，下一件是按方法练高考真题；drillRedo：再加一个 3 天前做错的方法，到期重做
  if (mod === 'drillNow' || mod === 'drillRedo') {
    st.wrong = {};
    for (const r of Object.values(st.pts)) if (r.rv && r.rv.due <= at) r.rv.due = at + 2 * DAY;
    st.day = { k: dayKey(at), rv: REVIEWS_PER_DAY, calc: 1, les: 0, ch: 0, done: 0, ph: 1, paper: 1 };
  }
  if (mod === 'drillRedo') st.meth = { 'trig.identity': { n: 1, ok: 0, run: 0, fast: 0, lv: 0, w: 1, due: at - 3600e3, last: at - 3 * DAY } };
  // weakNow：刚做错一道 2022 年北京卷的椭圆大题，下一件就是找卡在哪
  if (mod === 'weakNow') st.wk = { c: {}, q: [{ mid: 'con.vieta', qid: WEAK_DEMO, d: 4, skip: 0, at, v: 3 }], h: [] };
  return { state: st, at };
}
