// 数学和英语排在同一条“继续”里：两科轮流，一科今天的事做完了就只出另一科；两科都做完才“今天完成”。
import { nextTask, finishTask, dayState } from './engine.mjs';
import { nextEn, finishEn, enLabel } from './en.mjs';
import { nowMs } from './clock.mjs';
export const isEn = t => !!t && String(t.kind).startsWith('en');
export function pickAny(st, graph, now = nowMs(), { hasCalc = false, real = null, en = null } = {}) {
  const m = nextTask(st, graph, now, { hasCalc, real });
  if (!en) return m;
  const day = dayState(st, now);
  const e = nextEn(st, en.idx, en.n, now, { extra: !!day.done });
  if (!e) return m;
  if (m.kind === 'daydone' || m.kind === 'done') return e;
  // 轮流：上一件是数学就出英语（第一次用先出数学，刚定完级不连着再测一次）
  return st.lastSubj === 'm' ? e : m;
}
export function finishAny(st, task, now = nowMs()) {
  if (isEn(task)) { finishEn(st, task, now); st.lastSubj = 'en'; }
  else { finishTask(st, task, now); if (task.kind !== 'daydone') st.lastSubj = 'm'; }
}
export { enLabel };
