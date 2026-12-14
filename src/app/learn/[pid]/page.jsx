'use client';
import { use, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useApp, loadUnit, loadResources, logEvent } from '@/lib/store';
import { indexGraph, nextLesson, prereqsOf, known, MASTERED_AT } from '@/lib/engine.mjs';
import { asset } from '@/lib/base';
import Rich from '@/components/Rich';
import Practice from '@/components/Practice';
import { Progress, BottomBar, Loading } from '@/components/ui';

export default function LearnPage({ params }) {
  const { pid } = use(params);
  const { graph, st, update } = useApp() || {};
  const router = useRouter();
  const [ud, setUd] = useState(null);
  useEffect(() => { const u = pid.replace(/p\d+$/, ''); loadUnit(u).then(setUd).catch(() => setUd({ points: [] })); }, [pid]);
  if (!graph || !st || !ud) return <Loading />;
  const { byPoint } = indexGraph(graph);
  const meta = byPoint[pid];
  const p = ud.points.find(x => x.id === pid);
  if (!meta || !p) return <div className="center"><div className="ask">没有这一课</div><Link className="btn quiet" href="/">回到今天</Link></div>;
  const missing = prereqsOf(graph, pid).filter(q => !known(st, q));
  const goNext = () => {
    const n = nextLesson(st, graph);
    router.push(n ? `/learn/${n.id}` : '/');
  };
  return <Lesson key={pid} pid={pid} p={p} unitId={meta.unit.id} st={st} update={update} onNext={goNext}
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

function Lesson({ pid, p, unitId, st, update, onNext, need }) {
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
      const items = (r.items || []).filter(it => !it.pid || it.pid === pid);
      items.sort((a, b) => (a.pid ? 0 : 1) - (b.pid ? 0 : 1) || (a.rank ?? 99) - (b.rank ?? 99));
      let ordered = items;
      if (items.length > 1) {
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
  const broken = it => {
    setHidden(h => [...h, it.id]); logEvent({ k: 'dead', pid, r: it.id });
    const rest = shown.filter(x => x.id !== it.id);
    setCur(rest.find(x => x.embed) || rest[0] || null);
    setPlaying(false);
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
  const play = () => {
    if (!cur) return;
    pick(cur);
    if (cur.embed) setPlaying(true); else window.open(cur.url, '_blank', 'noopener');
  };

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
        <div className="ov" role="dialog" aria-label="视频">
          <button type="button" className="ov-x" aria-label="关闭视频" onClick={() => setPlaying(false)}>×</button>
          <div className="player"><iframe src={cur.embed} allowFullScreen referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-popups allow-presentation" title={cur.title} /></div>
          <div className="ov-m">
            {shown.length > 1 && <button type="button" onClick={swapPlay}>换一个</button>}
            <a href={cur.url} target="_blank" rel="noopener noreferrer">原网页</a>
            <button type="button" onClick={() => broken(cur)}>打不开</button>
          </div>
        </div>
      )}
    </>
  );
}
