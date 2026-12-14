'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useApp, loadUnit, loadResources, logEvent } from '@/lib/store';
import { indexGraph, prereqsOf, known, unitOf, MASTERED_AT } from '@/lib/engine.mjs';
import { asset } from '@/lib/base';
import Rich from '@/components/Rich';
import Practice from '@/components/Practice';
import { Progress, BottomBar, Loading } from '@/components/ui';
import { isDev } from '@/lib/clock.mjs';
import { setChatCtx } from '@/lib/chatctx';
import { cleanVideoTitle, videoFits } from '@/lib/vtitle.mjs';

// 一节课（讲解 → 视频 → 练习到掌握）。onNext：学会后去哪
export function LessonLoader({ pid, onNext }) {
  const { graph, st, update } = useApp() || {};
  const [ud, setUd] = useState(null);
  useEffect(() => { setUd(null); loadUnit(unitOf(pid)).then(setUd).catch(() => setUd({ points: [] })); }, [pid]);
  if (!graph || !st || !ud) return <Loading />;
  const { byPoint } = indexGraph(graph);
  const meta = byPoint[pid];
  const p = ud.points.find(x => x.id === pid);
  if (!meta || !p) return <div className="center"><div className="ask">没有这一课</div><Link className="btn quiet" href="/">回到今天</Link></div>;
  const missing = prereqsOf(graph, pid).filter(q => !known(st, q));
  return <Lesson key={pid} pid={pid} p={p} hs={meta.unit.grade >= 10} unitId={meta.unit.id} st={st} update={update} onNext={onNext}
    need={missing[0] ? { id: missing[0], title: byPoint[missing[0]]?.title } : null} />;
}

// 讲解切成小段：按段落合并到适中长度，例题、易错单独一屏
function splitLesson(md) {
  const raw = String(md || '').split(/\n\s*\n/).map(s => s.trim()).filter(Boolean);
  const ps = [];
  for (const x of raw) {
    if (ps.length && ((ps[ps.length - 1].match(/\$\$/g) || []).length % 2)) ps[ps.length - 1] += '\n\n' + x; else ps.push(x);
  }
  const len = s => s.replace(/\$[^$]*\$/g, 'xx').length;
  const out = [];
  let cur = '', curLen = 0, headOnly = false;
  for (const x of ps) {
    const l = len(x);
    const marker = /^(\*\*)?(例|易错|注意|小结|总结|想一想|练一练|方法)/.test(x) || /^#/.test(x);
    if (cur && !headOnly && (curLen >= 150 || (marker && curLen >= 30) || curLen + l > 320)) { out.push(cur); cur = ''; curLen = 0; }
    const first = !cur;
    cur = cur ? `${cur}\n\n${x}` : x; curLen += l;
    headOnly = first && /^(\*\*[^*\n]+\*\*[:：]?|#+ .*)$/.test(x);
  }
  if (cur) out.push(cur);
  return out;
}

// B 站外链播放器：用新版（isOutside，手机上也能放）、不弹幕、不自动播；
// 加载那几秒先显示“正在加载”，不让人对着一块黑屏；下面始终有“去哔哩哔哩看”兜底。
const bvOf = it => (it?.id?.startsWith('bv:') ? it.id.slice(3) : (it?.embed?.match(/bvid=(BV\w+)/) || [])[1]);
export function embedSrc(it) {
  const bv = bvOf(it);
  return bv ? `https://player.bilibili.com/player.html?isOutside=true&bvid=${bv}&p=1&autoplay=0&danmaku=0&high_quality=1` : it.embed;
}
// 手机和 Safari 上，B 站外链播放器拿不到自己的登录信息（第三方 Cookie 被拦），常常只放一段 16 秒的“非常抱歉”，
// 而且网页这边看不到它出错。所以这些设备不嵌播放器，直接在哔哩哔哩自己的页面（或 App）里放。
export function embedOk() {
  if (typeof navigator === 'undefined') return true;
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod|Android|Mobile|HarmonyOS/i.test(ua)) return false;
  if (/Safari\//.test(ua) && !/Chrome|Chromium|CriOS|Edg|Firefox|FxiOS/.test(ua)) return false;
  if (typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1 && /Macintosh/.test(ua)) return false;
  return true;
}
export function appUrl(it) {
  const bv = bvOf(it);
  if (!bv) return it.url;
  const mobile = typeof navigator !== 'undefined' && /iPhone|iPad|iPod|Android|Mobile/i.test(navigator.userAgent);
  return mobile ? `https://m.bilibili.com/video/${bv}` : `https://www.bilibili.com/video/${bv}/`;
}
function VideoOverlay({ it, canSwap, onClose, onSwap, onBroken }) {
  const [ready, setReady] = useState(false);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setReady(false); setSlow(false);
    const t = setTimeout(() => setSlow(true), 9000);
    return () => clearTimeout(t);
  }, [it.id]);
  const loaded = () => setTimeout(() => setReady(true), 2500);
  return (
    <div className="ov" role="dialog" aria-label="视频">
      <button type="button" className="ov-x" aria-label="关闭视频" onClick={onClose}>×</button>
      <div className="player">
        <iframe key={it.id} src={embedSrc(it)} onLoad={loaded} allowFullScreen allow="fullscreen; picture-in-picture; encrypted-media; autoplay" referrerPolicy="strict-origin-when-cross-origin" title={it.title} />
        {!ready && <div className="ov-ld">{slow ? '视频加载有点慢，可以点下面去哔哩哔哩看' : '视频加载中…'}</div>}
      </div>
      <div className="ov-t">{it.title}</div>
      <a className="ov-go" href={appUrl(it)} target="_blank" rel="noopener noreferrer">放不出来？去哔哩哔哩看</a>
      <div className="ov-m">
        {canSwap && <button type="button" onClick={onSwap}>换一个</button>}
        <button type="button" onClick={onBroken}>这个放不了</button>
      </div>
    </div>
  );
}

function Lesson({ pid, p, hs, unitId, st, update, onNext, need }) {
  const [res, setRes] = useState(null);     // 已排序的资源
  const [cur, setCur] = useState(null);     // 当前推荐的资源
  const [hidden, setHidden] = useState([]);
  const [playing, setPlaying] = useState(false);
  const [key, setKey] = useState(null);     // 当前这一屏
  const dec = useRef(null);                 // 推荐决策（用于回传奖励）
  const answers = useRef([]);
  const sent = useRef(false);

  useEffect(() => {
    let on = true;
    loadResources(unitId).then(async r => {
      const items = (r.items || [])
        .filter(it => (!it.pid || it.pid === pid) && (it.type !== 'video' || videoFits(it.title, pid)))
        .map(it => ({ ...it, raw: it.title, title: cleanVideoTitle(it.title, p.title) }));
      items.sort((a, b) => (a.pid ? 0 : 1) - (b.pid ? 0 : 1) || (a.rank ?? 99) - (b.rank ?? 99));
      let ordered = items;
      if (items.length > 1 && !isDev()) {
        try {
          const ctx = { grade: st.grade, fmt: st.prefs?.fmt || {}, hour: new Date().getHours(), mobile: typeof window !== 'undefined' && window.innerWidth < 700, pL: st.pts[pid]?.pL || 0 };
          const feats = items.map(it => ({ id: it.id, type: it.type, source: it.source, author: it.author, rank: it.rank, plays: it.signals?.plays, dur: it.signals?.duration }));
          const j = await fetch(asset('/api/rank'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ctx, items: feats }) }).then(x => x.json());
          if (j.order) {
            const pos = Object.fromEntries(j.order.map((id, i) => [id, i]));
            ordered = [...items].sort((a, b) => (pos[a.id] ?? 999) - (pos[b.id] ?? 999));
            dec.current = { shared: j.shared, acts: j.acts, chosen: j.chosen, prob: j.prob, id: ordered[0].id };
          }
        } catch {}
      }
      if (!on) return;
      setRes(ordered);
      setCur(ordered.find(x => x.embed) || ordered[0] || null);
    });
    return () => { on = false; sendReward(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pid, unitId]);

  // 奖励：推荐的资源看完后，接下来几道题的正确率（越高越好）
  function sendReward() {
    if (sent.current || !dec.current || answers.current.length < 2) return;
    sent.current = true;
    const a = answers.current.slice(0, 4);
    const acc = a.filter(Boolean).length / a.length;
    logEvent({ k: 'cb', pid, ...dec.current, cost: -acc });
  }
  const pick = it => {
    setCur(it);
    update(s => { s.prefs = s.prefs || {}; const f = (s.prefs.fmt = s.prefs.fmt || {}); f[it.type] = (f[it.type] || 0) + 1; });
    logEvent({ k: 'open', pid, r: it.id, type: it.type });
  };
  const shown = (res || []).filter(x => !hidden.includes(x.id));
  // 放不出来：记一笔（很多人都这么说的视频会被整体拿掉），马上换下一个接着放
  const broken = (it, keepPlaying) => {
    setHidden(h => [...h, it.id]); logEvent({ k: 'dead', pid, r: it.id });
    const rest = shown.filter(x => x.id !== it.id);
    const nx = rest.find(x => x.embed) || rest[0] || null;
    setCur(nx);
    setPlaying(!!(keepPlaying && nx?.embed));
  };
  const swap = () => {
    if (shown.length < 2) return;
    const i = shown.findIndex(x => x.id === cur?.id);
    setCur(shown[(i + 1) % shown.length]);
  };
  const swapPlay = () => {
    const i = shown.findIndex(x => x.id === cur?.id);
    const nx = shown[(i + 1) % shown.length];
    if (!nx || nx.id === cur?.id) return;
    pick(nx);
    if (!nx.embed) { setPlaying(false); window.open(nx.url, '_blank', 'noopener'); }
  };
  const inline = useMemo(() => embedOk(), []);
  const play = () => {
    if (!cur) return;
    pick(cur);
    if (cur.embed && inline) setPlaying(true); else window.open(cur.embed ? appUrl(cur) : cur.url, '_blank', 'noopener');
  };

  // 告诉“问老师”现在在上哪一课
  useEffect(() => {
    setChatCtx('lesson', { pid, title: p.title, hs, lesson: p.lesson });
    return () => setChatCtx('lesson', null);
  }, [pid]); // eslint-disable-line
  const chunks = useMemo(() => splitLesson(p.lesson), [p.lesson]);
  const steps = useMemo(() => {
    const s = chunks.map((_, i) => `c${i}`);
    if (p.diagram) s.push('dg');
    if (res === null || shown.length) s.push('vid');
    s.push('prac');
    return s;
  }, [chunks, p.diagram, res, shown.length]);
  let idx = key ? steps.indexOf(key) : 0;
  if (idx < 0) idx = steps.length - 1;
  const step = steps[idx];
  const go = d => { const n = Math.max(0, Math.min(steps.length - 1, idx + d)); setKey(steps[n]); window.scrollTo(0, 0); };

  // 电脑上：回车 / → 下一屏，← 上一屏（练习时由题目自己处理键盘）
  useEffect(() => {
    if (step === 'prac' || playing) return;
    const h = e => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Enter' || e.key === 'ArrowRight') { e.preventDefault(); go(1); }
      else if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });
  useEffect(() => {
    if (!playing) return;
    const h = e => { if (e.key === 'Escape') setPlaying(false); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [playing]);

  const r = st.pts[pid];
  const mastery = r?.s === 'mastered' ? 1 : Math.min(1, (r?.pL ?? 0) / MASTERED_AT);
  const prog = step === 'prac' ? (steps.length - 1 + mastery) / steps.length : idx / steps.length;

  return (
    <>
      <Progress value={prog} />
      {step.startsWith('c') && (
        <div className="read">
          {idx === 0 && p.kind === 'type' && <div className="kicker">题型</div>}
          {idx === 0 && <h1 className="pt">{p.title}</h1>}
          {idx === 0 && need && <div className="need">先学 <Link href={`/learn/${need.id}`}>{need.title}</Link></div>}
          <Rich className="lesson-text" text={chunks[+step.slice(1)]} />
        </div>
      )}
      {step === 'dg' && (
        <div className="read">
          {idx === 0 && <h1 className="pt">{p.title}</h1>}
          <div className="diagram big" dangerouslySetInnerHTML={{ __html: p.diagram }} />
        </div>
      )}
      {step === 'vid' && (
        <div className="read">
          {res === null ? <Loading /> : cur && (
            <>
              <button type="button" className="vid" onClick={play} aria-label="看视频讲解">
                <span className="play" />
                <span className="vid-l">看视频讲解</span>
              </button>
              {!inline && cur.embed && <div className="vid-n">在哔哩哔哩打开，看完回来接着学</div>}
              <div className="vid-t">{cur.title}</div>
              <div className="vid-m">{cur.source}{cur.author ? ` · ${cur.author}` : ''}{shown.length > 1 && <> · <button type="button" className="link inline" onClick={swap}>换一个</button></>}</div>
            </>
          )}
        </div>
      )}
      {step === 'prac' && (
        <Practice pid={pid} mode="learn" resourceShown={cur?.id}
          onStruggle={() => { setKey(steps[0]); window.scrollTo(0, 0); }}
          onResult={ok => { answers.current.push(ok); if (answers.current.length === 4) sendReward(); }}
          onDone={() => { sendReward(); onNext(); }} />
      )}
      {step !== 'prac' && (
        <BottomBar>
          <button type="button" className="btn" onClick={() => go(1)}>{steps[idx + 1] === 'prac' ? '做题' : '继续'}</button>
          {idx > 0 && <div className="links"><button type="button" className="link" onClick={() => go(-1)}>上一页</button></div>}
        </BottomBar>
      )}
      {playing && cur?.embed && (
        <VideoOverlay it={cur} canSwap={shown.length > 1} onClose={() => setPlaying(false)} onSwap={swapPlay} onBroken={() => broken(cur, true)} />
      )}
    </>
  );
}
