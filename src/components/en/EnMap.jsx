'use client';
// 英语地图：词汇量走到哪了、语法点和题型各练得怎样（都只看这个学生自己的记录）
import { useEffect, useState } from 'react';
import { loadEnIdx } from '@/lib/enload';
import { vocabSize, KIND_NAMES } from '@/lib/en.mjs';

const MARKS = [[3200, '高考词汇'], [5000, '阅读少卡词'], [8000, '阅读很轻松']];
export default function EnMap({ st }) {
  const [idx, setIdx] = useState(null);
  useEffect(() => { loadEnIdx().then(setIdx).catch(() => {}); }, []);
  const en = st.en;
  if (!en?.p) return <div className="enmap"><div className="line" style={{ textAlign: 'center', marginTop: '30vh' }}>做完英语词汇量测试后，这里显示你的英语进度</div></div>;
  const n = vocabSize(st);
  const pct = x => `${Math.min(100, (x / 8000) * 100)}%`;
  const gstate = g => { const r = en.gp[g]; if (!r?.n) return ''; return r.n >= 3 && r.ok / r.n >= 0.8 ? 'mastered' : 'learning'; };
  return (
    <div className="enmap">
      <div className="enmap-sec">
        <div className="enmap-h">词汇量</div>
        <div className="big-n">{n.toLocaleString()}</div>
        <div className="enmap-bar"><i style={{ width: pct(n) }} />{MARKS.map(([x]) => <b key={x} style={{ left: pct(x) }} />)}</div>
        <div className="enmap-marks">{MARKS.map(([x, t]) => <span key={x} style={{ left: pct(x) }}>{t}<br />{x}</span>)}</div>
      </div>
      {idx && (
        <div className="enmap-sec">
          <div className="enmap-h">语法</div>
          <div className="enmap-gp">
            {idx.grammar.map(g => <span key={g.id} className={gstate(g.id)}><i className="d" />{g.zh}</span>)}
          </div>
        </div>
      )}
      <div className="enmap-sec">
        <div className="enmap-h">题型</div>
        {['lis', 'ext', 'read', 'cloze', 'seven', 'gfill', 'mcq'].map(k => {
          const r = en.kd[k];
          return <div key={k} className="enmap-row"><span>{KIND_NAMES[k]}</span><span className="mute">{r?.n ? `做过 ${r.n} 题，对 ${Math.round((r.ok / r.n) * 100)}%` : '还没练'}</span></div>;
        })}
      </div>
      {en.lt && Object.keys(en.lt).length > 0 && (
        <div className="enmap-sec">
          <div className="enmap-h">听力题型</div>
          {Object.entries(en.lt).filter(([t]) => LT[t]).sort((a, b) => a[1].ok / a[1].n - b[1].ok / b[1].n).map(([t, r]) => (
            <div key={t} className="enmap-row"><span>{LT[t]}</span><span className="mute">做过 {r.n} 题，对 {Math.round((r.ok / r.n) * 100)}%</span></div>
          ))}
        </div>
      )}
    </div>
  );
}
const LT = { gist: '主旨', topic: '话题', detail: '细节', number: '数字', reason: '原因', next: '下一步做什么', inference: '推断', attitude: '态度', feeling: '感受', place: '地点', relation: '关系', activity: '在做什么', meaning: '词义' };
