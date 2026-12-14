'use client';
import { use, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useApp, loadUnit, loadResources, logEvent } from '@/lib/store';
import { indexGraph, nextLesson, prereqsOf, known } from '@/lib/engine.mjs';
import { gradeTerm } from '@/lib/labels';
import { asset } from '@/lib/base';
import Rich from '@/components/Rich';
import Practice from '@/components/Practice';

const TYPE_NAME = { video: '视频', text: '图文', pdf: '课件', image: '图片', page: '网页', exercise: '习题' };

export default function LearnPage({ params }) {
  const { pid } = use(params);
  const { graph, st, update } = useApp() || {};
  const router = useRouter();
  const [ud, setUd] = useState(null);
  useEffect(() => { const u = pid.replace(/p\d+$/, ''); loadUnit(u).then(setUd); }, [pid]);
  if (!graph || !st || !ud) return <div className="mute">加载中…</div>;
  const { byPoint } = indexGraph(graph);
  const meta = byPoint[pid];
  const p = ud.points.find(x => x.id === pid);
  if (!meta || !p) return <div className="card">没有这个知识点。<Link href="/">回到今天</Link></div>;
  const missing = prereqsOf(graph, pid).filter(q => !known(st, q));
  const goNext = () => {
    const n = nextLesson(st, graph);
    router.push(n ? `/learn/${n.id}` : '/');
  };
  return (
    <div>
      <div className="mute small">{gradeTerm(meta.unit)} ·《{meta.unit.title}》· 第 {meta.i + 1}/{meta.unit.points.length} 课</div>
      <h1>{p.title}</h1>
      {missing.length > 0 && (
        <div className="card small" style={{ background: '#fff8e6' }}>
          这一课要用到的前面内容还没学：{missing.slice(0, 3).map(q => <Link key={q} href={`/learn/${q}`} style={{ marginRight: 8 }}>{byPoint[q]?.title}</Link>)}
          {missing.length > 3 && `等 ${missing.length} 个`}。也可以直接往下学。
        </div>
      )}
      <Lesson key={pid} pid={pid} p={p} unitId={meta.unit.id} st={st} update={update} graph={graph} onNext={goNext} />
    </div>
  );
}

function Lesson({ pid, p, unitId, st, update, onNext }) {
  const [res, setRes] = useState(null);     // 已排序的资源
  const [cur, setCur] = useState(null);     // 正在看的资源
  const [hidden, setHidden] = useState([]);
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
  const broken = it => {
    setHidden(h => [...h, it.id]); logEvent({ k: 'dead', pid, r: it.id });
    if (cur?.id === it.id) setCur(null);
  };
  const shown = (res || []).filter(x => !hidden.includes(x.id));

  return (
    <>
      <div className="lesson">
        <div className="card">
          <span className="tag">讲解</span>
          <Rich text={p.lesson} />
          {p.diagram && <div className="diagram" dangerouslySetInnerHTML={{ __html: p.diagram }} />}
        </div>
        <div className="card">
          <span className="tag">名师资源</span>
          {cur?.embed && <div className="player" style={{ marginTop: 8 }}><iframe src={cur.embed} allowFullScreen loading="lazy" referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-popups allow-presentation" title={cur.title} /></div>}
          {cur && !cur.embed && <div className="small" style={{ marginTop: 8 }}>在新窗口打开：<a href={cur.url} target="_blank" rel="noopener noreferrer">{cur.title}</a></div>}
          {res === null ? <p className="mute small">找资源中…</p> : shown.length === 0 ? <p className="mute small">这一课暂时还没有收录到口碑好的外部资源，先看左边的讲解。</p> : (
            <ul className="res-list">
              {shown.slice(0, 12).map(it => (
                <li key={it.id}>
                  <button onClick={() => (it.embed ? pick(it) : (pick(it), window.open(it.url, '_blank', 'noopener')))}>{cur?.id === it.id ? '▶ ' : ''}{it.title}</button>
                  <div className="meta">{TYPE_NAME[it.type] || it.type} · {it.source}{it.author ? ` · ${it.author}` : ''}{it.signals?.plays ? ` · ${fmtNum(it.signals.plays)} 次播放` : ''}
                    {' · '}<a href={it.url} target="_blank" rel="noopener noreferrer">原网页</a>
                    {' · '}<button className="small" onClick={() => broken(it)} style={{ color: '#999' }}>打不开</button></div>
                </li>
              ))}
            </ul>
          )}
          <p className="mute small" style={{ marginTop: 8 }}>资源来自公开网站，只放链接，版权归原作者。排序会根据大家看完之后的做题效果自动调整。</p>
        </div>
      </div>
      <div className="card">
        <span className="tag">练习（就是作业）</span>
        <p className="mute small">做对到系统确认你学会了为止。学会以后不再反复考，只在之后按间隔抽查。</p>
        <Practice pid={pid} mode="learn" resourceShown={cur?.id} onResult={ok => { answers.current.push(ok); if (answers.current.length === 4) sendReward(); }} onDone={() => { sendReward(); onNext(); }} />
      </div>
    </>
  );
}
const fmtNum = n => (n >= 1e4 ? `${(n / 1e4).toFixed(n >= 1e5 ? 0 : 1)}万` : String(n));
