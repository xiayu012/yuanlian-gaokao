'use client';
// 喇叭按钮：点了用手机自带语音读出来；手机不支持就不显示
import { useEffect, useState } from 'react';
import { canSpeak, speak } from '@/lib/enload';

export function Say({ text, auto = false, big = false }) {
  const [ok, setOk] = useState(false);
  useEffect(() => { setOk(canSpeak()); if (auto && canSpeak()) speak(text); }, [text, auto]);
  if (!ok) return null;
  return (
    <button type="button" className={`say ${big ? 'big' : ''}`} aria-label="读一下" onClick={e => { e.stopPropagation(); speak(text); }}>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" /><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" /></svg>
    </button>
  );
}
