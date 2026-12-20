// 数学、英语、语文排在同一条“继续”里：三科轮流，一科今天的事做完了就只出别的科；都做完才“今天完成”。
import { nextTask, finishTask, dayState } from './engine.mjs';
import { nextEn, finishEn, enLabel } from './en.mjs';
import { nextZh, finishZh, zhLabel } from './zh.mjs';
import { nowMs } from './clock.mjs';
export const isEn = t => !!t && String(t.kind).startsWith('en');
export const isZh = t => !!t && String(t.kind).startsWith('zh');
const ORDER = ['m', 'en', 'zh'];
export function pickAny(st, graph, now = nowMs(), { hasCalc = false, real = null, en = null, zh = null } = {}) {
  const m = nextTask(st, graph, now, { hasCalc, real });
  const day = dayState(st, now);
  const e = en ? nextEn(st, en.idx, en.n, now, { extra: !!day.done }) : null;
  const z = zh ? nextZh(st, zh, now, { extra: !!day.done }) : null;
  const mOk = m.kind !== 'daydone' && m.kind !== 'done';
  const got = { m: mOk ? m : null, en: e, zh: z };
  // 轮流：从上一件的下一科开始找（第一次用先出数学）
  const last = ORDER.indexOf(st.lastSubj || 'zh');
  for (let i = 1; i <= ORDER.length; i++) { const s = ORDER[(last + i) % ORDER.length]; if (got[s]) return got[s]; }
  return m;
}
export function finishAny(st, task, now = nowMs()) {
  if (isEn(task)) { finishEn(st, task, now); st.lastSubj = 'en'; }
  else if (isZh(task)) { finishZh(st, task, now); st.lastSubj = 'zh'; }
  else { finishTask(st, task, now); if (task.kind !== 'daydone') st.lastSubj = 'm'; }
}
export { enLabel, zhLabel };
