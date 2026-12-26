// 按高考卷面给分、计时（新高考卷：单选 5 分、多选 6 分、填空 5 分、解答题 13~17 分）
import { checkParts } from './widgets.mjs';

const STEPS_TOTAL = { 1: 10, 2: 13, 3: 17 };
export function stepsTotal(q) {
  const parts = q.parts || [];
  if (parts.length && parts.every(p => p.score != null)) return parts.reduce((s, p) => s + Number(p.score), 0);
  return q.score || q.pts || STEPS_TOTAL[q.difficulty || 2] || 13; // 真题带卷面分 pts
}
// 每一问的分值：写了 score 用 score，否则把总分按整数平分（余数给后面的问）
export function partScores(q) {
  const parts = q.parts || [];
  if (!parts.length) return [];
  if (parts.every(p => p.score != null)) return parts.map(p => Number(p.score));
  const total = stepsTotal(q), n = parts.length, base = Math.floor(total / n), rem = total - base * n;
  return parts.map((_, i) => base + (i >= n - rem ? 1 : 0));
}
export function pointsOf(q) {
  if (q.type === 'multi') return 6;
  if (q.type === 'steps') return stepsTotal(q);
  if (q.ph) return 4;
  return 5;
}
// 多选新规则：选错一个 0 分；全对 6 分；部分选对：2 个正确项每个 3 分，3 个正确项每个 2 分
export function multiScore(q, picks) {
  const ans = new Set((q.answer || []).map(Number));
  const p = [...new Set((picks || []).map(Number))];
  if (!p.length || p.some(i => !ans.has(i))) return 0;
  if (p.length === ans.size) return 6;
  if (q.ph) return 3; // 物理卷：选对但不全，一律 3 分
  const each = ans.size === 2 ? 3 : ans.size === 3 ? 2 : Math.floor(6 / Math.max(1, ans.size));
  return Math.min(6, each * p.length);
}
export function stepsScore(q, value) {
  const ok = checkParts(q, value), sc = partScores(q);
  return { ok, score: ok.reduce((s, x, i) => s + (x ? sc[i] : 0), 0), max: sc.reduce((a, b) => a + b, 0) };
}
// 目标用时（秒）
export function targetSec(q) {
  if (q.type === 'choice') return 120;
  if (q.type === 'multi') return 150;
  if (q.type === 'steps') return Math.min(720, 240 * Math.max(1, (q.parts || []).length));
  return 180;
}
export const fmtTime = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
