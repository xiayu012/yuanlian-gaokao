'use client';
// 英语内容按需载入（只载一次）
import { asset } from './base';
const cache = {};
const get = (k, p) => (cache[k] ||= fetch(asset(p)).then(r => { if (!r.ok) throw new Error(p); return r.json(); }));
export const loadEnWords = () => get('w', '/content/en/words.json');
export const loadEnIdx = () => get('i', '/content/en/idx.json');
export const loadEnEx = () => get('x', '/content/en/ex.json').catch(() => ({}));
export const loadEnItem = id => get('it:' + id, `/content/en/i/${id}.json`);
// 英语总包：词表 + 索引，/go 和首页用来排任务
export function loadEn() {
  return (cache.all ||= Promise.all([loadEnWords(), loadEnIdx()]).then(([W, idx]) => ({ W, idx, n: W.length })).catch(() => null));
}

// 读单词：用手机自带的语音（不用下载音频）
let voice = null;
function pickVoice() {
  if (typeof speechSynthesis === 'undefined') return null;
  const vs = speechSynthesis.getVoices();
  return vs.find(v => /^en[-_]US/i.test(v.lang) && /Samantha|Google US|Aaron|Nicky/i.test(v.name)) || vs.find(v => /^en[-_]US/i.test(v.lang)) || vs.find(v => /^en/i.test(v.lang)) || null;
}
export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window;
export function speak(text, rate = 0.9) {
  if (!canSpeak()) return false;
  try {
    speechSynthesis.cancel();
    if (!voice) voice = pickVoice();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US'; u.rate = rate; if (voice) u.voice = voice;
    speechSynthesis.speak(u);
    return true;
  } catch { return false; }
}
if (typeof window !== 'undefined' && 'speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => { voice = pickVoice(); };
