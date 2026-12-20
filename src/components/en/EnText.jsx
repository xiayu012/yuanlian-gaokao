'use client';
// 英语文章：每个词都能点，点了在底部显示意思（并记进生词）；[[n]] 的地方交给调用方画空格
import { Fragment, useState } from 'react';
import { Say } from './Say';

const SPLIT = /(\[\[\d+\]\]|[A-Za-z]+(?:['’][A-Za-z]+)?)/;
export function lookupId(lx, t) {
  const s = t.replace(/’/g, "'");
  const base = s.toLowerCase().replace(/n't$/, '').replace(/'(s|re|ll|ve|d|m)$/, '');
  return lx?.[s.toLowerCase()] ?? lx?.[base] ?? lx?.[t.toLowerCase()] ?? -1;
}

export default function EnText({ text, lx, W, blank, onLookup, small = false }) {
  const [pop, setPop] = useState(null);
  const tap = t => {
    const id = lookupId(lx, t);
    setPop({ t, id });
    if (id >= 0) onLookup?.(id);
  };
  const paras = String(text || '').split(/\n{2,}|\n/);
  return (
    <div className={`en-text ${small ? 'small' : ''}`}>
      {paras.map((p, pi) => (
        <p key={pi}>
          {p.split(SPLIT).map((seg, i) => {
            if (!seg) return null;
            const b = seg.match(/^\[\[(\d+)\]\]$/);
            if (b) return <Fragment key={i}>{blank ? blank(+b[1]) : '____'}</Fragment>;
            if (i % 2 === 1) return <span key={i} className={`tw ${pop?.t === seg ? 'on' : ''}`} onClick={() => tap(seg)}>{seg}</span>;
            return <Fragment key={i}>{seg}</Fragment>;
          })}
        </p>
      ))}
      {pop && (
        <>
          <div className="pop-bg" onClick={() => setPop(null)} />
          <div className="en-pop" role="dialog">
            <div className="en-pop-w">{pop.id >= 0 ? W[pop.id][0] : pop.t} <Say text={pop.id >= 0 ? W[pop.id][0] : pop.t} auto /></div>
            {pop.id >= 0 ? <>
              {W[pop.id][1] && <div className="en-ph">/{W[pop.id][1]}/</div>}
              <div className="en-pop-zh">{W[pop.id][2]}</div>
              <div className="en-pop-n">已加入生词</div>
            </> : <div className="en-pop-zh mute">词表里没有这个词（多半是人名地名）</div>}
          </div>
        </>
      )}
    </div>
  );
}
