'use client';
// 问老师：顶部预测分旁边的入口。打开是整屏对话，知道学生正在看的这道题/这一课。
// 只连本站自己的接口（/api/chat），不加载任何外部脚本，国内能用。
import { useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { createPortal } from 'react-dom';
import katex from 'katex';
import { marked } from 'marked';
import { useApp, uid } from '@/lib/store';
import { getChatCtx } from '@/lib/chatctx';
import { asset } from '@/lib/base';
import { mdFix } from '@/lib/plainmath.mjs';
import { GRADE_NAMES } from '@/lib/labels';
import './chat.css';

// 老师的回复：公式本站渲染；其余文字先转义，不让任何 HTML、链接、图片进页面
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function tex(m, display) {
  try { return katex.renderToString(m, { displayMode: display, throwOnError: false, strict: false, output: 'html' }); } catch { return esc(m); }
}
export function renderSafe(src) {
  const math = [];
  let s = String(src ?? '');
  s = s.replace(/\$\$([\s\S]+?)\$\$/g, (_, m) => { math.push(tex(m, true)); return `@@M${math.length - 1}@@`; });
  s = s.replace(/\\\[([\s\S]+?)\\\]/g, (_, m) => { math.push(tex(m, true)); return `@@M${math.length - 1}@@`; });
  s = s.replace(/\$([^$\n]+?)\$/g, (_, m) => { math.push(tex(m, false)); return `@@M${math.length - 1}@@`; });
  s = s.replace(/\\\((.+?)\\\)/g, (_, m) => { math.push(tex(m, false)); return `@@M${math.length - 1}@@`; });
  s = esc(s).replace(/!?\[([^\]]*)\]\(([^)]*)\)/g, '$1');
  let html = marked.parse(mdFix(s), { breaks: true });
  html = html.replace(/<\/?(a|img|iframe|script|table|thead|tbody|tr|td|th)\b[^>]*>/gi, '');
  return html.replace(/@@M(\d+)@@/g, (_, i) => math[+i]);
}

const STARTS = [
  { k: 'hint', t: '给个提示', need: 'item' },
  { k: 'full', t: '完整讲一遍', need: 'item' },
  { k: 'why', t: '我哪里错了', need: 'wrong' },
  { k: 'idea', t: '给网站提建议' },
];
const SAY = {
  hint: '给我一点提示，先别说答案。',
  full: '这道题请完整讲一遍。',
  why: '我哪里错了？',
  idea: '我想给网站提个建议：',
};
const STORE = 'ylgk-chat-v1';

export default function Chat() {
  const { st, graph } = useApp() || {};
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [ctx, setCtx] = useState({});
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const list = useRef(null);
  const ta = useRef(null);

  useEffect(() => {
    const h = () => setCtx(getChatCtx());
    h(); window.addEventListener('ylgk-chatctx', h);
    return () => window.removeEventListener('ylgk-chatctx', h);
  }, []);
  // 一道题一段对话：换题后重新开始（同一道题来回开关，对话还在）
  const key = ctx.item ? `q:${ctx.pid}:${ctx.item.id}:${ctx.item.stem?.length}` : ctx.pid ? `l:${ctx.pid}` : `p:${path}`;
  useEffect(() => {
    if (!open) return;
    try { const s = JSON.parse(sessionStorage.getItem(STORE)); if (s?.key === key) { setMsgs(s.msgs || []); return; } } catch {}
    setMsgs([]);
  }, [open, key]);
  useEffect(() => { if (open) try { sessionStorage.setItem(STORE, JSON.stringify({ key, msgs })); } catch {} }, [msgs, open, key]);
  useEffect(() => { list.current?.scrollTo?.({ top: 1e6, behavior: 'smooth' }); }, [msgs, busy]);
  useEffect(() => {
    document.body.classList.toggle('chat-open', open);
    return () => document.body.classList.remove('chat-open');
  }, [open]);

  // iPhone 弹出键盘时，对话框跟着可见区域缩小，输入框不被挡住
  const box = useRef(null);
  useEffect(() => {
    const vv = typeof window !== 'undefined' && window.visualViewport;
    if (!open || !vv) return;
    const fit = () => { const el = box.current; if (!el) return; el.style.height = `${vv.height}px`; el.style.top = `${vv.offsetTop}px`; };
    fit(); vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit);
    return () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); };
  }, [open]);
  const hidden = path?.startsWith('/placement') || ctx.exam || path?.startsWith('/dev');
  const html = useMemo(() => msgs.map(m => (m.r === 'a' ? renderSafe(m.t) : null)), [msgs]);
  if (hidden) return null;

  const send = async (t0) => {
    const t = String(t0 ?? text).trim();
    if (!t || busy) return;
    const next = [...msgs, { r: 'u', t }];
    setMsgs(next); setText(''); setBusy(true);
    const c = getChatCtx();
    const rec = c.pid && (st?.pts?.[c.pid] || st?.ph?.pts?.[c.pid]);
    const mastery = rec ? (rec.s === 'mastered' ? 1 : rec.pL ?? 0) : undefined;
    const body = {
      d: uid(), msgs: next.filter(m => !m.off).slice(-12),
      ctx: { ...c, page: c.page || path, gradeName: GRADE_NAMES[st?.grade] || '', mastery },
    };
    let reply, off = false;
    try {
      const r = await fetch(asset('/api/chat'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json();
      reply = j.text || '没收到回复，再发一次试试。'; off = !!(j.off || j.err || j.limited);
    } catch { reply = '网络断了，连上后再发一次。'; off = true; }
    // 系统提示（老师不在、断网、到上限）不算对话内容，下次不发给老师
    setMsgs(m => [...m, off ? { r: 'a', t: reply, off: true } : { r: 'a', t: reply }]);
    setBusy(false);
  };
  const start = s => {
    if (s.k === 'idea') { setText(SAY.idea); setTimeout(() => ta.current?.focus(), 0); return; }
    send(SAY[s.k]);
  };
  const starts = STARTS.filter(s => !s.need || (s.need === 'item' && ctx.item) || (s.need === 'wrong' && ctx.item && ctx.answered && !ctx.ok));
  const about = ctx.item ? '这道题' : ctx.title ? ctx.title : null;

  return (
    <>
      <button type="button" className="ask-btn" aria-label="问老师" onClick={() => setOpen(true)}>问</button>
      {open && createPortal(
        <div ref={box} className="chat" role="dialog" aria-label="问老师" onKeyDown={e => e.stopPropagation()}>
          <div className="chat-top">
            <button type="button" className="icon" aria-label="关闭" onClick={() => setOpen(false)}>×</button>
            <div className="chat-h">问老师{about && <span className="chat-about">{about}</span>}</div>
            {msgs.length ? <button type="button" className="chat-sp chat-idea" onClick={() => start({ k: 'idea' })}>提建议</button> : <span className="chat-sp" />}
          </div>
          <div className="chat-list" ref={list}>
            {!msgs.length && (
              <div className="chat-empty">
                <div className="chat-hi">{ctx.item ? '这道题哪里卡住了？' : '想问什么都可以。'}</div>
                <div className="chat-starts">
                  {starts.map(s => <button key={s.k} type="button" onClick={() => start(s)}>{s.t}</button>)}
                </div>
              </div>
            )}
            {msgs.map((m, i) => (m.r === 'u'
              ? <div key={i} className="cm u">{m.t}</div>
              : <div key={i} className="cm a rich" dangerouslySetInnerHTML={{ __html: html[i] }} />))}
            {busy && <div className="cm a wait"><i /><i /><i /></div>}
          </div>
          <form className="chat-in" onSubmit={e => { e.preventDefault(); send(); }}>
            <textarea ref={ta} rows={1} value={text} maxLength={800} placeholder="写下你的问题" enterKeyHint="send"
              onChange={e => setText(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
            <button type="submit" className="chat-send" disabled={!text.trim() || busy}>发送</button>
          </form>
        </div>, document.body
      )}
    </>
  );
}
