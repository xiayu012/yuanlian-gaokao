'use client';
// 一句默写：挖掉半句，学生写出来。逐字判，错一个字算错（和高考一样）。
// tap：点字块拼出来（刚背、低年级）；type：用手机输入法写（复习、抽查）
import { useEffect, useMemo, useRef, useState } from 'react';
import { cloze, units, checkRecite, diffChars, zhChars } from '@/lib/zh.mjs';
import { BottomBar } from '../ui';

const POOL = '之乎者也而其以于为所则与焉兮矣哉天地山水风月云花春秋日夜人心不无有来去长东西南北千万一三白青红江河';
function tiles(ans, p, i, rnd = Math.random) {
  const a = [...zhChars(ans)];
  const own = new Set(a);
  const others = [...new Set([...zhChars(units(p).filter((_, j) => j !== i).join('')), ...POOL])].filter(c => !own.has(c));
  const extra = [];
  const k = a.length <= 7 ? 3 : 4;
  while (extra.length < k && others.length) extra.push(others.splice(Math.floor(rnd() * others.length), 1)[0]);
  const t = [...a, ...extra].map((c, j) => ({ c, j }));
  for (let x = t.length - 1; x > 0; x--) { const y = Math.floor(rnd() * (x + 1)); [t[x], t[y]] = [t[y], t[x]]; }
  return t;
}

export default function Cloze({ p, i, n = 0, tap = false, tag, onAnswer, onNext }) {
  const us = units(p);
  const c = useMemo(() => cloze(us[i], n), [p.id, i, n]); // eslint-disable-line
  const ts = useMemo(() => (tap ? tiles(c.ans, p, i) : []), [p.id, i, n, tap]); // eslint-disable-line
  const [v, setV] = useState('');
  const [used, setUsed] = useState([]); // tap：点过的字块
  const [res, setRes] = useState(null); // ok | no
  const inp = useRef(null);
  const need = zhChars(c.ans).length;
  useEffect(() => { if (!tap) setTimeout(() => inp.current?.focus(), 50); }, []); // eslint-disable-line
  const judge = (val, giveUp = false) => {
    if (res) return;
    const ok = !giveUp && checkRecite(val, c.ans);
    setRes(ok ? 'ok' : 'no'); onAnswer?.(ok);
    if (ok) setTimeout(() => onNext(true), 750);
  };
  const tapT = t => {
    if (res || used.includes(t.j)) return;
    const u = [...used, t.j]; setUsed(u);
    const val = u.map(j => ts.find(x => x.j === j).c).join('');
    setV(val);
    if (u.length === need) judge(val);
  };
  const back = () => { if (res) return; const u = used.slice(0, -1); setUsed(u); setV(u.map(j => ts.find(x => x.j === j).c).join('')); };
  const shown = tap ? v : v;
  return (
    <div className="q zh-q">
      <div className="tag">{tag || `《${p.t}》${p.a ? ' ' + p.a : ''}`}</div>
      {i > 0 && <div className="zh-ctx">{us[i - 1]}</div>}
      <div className="zh-line">
        {c.pre}
        <span className={`zh-blank ${res || ''}`}>{res === 'no' ? c.ans.replace(/[，。？！；：、]$/, '') : (shown || '\u3000'.repeat(Math.min(need, 8)))}</span>
        {c.ans.match(/[，。？！；：、]$/)?.[0] || ''}{c.post}
      </div>
      {res === 'no' && (
        <div className="zh-diff">
          {v ? <>你写的：<span className="zh-you">{v}</span><br /></> : null}
          {diffChars(v, c.ans).map(([ch, ok], j) => <span key={j} className={ok ? '' : 'bad'}>{ch}</span>)}
          {v ? <span className="zh-diff-n">（红字是写错或漏掉的）</span> : null}
        </div>
      )}
      {!res && tap && (
        <div className="zh-tiles">
          {ts.map(t => <button key={t.j} type="button" className={`zh-tile ${used.includes(t.j) ? 'used' : ''}`} onClick={() => tapT(t)}>{t.c}</button>)}
          <button type="button" className="zh-tile back" onClick={back} aria-label="退一个字">⌫</button>
        </div>
      )}
      {!res && !tap && (
        <form className="zh-type" onSubmit={e => { e.preventDefault(); if (v.trim()) judge(v); }}>
          <input ref={inp} value={v} onChange={e => setV(e.target.value)} lang="zh-CN" inputMode="text" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} placeholder="写出空着的部分" />
          <button type="submit" className="btn" disabled={!v.trim()}>确定</button>
        </form>
      )}
      {!res && <div className="links"><button type="button" className="link" onClick={() => judge(v, true)}>想不起来</button></div>}
      {res === 'ok' && <div className="fb ok"><div className="fb-mark">✓</div></div>}
      {res === 'no' && <BottomBar><button type="button" className="btn" onClick={() => onNext(false)}>继续</button></BottomBar>}
    </div>
  );
}
