'use client';
// 语文地图：会背的篇目、文言字词、真题题型（都只看这个学生自己的记录）
import { useEffect, useState } from 'react';
import { loadZh } from '@/lib/zhload';
import { poemProgress, stageOf, KIND_NAMES, REAL_KINDS } from '@/lib/zh.mjs';

export default function ZhMap({ st }) {
  const [d, setD] = useState(null);
  useEffect(() => { loadZh().then(setD); }, []);
  const zh = st.zh;
  if (!zh || !d) return <div className="enmap"><div className="line" style={{ textAlign: 'center', marginTop: '30vh' }}>开始背古诗文后，这里显示你的语文进度</div></div>;
  const s = stageOf(st.grade);
  const mine = d.P.filter(p => zh.pz[p.id] || p.st === s);
  const knownN = d.P.filter(p => zh.pz[p.id]?.s === 'known').length;
  const sense = Object.values(zh.w || {}).filter(r => r.k >= 2).length;
  const senseAll = d.W.reduce((a, w) => a + w.s.length, 0);
  return (
    <div className="enmap">
      <div className="enmap-sec">
        <div className="enmap-h">会背的古诗文</div>
        <div className="big-n">{knownN}<span className="mute"> 篇</span></div>
        <div className="zhmap-list">
          {mine.map(p => {
            const { known, n } = poemProgress(zh, p);
            return <div key={p.id} className="enmap-row"><span>{p.t}</span><span className="zhmap-bar"><i style={{ width: `${(known / n) * 100}%` }} /></span></div>;
          })}
        </div>
      </div>
      {sense > 0 && (
        <div className="enmap-sec">
          <div className="enmap-h">文言字词</div>
          <div className="enmap-row"><span>记牢的义项</span><span className="mute">{sense} / {senseAll}</span></div>
        </div>
      )}
      {Object.keys(zh.kd || {}).length > 0 && (
        <div className="enmap-sec">
          <div className="enmap-h">高考题型</div>
          {[...new Set(REAL_KINDS.map(k => KIND_NAMES[k]))].map(name => {
            const ks = REAL_KINDS.filter(k => KIND_NAMES[k] === name);
            const r = ks.reduce((a, k) => ({ n: a.n + (zh.kd[k]?.n || 0), ok: a.ok + (zh.kd[k]?.ok || 0) }), { n: 0, ok: 0 });
            return <div key={name} className="enmap-row"><span>{name}</span><span className="mute">{r.n ? `得分率 ${Math.round((r.ok / r.n) * 100)}%` : '还没练'}</span></div>;
          })}
        </div>
      )}
    </div>
  );
}
