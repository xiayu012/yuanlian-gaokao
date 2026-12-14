'use client';
import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { newState, indexGraph } from './engine.mjs';
import { asset } from './base';

const KEY = 'ylgk-state-v1';
const Ctx = createContext(null);
const unitCache = {};

export async function loadUnit(id) {
  if (!unitCache[id]) unitCache[id] = fetch(asset(`/content/u/${id}.json`)).then(r => r.json());
  return unitCache[id];
}
const resCache = {};
export async function loadResources(id) {
  if (!resCache[id]) resCache[id] = fetch(asset(`/content/r/${id}.json`)).then(r => (r.ok ? r.json() : { items: [] })).catch(() => ({ items: [] }));
  return resCache[id];
}
export function uid() {
  if (typeof localStorage === 'undefined') return 'srv';
  let id = localStorage.getItem('ylgk-uid');
  if (!id) { id = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('ylgk-uid', id); }
  return id;
}

export function AppProvider({ children }) {
  const [graph, setGraph] = useState(null);
  const [st, setSt] = useState(null);
  const ref = useRef(null);
  useEffect(() => {
    fetch(asset('/content/graph.json')).then(r => r.json()).then(g => { indexGraph(g); setGraph(g); });
    let s = null;
    try { s = JSON.parse(localStorage.getItem(KEY)); } catch {}
    s = s && s.v === 1 ? s : newState();
    ref.current = s; setSt({ ...s });
  }, []);
  // 所有修改都走 update：改完立即存到浏览器
  const update = useCallback(fn => {
    const s = ref.current; fn(s);
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {}
    setSt({ ...s });
  }, []);
  const reset = useCallback(() => { const s = newState(); ref.current = s; localStorage.setItem(KEY, JSON.stringify(s)); setSt({ ...s }); }, []);
  return <Ctx.Provider value={{ graph, st, update, reset }}>{children}</Ctx.Provider>;
}
export const useApp = () => useContext(Ctx);

// 学习信号 → 服务器（推荐引擎用）。失败不影响学习。
const queue = [];
let timer = null;
export function logEvent(ev) {
  queue.push({ ...ev, u: uid(), t: Date.now() });
  if (!timer) timer = setTimeout(flush, 4000);
}
function flush() {
  timer = null;
  if (!queue.length) return;
  const body = JSON.stringify({ events: queue.splice(0, queue.length) });
  try {
    if (navigator.sendBeacon) navigator.sendBeacon(asset('/api/event'), new Blob([body], { type: 'application/json' }));
    else fetch(asset('/api/event'), { method: 'POST', body, headers: { 'content-type': 'application/json' }, keepalive: true });
  } catch {}
}
if (typeof window !== 'undefined') window.addEventListener('pagehide', flush);
