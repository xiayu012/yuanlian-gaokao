// 数学、英语、语文、物理排在同一条“继续”里：轮流出，一科今天的事做完了就只出别的科；都做完才“今天完成”。
import { nextTask, finishTask, dayState, nextLesson, seniorPhase, startOfDay, DAY } from './engine.mjs';
import { nextEn, finishEn, enLabel } from './en.mjs';
import { nextZh, finishZh, zhLabel } from './zh.mjs';
import { nextPh, finishPh, phLabel } from './ph.mjs';
import { nowMs } from './clock.mjs';
export const isPh = t => !!t && t.subj === 'ph';
export const isEn = t => !!t && !isPh(t) && String(t.kind).startsWith('en');
export const isZh = t => !!t && !isPh(t) && String(t.kind).startsWith('zh');
export const SUBJ_NAMES = { m: '数学', en: '英语', zh: '语文', ph: '物理' };
const ORDER = ['m', 'en', 'zh', 'ph'];
export function pickAny(st, graph, now = nowMs(), { hasCalc = false, real = null, en = null, zh = null, ph = null } = {}) {
  const m = nextTask(st, graph, now, { hasCalc, real });
  if (m.kind === 'weak') return m; // 薄弱处排在所有科目前面
  const day = dayState(st, now);
  const e = en ? nextEn(st, en.idx, en.n, now, { extra: !!day.done }) : null;
  const z = zh ? nextZh(st, zh, now, { extra: !!day.done }) : null;
  // 数学整卷（120 分钟）和物理整卷（75 分钟）不放在同一天
  const p = ph ? nextPh(st, ph, now, { extra: !!day.done, mGrade: nextLesson(st, graph)?.unit.grade || 12, mathPaper: !!st.paperRun || !!day.paper || m.kind === 'paper' || mathPaperToday(st, now) }) : null;
  const mOk = m.kind !== 'daydone' && m.kind !== 'done';
  const got = { m: mOk ? m : null, en: e, zh: z, ph: p };
  // 轮流：从上一件的下一科开始找（第一次用先出数学）
  const last = ORDER.indexOf(st.lastSubj || 'ph');
  for (let i = 1; i <= ORDER.length; i++) { const s = ORDER[(last + i) % ORDER.length]; if (got[s]) return got[s]; }
  return m;
}
function mathPaperToday(st, now) {
  const ph = seniorPhase(now);
  return ph >= 2 && (st.grade || 0) >= 12 && (!st.paperAt || startOfDay(now) + DAY - st.paperAt >= (ph === 3 ? 7 : 14) * DAY);
}
export function finishAny(st, task, now = nowMs()) {
  if (isPh(task)) { finishPh(st, task, now); st.lastSubj = 'ph'; }
  else if (isEn(task)) { finishEn(st, task, now); st.lastSubj = 'en'; }
  else if (isZh(task)) { finishZh(st, task, now); st.lastSubj = 'zh'; }
  else { finishTask(st, task, now); if (task.kind !== 'daydone') st.lastSubj = 'm'; }
}
export { enLabel, zhLabel, phLabel };
