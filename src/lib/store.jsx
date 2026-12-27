'use client';
import { createContext, useContext, useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { newState, indexGraph } from './engine.mjs';
import { asset } from './base';
import { isDev, setDev } from './clock.mjs';
import { ensurePh } from './ph.mjs';

// 开发者模式用另一份进度：切回正常模式，真实进度原样还在
const KEY_REAL = 'ylgk-state-v1', KEY_DEV = 'ylgk-state-dev-v1';
export const stateKey = () => (isDev() ? KEY_DEV : KEY_REAL);
const Ctx = createContext(null);
const unitCache = {};
// 物理的单元、方法、试卷编号都以 ph 开头，内容放在 /content/ph 下
export const isPhId = id => String(id || '').startsWith('ph');
let phReq = null;
const loadPhGraph = () => (phReq = phReq || fetch(asset('/content/ph/graph.json')).then(r => (r.ok ? r.json() : null)).catch(() => null));

export async function loadUnit(id) {
  if (!unitCache[id]) unitCache[id] = fetch(asset(`/content/${isPhId(id) ? 'ph/' : ''}u/${id}.json`)).then(r => r.json());
  return unitCache[id];
}
// 真高考题库（方法表、每个方法的题目引用、整套卷）
const realIdx = {};
export function loadReal(subj = '') {
  if (!realIdx[subj]) realIdx[subj] = fetch(asset(`/content/${subj ? subj + '/' : ''}zhenti/index.json`)).then(r => (r.ok ? r.json() : null)).catch(() => null);
  return realIdx[subj];
}
const zt = id => `/content/${isPhId(id) ? 'ph/' : ''}zhenti`;
const realM = {}, realP = {};
export function loadRealMethod(mid) {
  if (!realM[mid]) realM[mid] = fetch(asset(`${zt(mid)}/m/${mid}.json`)).then(r => (r.ok ? r.json() : [])).catch(() => []);
  return realM[mid];
}
export function loadRealPaper(slug) {
  if (!realP[slug]) realP[slug] = fetch(asset(`${zt(slug)}/p/${slug}.json`)).then(r => r.json());
  return realP[slug];
}
// 病因单：做错一道真题后，往下追问用的步骤和小题
const weakT = {};
export function loadWeak(mid) {
  if (!weakT[mid]) weakT[mid] = fetch(asset(`/content/weak/${mid}.json`)).then(r => (r.ok ? r.json() : null)).catch(() => null);
  return weakT[mid];
}
const resCache = {};
export async function loadResources(id) {
  if (!resCache[id]) resCache[id] = fetch(asset(`/api/res/${id}`)).then(r => (r.ok ? r.json() : { items: [] })).catch(() => ({ items: [] }));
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
  const [phGraph, setPhGraph] = useState(undefined); // 物理知识图；载不到是 null，就不排物理
  const [st, setSt] = useState(null);
  const ref = useRef(null);
  useEffect(() => {
    fetch(asset('/content/graph.json')).then(r => r.json()).then(g => { indexGraph(g); setGraph(g); });
    loadPhGraph().then(g => { if (g) indexGraph(g); setPhGraph(g || null); });
    // ?dev=1 打开开发者模式，?dev=0 关掉（记在本机）
    try { const q = new URLSearchParams(location.search).get('dev'); if (q === '1') setDev(true); else if (q === '0') setDev(false); } catch {}
    let s = null;
    try { s = JSON.parse(localStorage.getItem(stateKey())); } catch {}
    s = s && s.v === 1 ? s : newState();
    ref.current = s; setSt({ ...s });
  }, []);
  // 所有修改都走 update：改完立即存到浏览器
  const update = useCallback(fn => {
    const s = ref.current; fn(s);
    try { localStorage.setItem(stateKey(), JSON.stringify(s)); } catch {}
    setSt({ ...s });
  }, []);
  const reset = useCallback(() => { const s = newState(); ref.current = s; localStorage.setItem(stateKey(), JSON.stringify(s)); setSt({ ...s }); }, []);
  // 开发者模式：整份换掉（预设学生）
  const replace = useCallback(ns => { ref.current = ns; try { localStorage.setItem(stateKey(), JSON.stringify(ns)); } catch {} setSt({ ...ns }); }, []);
  return <Ctx.Provider value={{ graph, phGraph, st, update, reset, replace }}>{children}</Ctx.Provider>;
}
export const useApp = () => useContext(Ctx);

// 物理和数学共用上课、练习、真题、整卷这些组件：套上这一层，里面的 useApp() 拿到的就是物理的知识图和物理的进度
export function PhScope({ children }) {
  const app = useContext(Ctx);
  const { phGraph, st, update } = app;
  const sub = st?.ph;
  const up = useCallback(fn => update(s => { ensurePh(s); fn(s.ph); }), [update]);
  const value = useMemo(() => ({ ...app, graph: phGraph, st: sub?.pts ? { ...sub } : null, update: up, subj: 'ph', root: app }), [app, phGraph, sub, up]);
  // 从地图、链接直接进来，还没有物理进度：先建一份
  const need = !!st && !sub?.pts;
  useEffect(() => { if (need) update(s => ensurePh(s)); }, [need]); // eslint-disable-line
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// 学习信号 → 服务器（推荐引擎用）。失败不影响学习。
const queue = [];
let timer = null;
export function logEvent(ev) {
  if (isDev()) return; // 开发者模式的操作不进推荐模型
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
