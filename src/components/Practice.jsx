'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Rich, { renderRich } from './Rich';
import { countBlanks, buildStem } from './blanks';
import { longStem, physKey } from '@/lib/phys.mjs';
import Keypad, { revealAboveKeypad } from './Keypad';
import { BottomBar, Loading } from './ui';
import { WIDGETS, checkWidget } from '@/components/widgets';
import { useApp, loadUnit, logEvent } from '@/lib/store';
import { pickItem, markSeen, recordAnswer, unitOf, indexGraph, bandOf, known } from '@/lib/engine.mjs';
import { pointsOf, multiScore, stepsScore, targetSec, fmtTime } from '@/lib/scoring.mjs';
import { genFromTemplate } from '@/lib/templates.mjs';
import { checkAnswer, displayAnswer } from '@/lib/check.mjs';
import { keysFor, slotCount, itemHtml, answerTex, itemBack } from '@/lib/mathinput';
import { nowMs, isDev } from '@/lib/clock.mjs';
import { setChatCtx } from '@/lib/chatctx';
import { scripts } from '@/lib/plainmath.mjs';

// 出一道题（题库题或模板现生成的新题）
export async function makeItem(st, pid, mode, opts = {}) {
  const unitId = unitOf(pid);
  const ud = await loadUnit(unitId);
  const it = pickItem(st, ud, pid, { mode, ...opts });
  const p = ud.points.find(x => x.id === pid);
  if (it.kind === 't') {
    const t = p.templates.find(x => x.id === it.id);
    const g = genFromTemplate(t);
    const o = { ...g, type: g.type || 'fill', id: it.id, pid, gen: true };
    if (t.ph) { o.ph = 1; if (t.sig) o.sig = t.sig; if (t.tol != null) o.tol = t.tol; } // 物理题：带容差判分
    return { ...o, keys: keysFor(p, o) };
  }
  const q = p.questions.find(x => x.id === it.id);
  return { ...q, pid, keys: keysFor(p, q) };
}
const guessOf = item => {
  if (item.type === 'choice') return 1 / item.choices.length;
  if (item.type === 'multi') return Math.max(0.02, 1 / (2 ** (item.choices?.length || 4) - 1));
  return 0.05; // 填空、互动题
};

const L = i => String.fromCharCode(65 + i);
const plain = s => String(s || '').replace(/\$[^$]*\$/g, 'xx').replace(/[*#>\s]/g, '');
// 每道新题重新挂载，状态不会串到下一题
const ids = new WeakMap(); let nid = 0;
export function Question(props) {
  let k = ids.get(props.item);
  if (!k) { k = ++nid; ids.set(props.item, k); }
  return <QuestionInner key={k} {...props} />;
}

// 计时：高中题显示已用时间；超过 3 分钟提醒可以先跳过
function Timer({ t0, stop, onLong }) {
  const [now, setNow] = useState(() => Date.now());
  const fired = useRef(false);
  useEffect(() => {
    if (stop) return;
    const h = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(h);
  }, [stop]);
  const sec = Math.floor(((stop || now) - t0) / 1000);
  useEffect(() => { if (!stop && sec >= 180 && !fired.current) { fired.current = true; onLong?.(); } }, [sec, stop, onLong]);
  return <span className="tm">{fmtTime(Math.max(0, sec))}</span>;
}

function QuestionInner({ item, onAnswer, onContinue, continueLabel = '继续', extra, disabled, meta, exam = false }) {
  const hs = !!meta?.hs;
  const [t0] = useState(() => Date.now());
  const [tEnd, setTEnd] = useState(null);
  const [long, setLong] = useState(false);
  const [info, setInfo] = useState(null);
  const W = WIDGETS?.[item.type];
  const isChoice = item.type === 'choice', isMulti = item.type === 'multi';
  const isFill = !W && !isChoice && !isMulti;
  const n = isFill ? slotCount(item, countBlanks(item.stem)) : 0;
  const [slots, setSlots] = useState(() => Array(n).fill(''));
  // 解集类题目只给一个空（不提前告诉有几个解），键盘上要有逗号
  const oneSet = isFill && item.answerKind === 'set' && n === 1;
  const kpKeys = useMemo(() => { const k = item.keys || []; return oneSet && !k.includes(',') ? [...k, ','] : k; }, [item, oneSet]);
  const [active, setActive] = useState(0);
  // 填空题直接弹出键盘，省一次点击；题目带图时先不弹，免得键盘盖住图（点空格再弹）
  const [kp, setKp] = useState(() => isFill && !disabled && !item.svg && !/!\[[^\]]*\]\(|<svg/.test(item.stem || '') && !(item.ph && longStem(item.stem)));
  const [sel, setSel] = useState(null);
  const [multi, setMulti] = useState([]);
  const [res, setRes] = useState(null);
  const [showExp, setShowExp] = useState(false);
  const box = useRef(null);

  useEffect(() => { window.scrollTo(0, 0); }, []);
  // 高中题：试卷样式（更安静的反馈、出处/分值/计时一行）
  useEffect(() => {
    document.body.classList.toggle('hs', hs);
    return () => document.body.classList.remove('hs');
  }, [hs]);

  // 答完整屏淡淡变色；键盘打开时给页面底部留位置
  useEffect(() => {
    document.body.dataset.fb = res || '';
    return () => { delete document.body.dataset.fb; };
  }, [res]);
  // 题很长时，对错和解析在屏幕外：答完滑到能看见的位置
  useEffect(() => {
    if (!res || exam || !onContinue) return;
    const t = setTimeout(() => {
      const el = document.querySelector('.fb'); if (!el) return;
      const top = el.getBoundingClientRect().top;
      if (top > window.innerHeight - 260) window.scrollBy({ top: top - window.innerHeight * 0.3, behavior: 'smooth' });
    }, 80);
    return () => clearTimeout(t);
  }, [res]); // eslint-disable-line
  useEffect(() => {
    document.body.classList.toggle('kp-open', kp);
    return () => document.body.classList.remove('kp-open');
  }, [kp]);

  // 告诉“问老师”现在是哪道题、学生答了没有（只在本页内存里）
  useEffect(() => {
    const input = !res ? '' : isChoice ? (sel != null ? L(sel) : '') : isMulti ? multi.map(L).join('') : isFill ? slots.join(',') : '';
    setChatCtx('q', { item, pid: item.pid, title: meta?.title, hs, exam, answered: !!res, ok: res === 'ok', skipped: !!info?.skipped, input });
    return () => setChatCtx('q', null);
  }, [item, res, exam]); // eslint-disable-line

  const stem = useMemo(() => (isFill ? buildStem(item.stem, n) : { html: renderRich(item.stem), mode: 'none' }), [item, isFill, n]);

  const submit = useCallback((v) => {
    if (res || disabled) return;
    let input = v, ok;
    const inf = {};
    if (item.type === 'steps') { const r = stepsScore(item, v); ok = r.ok.length > 0 && r.ok.every(Boolean); Object.assign(inf, { score: r.score, max: r.max, part1: !!r.ok[0] }); }
    else if (W) ok = !!checkWidget(item, v);
    else if (isChoice) ok = checkAnswer(item, v);
    else if (isMulti) { input = [...multi].sort((a, b) => a - b); if (!input.length) return; ok = checkAnswer(item, input); Object.assign(inf, { score: multiScore(item, input), max: 6 }); }
    else {
      const empty = slots.findIndex(s => !s.trim());
      if (empty >= 0) { setActive(empty); setKp(true); return; }
      input = slots.join(',');
      ok = checkAnswer(item, input);
    }
    const end = Date.now();
    inf.ms = end - t0;
    if (hs && ok && inf.ms / 1000 > 1.5 * targetSec(item)) inf.slow = true;
    setTEnd(end); setInfo(inf);
    setRes(ok ? 'ok' : 'no'); setKp(false);
    onAnswer?.(ok, input, inf);
  }, [res, disabled, W, isChoice, isMulti, item, multi, slots, onAnswer, hs, t0]);
  // 开发者模式：不用会做，直接按“答对 / 答错”往下走（照常记录，只记在本机）
  const devAnswer = good => {
    if (res) return;
    const end = Date.now();
    const inf = { ms: Math.round(targetSec(item) * 1000 * (good ? 0.6 : 0.9)), dev: true };
    if (item.type === 'steps') { const sc = stepsScore(item, null); inf.max = sc.max; inf.score = good ? sc.max : 0; inf.part1 = good; }
    if (isMulti) { inf.max = 6; inf.score = good ? 6 : 0; setMulti(good ? [...(item.answer || [])] : []); }
    if (isChoice) setSel(good ? item.answer : (item.answer + 1) % item.choices.length);
    setTEnd(end); setInfo(inf); setRes(good ? 'ok' : 'no'); setKp(false);
    onAnswer?.(good, null, inf);
  };
  // 卡住了：先跳过（算错，给出答案，之后错题重做）
  const skip = () => {
    if (res) return;
    const end = Date.now(), inf = { ms: end - t0, skipped: true };
    setTEnd(end); setInfo(inf); setRes('no'); setKp(false);
    onAnswer?.(false, null, inf);
  };

  const nextEmpty = () => { for (let j = 1; j <= n; j++) { const i = (active + j) % n; if (!(slots[i] || '').trim() && i !== active) return i; } return -1; };
  const okLabel = n > 1 && nextEmpty() >= 0 ? '下一个' : '确定';
  const ok = () => { const e = nextEmpty(); if (n > 1 && e >= 0) setActive(e); else submit(); };
  const type = s => setSlots(a => a.map((x, i) => (i === active ? item.ph ? (x + physKey(s)).slice(0, 160) : (x + s).slice(0, 40) : x)));
  const back = () => setSlots(a => a.map((x, i) => (i === active ? itemBack(item, x) : x)));

  // 电脑上可以直接用键盘输入，回车提交；答完后回车继续
  useEffect(() => {
    const h = e => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (res) { if (e.key === 'Enter' && onContinue) { e.preventDefault(); onContinue(); } return; }
      if ((isChoice || isMulti) && !disabled) {
        const i = /^[1-9]$/.test(e.key) ? +e.key - 1 : /^[a-iA-I]$/.test(e.key) ? e.key.toUpperCase().charCodeAt(0) - 65 : -1;
        if (i >= 0 && i < item.choices.length) {
          if (isChoice) { setSel(i); submit(i); } else setMulti(m => (m.includes(i) ? m.filter(x => x !== i) : [...m, i]));
        } else if (isMulti && e.key === 'Enter') { e.preventDefault(); submit(); }
        return;
      }
      if (!isFill || disabled) return;
      if (e.key === 'Enter') { e.preventDefault(); ok(); }
      else if (e.key === 'Backspace') { e.preventDefault(); back(); }
      else if (e.key === 'Escape') setKp(false);
      else if (e.key === 'Tab' || ((e.key === ',' || e.key === '，') && n > 1)) { if (n > 1) { e.preventDefault(); setActive(a => (a + (e.shiftKey ? n - 1 : 1)) % n); } }
      else if (e.key === '，') { e.preventDefault(); type(','); }
      else if (/^[0-9a-zA-Z.\-+/^()*,\[\]√π<>=]$/.test(e.key)) { e.preventDefault(); type(e.key); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  useEffect(() => {
    if (!kp) return;
    const t = setTimeout(() => revealAboveKeypad(box.current?.querySelector(`[data-slot="${active}"]`)), 260);
    return () => clearTimeout(t);
  }, [kp, active]);

  const slotHtml = i => {
    const v = slots[i] || '';
    const cls = ['slot', v ? '' : 'empty', !res && i === active ? 'on' : '', res ? `done ${res}` : ''].filter(Boolean).join(' ');
    const ph = !v && oneSet ? '<span class="ph">几个答案用逗号隔开</span>' : '';
    return `<span class="${cls}" data-slot="${i}" role="button" tabindex="0">${v ? itemHtml(item, v) : ph}${!res && i === active ? '<i class="caret"></i>' : ''}</span>`;
  };
  const group = () => Array.from({ length: n }, (_, i) => slotHtml(i)).join('<span class="sep">,</span>');
  let html = stem.html;
  if (stem.mode === 'each') html = html.replace(/@@S(\d+)@@/g, (_, i) => slotHtml(+i));
  else if (stem.mode === 'group') html = html.replace('@@G@@', group());
  const tap = e => {
    if (res || !isFill) return;
    const s = e.target.closest?.('[data-slot]');
    if (s) { setActive(+s.dataset.slot); setKp(true); }
  };

  const answerText = res === 'no' ? (
    isChoice ? `${L(item.answer)}. ${item.choices[item.answer]}`
      : isMulti ? displayAnswer(item)
        : W ? (item.answerText || null)
          : `$${answerTex(item)}$`
  ) : null;
  const longExp = plain(item.explain).length > 70;
  const filled = isFill && slots.every(s => s.trim());

  // 多选部分选对、大题部分小问对：不是全错，单独标出来
  const part = res === 'no' && info && info.max && info.score > 0;
  const score = info && info.max ? `${item.type === 'steps' ? '这题得' : '得'} ${info.score}/${info.max} 分` : null;
  const slowLine = info?.slow ? `对了，用时 ${fmtTime(info.ms / 1000)}，目标 ${fmtTime(targetSec(item))}，还不够熟` : null;
  return (
    <div className="q" ref={box}>
      {hs && (
        <div className="qmeta">
          <span className="ql">{meta.label || ''}</span>
          {!meta.noPts && <span className="qv">{meta.pts ?? pointsOf(item)} 分</span>}
          {(long || meta.giveUp) && !res && <button type="button" className={meta.giveUp ? 'qskip big' : 'qskip'} onClick={skip}>{meta.giveUp || '先跳过'}</button>}
          <Timer t0={t0} stop={tEnd} onLong={() => setLong(true)} />
        </div>
      )}
      {isDev() && !res && !disabled && (
        <div className="devq">
          <span>开发</span>
          <button type="button" onClick={() => devAnswer(true)}>答对</button>
          <button type="button" onClick={() => devAnswer(false)}>答错</button>
          <button type="button" onClick={skip}>跳过</button>
        </div>
      )}
      <div className="stem" onClick={tap} dangerouslySetInnerHTML={{ __html: html }} />
      {item.svg && <div className="diagram" dangerouslySetInnerHTML={{ __html: item.svg }} />}
      {isFill && stem.mode === 'below' && (
        <div className="slots-row" onClick={tap} dangerouslySetInnerHTML={{ __html: group() }} />
      )}
      {(isChoice || isMulti) && (
        <div className="opts">
          {item.choices.map((c, i) => {
            const on = isChoice ? sel === i : multi.includes(i);
            const right = isChoice ? i === item.answer : (item.answer || []).includes(i);
            const cls = res ? (right ? 'right' : on ? 'wrong' : 'dim') : on ? 'sel' : '';
            return (
              <button key={i} type="button" className={`opt ${cls}`} disabled={!!res || disabled}
                onClick={() => { if (isChoice) { setSel(i); submit(i); } else setMulti(m => (m.includes(i) ? m.filter(x => x !== i) : [...m, i])); }}>
                <span className="opt-l">{L(i)}</span><Rich inline text={c} />
              </button>
            );
          })}
        </div>
      )}
      {W && <div className="widget"><W q={item} disabled={!!res || disabled} onSubmit={v => submit(v)} /></div>}

      {res && !exam && (
        <div className={`fb ${res}${part ? ' part' : ''}`}>
          <div className="fb-mark">{res === 'ok' ? '✓' : part ? '部分对' : '✗'}</div>
          {score && <div className="fb-score">{score}</div>}
          {slowLine && <div className="fb-slow">{slowLine}</div>}
          {info?.skipped && !meta?.giveUp && <div className="fb-slow">先跳过，过几天再做一遍</div>}
          {answerText && <div className="fb-ans"><Rich inline text={answerText} /></div>}
          {item.explain && (longExp && !showExp
            ? <button type="button" className="link" onClick={() => setShowExp(true)}>看解析</button>
            : <div className="fb-exp"><Rich text={item.explain} /></div>)}
          {(item.pat || item.trap || item.fast) && <Teacher item={item} />}
        </div>
      )}

      {res && onContinue && !exam && (
        <BottomBar>
          <button type="button" className="btn" onClick={onContinue}>{continueLabel}</button>
          {extra}
        </BottomBar>
      )}
      {!res && !kp && ((isMulti && multi.length > 0) || filled) && (
        <BottomBar><button type="button" className="btn" onClick={() => (isFill ? ok() : submit())}>确定</button></BottomBar>
      )}
      {isFill && !res && (
        <Keypad open={kp} keys={kpKeys} onKey={type} onBack={back} onOk={ok} okLabel={okLabel} onClose={() => setKp(false)} />
      )}
    </div>
  );
}

// 真题的老师拆解：这题考的套路、易错点、快法（做完才显示，做题时不提示是哪类题）
const SRC = [
  [/^ph-ob/, 'https://github.com/OpenBMB/OlympiadBench', '原题：OlympiadBench 开源题库（MIT），答案和拆解经本站核对改写'],
  [/^ph-mm/, 'https://github.com/OpenMOSS/GAOKAO-MM', '原题：GAOKAO-MM 开源题库（Apache-2.0），解析为本站改写'],
  [/^ph-gb/, 'https://github.com/OpenLMLab/GAOKAO-Bench', '原题：GAOKAO-Bench 开源题库（Apache-2.0），解析为本站改写'],
  [/^ph-hn/, 'https://github.com/LightYourJourney/gaokao-physics-latex', '原题：湖南高考物理开源整理（CC BY 4.0），解析为本站改写'],
  [/#/, 'https://github.com/DxAThing/Gaokao-Math-Problems-Compilation', '原题与解析：开源高考题库（CC BY-SA 4.0）'],
];
function Teacher({ item }) {
  const src = String(item.id || '').includes('#') ? SRC.find(r => r[0].test(item.id))?.slice(1) : null;
  const rows = [['套路', (item.mnames || []).join('；')], ['思路', item.pat], ['易错', item.trap], ['快法', item.fast]].filter(r => r[1]);
  return (
    <div className="teach">
      {rows.map(([k, v]) => <div key={k} className="teach-r"><span className="teach-k">{k}</span><Rich inline text={scripts(v)} /></div>)}
      {src && <a className="teach-src" href={src[0]} target="_blank" rel="noreferrer">{src[1]}</a>}
    </div>
  );
}

// 一个知识点的连续练习：直到掌握（或复习/挑战/阶段模式答一题；错题重做连对两题或错一题）
// mode: learn | review | challenge | redo | phase
// onStuck：上课时连错两题（或学生点“换个讲法”）——由上一层决定换讲法、补前置还是先放一放。easy：换完讲法回来，前两题从最容易的出
export default function Practice({ pid, mode = 'learn', onDone, onResult, resourceShown, onStuck, easy = false, avoid = null, srcFirst = false, doneLabel = '学会了 · 下一课' }) {
  const { st, update, graph } = useApp();
  const [item, setItem] = useState(null);
  const [count, setCount] = useState(0);
  const [done, setDone] = useState(false);
  const runOk = useRef(0);
  const stRef = useRef(st); stRef.current = st;
  const pickMode = mode === 'redo' || mode === 'phase' ? 'review' : mode;
  const opts = { avoid, srcFirst, easy };
  const wrongRun = useRef(0);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    let on = true; setDone(false); setCount(0); runOk.current = 0; wrongRun.current = 0; setStuck(false);
    makeItem(stRef.current, pid, pickMode, opts).then(i => on && setItem(i));
    return () => { on = false; };
  }, [pid, mode]); // eslint-disable-line
  const meta = useMemo(() => {
    if (!graph) return null;
    const m = indexGraph(graph).byPoint[pid];
    const hs = !!m && m.unit.grade >= 10;
    return { hs, title: m?.title || '', band: bandOf(st, graph) };
  }, [graph, pid]); // eslint-disable-line
  if (!item) return <Loading />;
  const r = st.pts[pid];
  // 卷面上方一行：上课/重做显示出处或题型名；复习、阶段复习只显示出处（交错练习不提示题型）
  const label = item.src || (mode === 'review' || mode === 'phase' ? '' : meta?.title || '');
  const onAnswer = (ok, _input, info = {}) => {
    setCount(c => c + 1);
    // 压轴解答题：目标分还没到压轴档时，第一问做对就算这题达标
    const okM = ok || (item.type === 'steps' && (item.difficulty || 2) >= 3 && (meta?.band || 1) < 3 && !!info.part1);
    const recMode = mode === 'challenge' ? 'learn' : mode === 'phase' ? (known(stRef.current, pid) ? 'review' : 'learn') : mode;
    let after;
    update(s => {
      markSeen(s, pid, item.id);
      after = recordAnswer(s, pid, okM, { mode: recMode, guess: guessOf(item), slow: !!info.slow, qid: item.gen ? null : item.id, src: !!item.src, book: mode !== 'learn' && mode !== 'challenge', graph });
      if (mode === 'challenge') { s.pts[pid].ch = nowMs(); }
    });
    onResult?.(okM);
    logEvent({ k: 'ans', pid, q: item.id, ok: okM ? 1 : 0, m: mode, gen: item.gen ? 1 : 0, res: resourceShown || null, d: item.difficulty || 0, ms: info.ms || 0, slow: info.slow ? 1 : 0, sc: info.score ?? null });
    if (mode === 'learn') {
      if (after?.s === 'mastered' && r?.s !== 'mastered') setDone(true);
      wrongRun.current = okM ? 0 : wrongRun.current + 1;
      if (wrongRun.current >= 2 && onStuck) { wrongRun.current = 0; setStuck(true); }
    }
    else if (mode === 'redo') { if (!okM) setDone(true); else if (++runOk.current >= 2) setDone(true); }
    else setDone(true);
  };
  const next = async () => { setItem(await makeItem(stRef.current, pid, pickMode, { ...opts, easy: easy && count < 2 })); };
  // 学会了就由系统直接往下走，不让学生自己选“继续练还是下一课”
  const finished = done || (mode === 'learn' && r?.s === 'mastered');
  const extras = [];
  // 答错了随时可以换个讲法；连错两题时“继续”直接换
  if (mode === 'learn' && !finished && !stuck && onStuck && count > 0 && wrongRun.current > 0) extras.push(<button key="s" type="button" className="link" onClick={() => onStuck()}>没懂，换个讲法</button>);
  return (
    <Question item={item} onAnswer={onAnswer} meta={meta ? { ...meta, label } : null}
      onContinue={finished ? () => onDone?.() : stuck ? () => { setStuck(false); onStuck(); } : next}
      continueLabel={finished && mode === 'learn' ? doneLabel : stuck ? '换个讲法' : '继续'}
      extra={extras.length ? <div className="links">{extras}</div> : null} />
  );
}
