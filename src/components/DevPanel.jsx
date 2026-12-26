'use client';
// 开发者模式（?dev=1 打开）：一键变成某阶段的学生、时间穿越、看这一屏是哪条规则排的、跳到任意一课。
// 只改本机的一份单独进度，不发任何学习数据到服务器，不影响推荐模型。
import { useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useApp, loadReal } from '@/lib/store';
import { isDev, setDev, devOffset, setDevOffset, nowMs } from '@/lib/clock.mjs';
import { nextTask, seniorPhase, PHASE_NAMES, DAY, predictScore } from '@/lib/engine.mjs';
import { PRESETS, makePreset } from '@/lib/devpresets.mjs';
import { explainTask } from '@/lib/devinfo.mjs';
import { GRADE_NAMES } from '@/lib/labels';
import { BASE } from '@/lib/base';
import { pickAny, isEn, enLabel, isZh, zhLabel, isPh, phLabel, SUBJ_NAMES } from '@/lib/plan.mjs';
import { devForcePh, lessonGap } from '@/lib/ph.mjs';
import { loadZh } from '@/lib/zhload';
import { devForceZh, zhState, stageOf, STAGES, dueUnits } from '@/lib/zh.mjs';
import { loadEn } from '@/lib/enload';
import { devSetVocab, devForce, vocabSize, coverage, KIND_NAMES } from '@/lib/en.mjs';

const WD = '日一二三四五六';
function fmtDay(t) {
  const d = new Date(t + 8 * 3600e3);
  return `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()} 周${WD[d.getUTCDay()]}`;
}

export default function DevPanel() {
  const app = useApp() || {};
  const { graph, phGraph, st, replace, reset } = app;
  const [on, setOn] = useState(false);
  const [open, setOpen] = useState(false);
  const [task, setTask] = useState(null);
  const [real, setReal] = useState(null);
  useEffect(() => { loadReal().then(setReal); }, []);
  const [en, setEn] = useState(null);
  useEffect(() => { loadEn().then(setEn); }, []);
  const [zh, setZh] = useState(null);
  useEffect(() => { loadZh().then(setZh); }, []);
  const [phReal, setPhReal] = useState(undefined);
  useEffect(() => { loadReal('ph').then(r => setPhReal(r || null)); }, []);
  const PH = phGraph ? { graph: phGraph, real: phReal } : null;
  const [phUnit, setPhUnit] = useState('');
  const [grade, setGrade] = useState(11);
  const [unit, setUnit] = useState('');
  const path = usePathname();
  const router = useRouter();
  useEffect(() => { setOn(isDev()); }, [st]);
  useEffect(() => {
    const h = () => setTask(window.__ylgkTask || null);
    h(); window.addEventListener('ylgk-task', h);
    return () => window.removeEventListener('ylgk-task', h);
  }, []);
  // 网址一步到位（自测用）：?dev=1&preset=g10&vocab=3500&en=read，语文 ?dev=1&preset=g10&zh=poem，物理 ?dev=1&preset=g10&ph=lesson:phab05p03
  useEffect(() => {
    if (!on || !graph || !en || !zh || !st || phGraph === undefined || phReal === undefined) return;
    const q = new URLSearchParams(location.search);
    const pr = q.get('preset'), vb = q.get('vocab'), ek = q.get('en'), zk = q.get('zh'), pk = q.get('ph');
    if (!pr && !vb && !ek && !zk && !pk) return;
    if (pr) { const { state, at } = makePreset(pr, graph); setDevOffset(at - Date.now()); replace(state); }
    app.update(s => { if (vb) devSetVocab(s, +vb, nowMs()); if (ek) devForce(s, en.idx, ek); if (vb || ek) s.lastSubj = 'm'; if (zk) { devForceZh(s, zh, zk, nowMs()); s.lastSubj = 'en'; } if (pk && PH) { devForcePh(s, PH, pk, nowMs()); s.lastSubj = 'zh'; } });
    location.replace(BASE + (ek || zk || pk ? '/go' : '/'));
  }, [on, graph, en, zh, !!st, phGraph, phReal]); // eslint-disable-line
  const now = on ? nowMs() : 0;
  const shown = useMemo(() => {
    if (!on || !graph || !st || !st.placedAt) return null;
    return task || pickAny(JSON.parse(JSON.stringify(st)), graph, now, { hasCalc: !!graph.calc, real, en, zh, ph: PH });
  }, [on, graph, st, task, now, real, en, zh, phGraph, phReal]);
  if (!on || !graph || !st) return null;
  const enLines = t => {
    const e = st.en || {};
    const out = [`英语：${enLabel(t)}（各科轮流，上一件是${SUBJ_NAMES[st.lastSubj] || '数学'}）`];
    if (e.p) out.push(`估计词汇量 ${vocabSize(st)}，从第 ${e.start} 个词往后背；今天新词 ${e.day?.nw || 0}，背词 ${e.day?.sets || 0} 组`);
    if (t.kind === 'enlisten' && en) { const x = en.idx.items.find(i => i.id === t.id); if (x) out.push(`听力 ${x.s}，认识的词约 ${Math.round(coverage(e, x) * 100)}%（目标 93%~98%）`); }
    if (t.kind === 'enread' && en) { const x = en.idx.items.find(i => i.id === t.id); if (x) out.push(`${x.s}，认识的词约 ${Math.round(coverage(e, x) * 100)}%（目标 93%~98%）`); }
    if (t.kind === 'enex') out.push(`题型练习：${KIND_NAMES[t.ek]}，挑做得最差的题型`);
    return out;
  };
  const zhLines = t => {
    const z = st.zh || { pz: {}, u: {}, w: {} };
    const known = Object.values(z.pz).filter(x => x.s === 'known').length;
    return [`语文：${zhLabel(t, zh)}（各科轮流，上一件是${SUBJ_NAMES[st.lastSubj] || '数学'}）`,
      `学段：${STAGES[stageOf(st.grade)]}；会背 ${known} 篇，今天到期默写 ${dueUnits(z, now).length} 句；字词记录 ${Object.keys(z.w).length} 个义项`,
      `阅读：难度 ${z.rd ? z.rd.lv.toFixed(2) : '-'}，读过 ${z.rd ? Object.keys(z.rd.h).length : 0} 篇，累计 ${z.rd?.ch || 0} 字；书 ${z.rd ? Object.entries(z.rd.bk).map(([b, x]) => `${b}:${x.c - 1}${x.skip ? '跳过' : ''}`).join(' ') : '-'}`];
  };
  const phLines = t => {
    const out = [`物理：${phLabel(t, phGraph)}（各科轮流，上一件是${SUBJ_NAMES[st.lastSubj] || '数学'}）`];
    if (t.kind === 'phtest') return [...out, '还没测过物理起点：最多 14 题；高中可以选“我不考物理”'];
    const sub = JSON.parse(JSON.stringify(st.ph));
    out.push(`按学段进度，现在每 ${lessonGap(sub, phGraph, now)} 天一节物理新课；不上新课的那天出难题或真题`);
    return [...out, ...explainTask(t, sub, phGraph, now).filter(l => !l.startsWith('预测')), `物理估计 ${predictScore(sub, phGraph).mid}/100（只在这里显示，用来分档）`];
  };
  const lines = shown ? (isPh(shown) ? phLines(shown) : isEn(shown) ? enLines(shown) : isZh(shown) ? zhLines(shown) : explainTask(shown, st, graph, now)) : ['还没定级：先选年级（或用下面的预设学生）'];
  const zhGo = k => { app.update(s => { devForceZh(s, zh, k, nowMs()); s.lastSubj = 'en'; }); setOpen(false); location.href = BASE + '/go'; };
  const phGo = k => { app.update(s => { devForcePh(s, PH, k, nowMs()); s.lastSubj = 'zh'; }); setOpen(false); location.href = BASE + '/go'; };
  const enSet = n => { app.update(s => { devSetVocab(s, n, nowMs()); s.lastSubj = 'm'; }); setOpen(false); if (path !== '/') router.push('/'); };
  const enGo = k => { app.update(s => { devForce(s, en.idx, k); s.lastSubj = 'm'; }); setOpen(false); location.href = BASE + '/go'; };
  const where = task ? '这一屏' : '点“继续”会出';

  const travel = d => { setDevOffset(devOffset() + d); location.reload(); };
  const today = () => { setDevOffset(0); location.reload(); };
  const preset = id => {
    const { state, at } = makePreset(id, graph);
    setDevOffset(at - Date.now());
    replace(state);
    setOpen(false);
    if (path !== '/') router.push('/');
  };
  const go = href => { setOpen(false); router.push(href); };
  const units = graph.units.filter(u => u.grade === grade);
  const cur = units.find(u => u.id === unit) || units[0];

  return (
    <>
      <button type="button" className="devfab" onClick={() => setOpen(true)}>开发</button>
      {open && (
        <div className="devsheet" role="dialog">
          <div className="devhead">
            <b>开发者模式</b>
            <button type="button" className="devx" onClick={() => setOpen(false)} aria-label="关闭">×</button>
          </div>

          <div className="devsec">
            <div className="devt">现在</div>
            <div className="devline">模拟日期 {fmtDay(now)}{devOffset() ? '（已穿越）' : ''} · 高三处在{PHASE_NAMES[seniorPhase(now)]}</div>
            <div className="devline mute">{where}：</div>
            {lines.map((l, i) => <div key={i} className="devline">{l}</div>)}
          </div>

          <div className="devsec">
            <div className="devt">时间穿越</div>
            <div className="devrow">
              <button type="button" onClick={() => travel(DAY)}>+1 天</button>
              <button type="button" onClick={() => travel(7 * DAY)}>+1 周</button>
              <button type="button" onClick={() => travel(30 * DAY)}>+1 月</button>
              <button type="button" onClick={today}>回到今天</button>
            </div>
          </div>

          <div className="devsec">
            <div className="devt">变成这样的学生</div>
            {PRESETS.map(p => (
              <button key={p.id} type="button" className="devitem" onClick={() => preset(p.id)}>
                <b>{p.name}</b><span>{p.note}</span>
              </button>
            ))}
          </div>

          {en && st.placedAt && (
            <div className="devsec">
              <div className="devt">英语</div>
              <div className="devline mute">设定词汇量（不做测试），下一次点“继续”出英语</div>
              <div className="devrow">
                {[600, 2000, 3500, 5500].map(n => <button key={n} type="button" onClick={() => enSet(n)}>{n} 词</button>)}
              </div>
              <div className="devline mute">马上做</div>
              <div className="devrow">
                {[['entest', '词汇测试'], ['enwords', '背单词'], ['spell', '拼写复习'], ['read', '阅读'], ['ext', '简单文章'], ['lis', '听力'], ['gk1', '仿高考听力一节'], ['gk2', '仿高考听力二节'], ['voa', 'VOA 原声'], ['lle', '入门课听力'], ['easy', '短文听力'], ['cloze', '完形'], ['seven', '七选五'], ['gfill', '语法填空'], ['mcq', '单选']].map(([k, l]) => <button key={k} type="button" onClick={() => enGo(k)}>{l}</button>)}
              </div>
            </div>
          )}

          {zh && st.placedAt && (
            <div className="devsec">
              <div className="devt">语文</div>
              <div className="devline mute">马上做</div>
              <div className="devrow">
                {[['poem', '新背一篇'], ['check', '抽查旧篇'], ['recite', '默写复习'], ['words', '文言字词'], ['text', '现代文阅读'], ['book', '整本书下一章'], ['book:xtzg:1', '乡土中国'], ['book:hlm:1', '红楼梦'], ['wenyan', '文言文真题'], ['shige', '古诗真题'], ['moxie', '默写真题'], ['yymcq', '语言运用选择'], ['yyzg', '语言运用填写'], ['xdmcq', '论述类阅读'], ['wenxue', '文学类阅读'], ['shiyong', '实用类阅读']].map(([k, l]) => <button key={k} type="button" onClick={() => zhGo(k)}>{l}</button>)}
              </div>
            </div>
          )}

          {PH && st.placedAt && (
            <div className="devsec">
              <div className="devt">物理</div>
              <div className="devline mute">马上做</div>
              <div className="devrow">
                {[['test', '测起点'], ['lesson', '新课'], ['review', '复习'], ['redo', '错题重做'], ['challenge', '难题'], ['phase', '二轮专题'], ['drill', '真题'], ['paper', '整卷'], ['off', '不考物理']].map(([k, l]) => <button key={k} type="button" onClick={() => phGo(k)}>{l}</button>)}
              </div>
              <div className="devrow">
                <select value={phUnit || phGraph.units[0].id} onChange={e => setPhUnit(e.target.value)}>
                  {phGraph.units.map(u => <option key={u.id} value={u.id}>{u.title}</option>)}
                </select>
              </div>
              {(phGraph.units.find(u => u.id === phUnit) || phGraph.units[0]).points.map(p => (
                <button key={p.id} type="button" className="devitem small" onClick={() => go(`/learn/${p.id}`)}>
                  <b>{p.kind === 'type' ? '题型 · ' : ''}{p.title}</b>
                </button>
              ))}
            </div>
          )}

          <div className="devsec">
            <div className="devt">看功能</div>
            <button type="button" className="devitem" onClick={() => go('/dev/features')}><b>14 项提分功能演示</b><span>每项一个按钮，直接看效果</span></button>
          </div>

          <div className="devsec">
            <div className="devt">跳到任意一课</div>
            <div className="devrow">
              <select value={grade} onChange={e => { setGrade(+e.target.value); setUnit(''); }}>
                {GRADE_NAMES.map((g, i) => (i && graph.units.some(u => u.grade === i) ? <option key={g} value={i}>{g}</option> : null))}
              </select>
              <select value={cur?.id || ''} onChange={e => setUnit(e.target.value)}>
                {units.map(u => <option key={u.id} value={u.id}>{u.title}</option>)}
              </select>
            </div>
            {cur && cur.points.map(p => (
              <button key={p.id} type="button" className="devitem small" onClick={() => go(`/learn/${p.id}`)}>
                <b>{p.kind === 'type' ? '题型 · ' : ''}{p.title}</b>
              </button>
            ))}
          </div>

          <div className="devsec">
            <div className="devrow">
              <button type="button" onClick={() => { reset(); setDevOffset(0); setOpen(false); location.href = BASE + '/'; }}>清空开发进度</button>
              <button type="button" onClick={() => { setDev(false); location.href = BASE + '/'; }}>退出开发者模式</button>
            </div>
            <div className="devline mute">开发者模式用单独一份进度，只存在这台设备上，不发学习数据到服务器。退出后回到真实进度。</div>
          </div>
        </div>
      )}
    </>
  );
}
