'use client';
// 古诗文：新背一块（先读熟，再逐句点字默写）、抽查更早学过的篇目、到期默写复习
import { useEffect, useMemo, useState } from 'react';
import { useApp, logEvent } from '@/lib/store';
import { zhState, chunks, units, recordUnit, dueUnits, checkUnits, markKnown, RECITE_PER_SET, TIPS } from '@/lib/zh.mjs';
import { speakZh, stopZh, canSpeakZh } from '@/lib/zhload';
import { nowMs } from '@/lib/clock.mjs';
import { setChatCtx } from '@/lib/chatctx';
import { BottomBar, Progress } from '../ui';
import Cloze from './Cloze';

const tapFor = (st, learning) => learning || (st.grade != null && st.grade <= 3);

// 读：整篇（已背的部分淡一点，这次要背的深一点）
function Read({ p, c, onNext }) {
  const ch = chunks(p), us = units(p), cur = new Set(ch[c]);
  const [playing, setPlaying] = useState(false);
  useEffect(() => () => stopZh(), []);
  let k = 0;
  return (
    <div className="zh-read">
      <div className="tag">{ch.length > 1 ? `新背 · 第 ${c + 1} 部分，共 ${ch.length} 部分` : '新背'}</div>
      <div className="zh-title">{p.t}</div>
      <div className="zh-au">{[p.d, p.a].filter(Boolean).join(' · ')}</div>
      <div className={`zh-text ${p.k === 'wen' ? 'wen' : 'shi'}`}>
        {p.paras.map((para, pi) => (
          <p key={pi} className={p.pre && pi === 0 ? 'pre' : ''}>{para.map(s => { const j = k++; return <span key={j} className={cur.has(j) ? 'cur' : j < ch[c][0] ? 'done' : 'later'}>{s}</span>; })}</p>
        ))}
      </div>
      <div className="line zh-tip">把深色的部分出声读两三遍，读熟了再往下，马上会考你。</div>
      <BottomBar>
        <button type="button" className="btn" onClick={() => { stopZh(); onNext(); }}>读熟了</button>
        {canSpeakZh() && <div className="links"><button type="button" className="link" onClick={() => { if (playing) { stopZh(); setPlaying(false); } else { speakZh(ch[c].map(j => us[j]).join('')); setPlaying(true); } }}>{playing ? '停' : '听一遍'}</button></div>}
      </BottomBar>
    </div>
  );
}

export default function ZhPoem({ P, mode, pid, c = 0, onDone }) {
  const { st, update } = useApp();
  const byId = useMemo(() => Object.fromEntries(P.map(p => [p.id, p])), [P]);
  const [steps, setSteps] = useState(() => {
    if (mode === 'learn') { const p = byId[pid]; return [{ t: 'read' }, ...chunks(p)[c].map(i => ({ t: 'q', pid, i, n: 0, first: true }))]; }
    if (mode === 'check') return checkUnits(byId[pid]).map(i => ({ t: 'q', pid, i, n: 1, chk: true }));
    const zh = st.zh || {};
    return dueUnits(zh, nowMs(), RECITE_PER_SET).filter(x => byId[x.pid]).sort((a, b) => a.pid.localeCompare(b.pid) || a.i - b.i).map(x => ({ t: 'q', ...x, n: zh.u[x.pid + ':' + x.i]?.n || 0 }));
  });
  const [i, setI] = useState(0);
  const [wrong, setWrong] = useState(0);
  const [end, setEnd] = useState(false);
  useEffect(() => { if (!steps.length) onDone(); }, []); // eslint-disable-line
  const cur = steps[i];
  useEffect(() => {
    if (!cur || cur.t !== 'q') return;
    const p = byId[cur.pid];
    setChatCtx('q', { item: { id: `zh-${cur.pid}-${cur.i}`, stem: `古诗文默写：《${p.t}》${p.a}。这一句是“${units(p)[cur.i]}”。学生要默写其中半句，错一个字算错。不要直接把答案告诉学生，可以提示意思或前后文。` }, title: '古诗文默写' });
    return () => setChatCtx('q', null);
  }, [cur?.pid, cur?.i]); // eslint-disable-line
  const finish = () => {
    if (mode === 'learn') {
      const p = byId[pid];
      update(s => { const zh = zhState(s); const z = zh.pz[pid] || (zh.pz[pid] = { s: 'learn', c: 0, at: nowMs() }); z.c = Math.max(z.c, c + 1); if (z.c >= chunks(p).length) z.s = 'known'; });
      onDone();
    } else if (mode === 'check') setEnd(true);
    else onDone();
  };
  const next = (more = null) => {
    let s = steps;
    if (more) { s = [...steps, more]; setSteps(s); }
    if (i + 1 >= s.length) finish(); else setI(i + 1);
  };
  if (end) {
    const p = byId[pid], ok = wrong === 0;
    return (
      <div className="center">
        <div className={`mark ${ok ? 'ok' : ''}`}>{ok ? '✓' : '·'}</div>
        <div className="ask">{ok ? `《${p.t}》会背` : `《${p.t}》有几句没记牢`}</div>
        <div className="line">{ok ? '以后隔一段时间抽几句复习' : '接下来会带你重新背一遍'}</div>
        <BottomBar><button type="button" className="btn" onClick={() => {
          update(s => { const zh = zhState(s); if (ok) markKnown(zh, p, nowMs()); else zh.pz[p.id] = { s: 'learn', c: 0, at: nowMs() }; });
          onDone();
        }}>继续</button></BottomBar>
      </div>
    );
  }
  if (!cur) return null;
  const k = `${i}-${cur.t}-${cur.pid}-${cur.i}`;
  const prog = <Progress value={i / steps.length} />;
  if (cur.t === 'read') return <>{prog}<Read key={k} p={byId[pid]} c={c} onNext={() => next()} /></>;
  const p = byId[cur.pid];
  const record = ok => {
    if (!ok) setWrong(w => w + 1);
    if (cur.retry || cur.chk) return;
    update(s => { recordUnit(zhState(s), cur.pid, cur.i, ok, { now: nowMs(), first: !!cur.first }); });
    logEvent({ zh: 1, u: cur.pid + ':' + cur.i, ok: ok ? 1 : 0, m: mode });
  };
  const tag = mode === 'check' ? `抽查 · 《${p.t}》${p.a ? ' ' + p.a : ''}` : undefined;
  return (
    <>
      {prog}
      {i === 0 && mode !== 'learn' && <div className="line zh-rule">{TIPS.moxie}</div>}
      <Cloze key={k} p={p} i={cur.i} n={cur.n} tap={tapFor(st, mode === 'learn')} tag={tag} onAnswer={record}
        onNext={ok => next(ok || mode === 'check' ? null : { ...cur, retry: 1, first: false })} />
    </>
  );
}
