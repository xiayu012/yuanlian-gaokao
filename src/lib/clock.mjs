// 时间和开发者模式。开发者模式下可以“穿越”时间（只改本机，不影响服务器）。
let dev = null, off = null;
const ls = () => { try { return typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function' ? localStorage : null; } catch { return null; } };
export function isDev() {
  if (dev === null) { const s = ls(); dev = !!s && s.getItem('ylgk-dev') === '1'; }
  return dev;
}
export function setDev(on) {
  const s = ls(); dev = !!on; off = null;
  if (!s) return;
  if (on) s.setItem('ylgk-dev', '1'); else { s.removeItem('ylgk-dev'); s.removeItem('ylgk-dev-off'); }
}
export function devOffset() {
  if (off === null) { off = 0; const s = ls(); if (s && isDev()) off = +s.getItem('ylgk-dev-off') || 0; }
  return off;
}
export function setDevOffset(ms) { off = ms; const s = ls(); if (s) s.setItem('ylgk-dev-off', String(ms)); }
// 系统里“现在是什么时候”（课表、复习到期、高三几轮都按它算）
export const nowMs = () => Date.now() + devOffset();
