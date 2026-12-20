'use client';
// 语文内容按需载入（只载一次）
import { asset } from './base';
const cache = {};
const get = (k, p) => (cache[k] ||= fetch(asset(p)).then(r => { if (!r.ok) throw new Error(p); return r.json(); }));
export const loadZhItem = id => get('r:' + id, `/content/zh/real/${id}.json`);
export const loadZhText = id => get('t:' + id, `/content/zh/read/${id}.json`);
export const loadZhChapter = (b, n) => get(`c:${b}:${n}`, `/content/zh/books/${b}/${n}.json`);
// 语文总包：篇目 + 字词 + 真题索引，/go 和首页用来排任务
export function loadZh() {
  return (cache.all ||= Promise.all([get('p', '/content/zh/poems.json'), get('w', '/content/zh/words.json'), get('r', '/content/zh/real/idx.json'), get('ti', '/content/zh/read/idx.json').catch(() => null), get('bi', '/content/zh/books/idx.json').catch(() => null)])
    .then(([P, W, R, T, B]) => ({ P, W, R, T, B })).catch(() => null));
}
// 朗读：用手机自带的中文语音
export const canSpeakZh = () => typeof window !== 'undefined' && 'speechSynthesis' in window;
let voice = null;
function pickVoice() {
  const vs = speechSynthesis.getVoices();
  return vs.find(v => /^zh[-_]CN/i.test(v.lang)) || vs.find(v => /^zh/i.test(v.lang)) || null;
}
export function speakZh(text, rate = 0.85) {
  if (!canSpeakZh()) return false;
  try {
    speechSynthesis.cancel();
    if (!voice) voice = pickVoice();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'zh-CN'; u.rate = rate; if (voice) u.voice = voice;
    speechSynthesis.speak(u);
    return true;
  } catch { return false; }
}
export const stopZh = () => { try { speechSynthesis.cancel(); } catch {} };
