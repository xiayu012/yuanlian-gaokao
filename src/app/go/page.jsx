'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useApp, loadReal, PhScope } from '@/lib/store';
import { finishTask, PHASE_NAMES } from '@/lib/engine.mjs';
import { pickAny, finishAny, isPh } from '@/lib/plan.mjs';
import PhTest from '@/components/PhTest';
import { loadEn, loadEnEx } from '@/lib/enload';
import { loadZh } from '@/lib/zhload';
import ZhPoem from '@/components/zh/ZhPoem';
import ZhWords from '@/components/zh/ZhWords';
import ZhReal from '@/components/zh/ZhReal';
import ZhRead from '@/components/zh/ZhRead';
import EnTest from '@/components/en/EnTest';
import EnWords from '@/components/en/EnWords';
import EnRead from '@/components/en/EnRead';
import EnEx from '@/components/en/EnEx';
import EnListen from '@/components/en/EnListen';
import Practice from '@/components/Practice';
import CalcDrill from '@/components/CalcDrill';
import Paper from '@/components/Paper';
import Drill from '@/components/Drill';
import Weak from '@/components/Weak';
import { LessonLoader } from '@/components/Lesson';
import { BottomBar, Loading } from '@/components/ui';
import { nowMs } from '@/lib/clock.mjs';

// 一条线：系统决定下一件事，学生只管点“继续”
export default function Go() {
  const { graph, phGraph, st, update } = useApp() || {};
  const router = useRouter();
  // 任务只在做完上一件后挑一次：做题时记录会变，不能每次重画都换任务
  const [task, setTask] = useState(null);
  const [n, setN] = useState(0);
  // 真高考题库（方法表）：先载入，系统才能排“按方法刷真题”
  const [real, setReal] = useState(undefined);
  useEffect(() => { loadReal().then(r => setReal(r || null)); }, []);
  // 英语：词表和真题索引（载不到就只排数学）
  const [en, setEn] = useState(undefined);
  const [ex, setEx] = useState(null);
  useEffect(() => { loadEn().then(e => setEn(e || null)); loadEnEx().then(setEx); }, []);
  // 语文：篇目、字词、真题索引（载不到就不排语文）
  const [zh, setZh] = useState(undefined);
  useEffect(() => { loadZh().then(z => setZh(z || null)); }, []);
  // 物理：知识图和真题表（载不到就不排物理）
  const [phReal, setPhReal] = useState(undefined);
  useEffect(() => { loadReal('ph').then(r => setPhReal(r || null)); }, []);
  const ready = !!graph && phGraph !== undefined && real !== undefined && en !== undefined && zh !== undefined && phReal !== undefined;
  const src = () => ({ hasCalc: !!graph.calc, real, en, zh, ph: phGraph ? { graph: phGraph, real: phReal } : null });
  const unplaced = !!st && !st.placedAt;
  useEffect(() => { if (unplaced) router.replace('/'); }, [unplaced]); // eslint-disable-line
  useEffect(() => {
    if (!ready || !st?.placedAt || task) return;
    let t; update(s => { t = pickAny(s, graph, nowMs(), src()); }); setTask(t);
  }, [ready, st, task]); // eslint-disable-line
  // 开发者面板要显示“现在这一屏是哪条规则排的”
  useEffect(() => {
    window.__ylgkTask = task; window.dispatchEvent(new Event('ylgk-task'));
    return () => { window.__ylgkTask = null; window.dispatchEvent(new Event('ylgk-task')); };
  }, [task]);
  if (!graph || !st || !task) return <Loading />;
  const cur = task;
  const done = () => {
    let nt;
    update(s => { finishAny(s, cur); nt = pickAny(s, graph, nowMs(), src()); });
    setTask(nt); setN(x => x + 1);
    window.scrollTo(0, 0);
  };
  const ph = isPh(cur);
  const k = `${n}-${cur.subj || ''}${cur.kind}-${cur.pid || cur.mid || cur.id || cur.b || ''}-${cur.c ?? cur.n ?? ''}`;
  const view = screen();
  return ph ? <PhScope>{view}</PhScope> : view;

  function screen() { switch (cur.kind) {
    case 'phtest':
      return <PhTest key={k} onDone={done} />;
    case 'lesson':
      return <LessonLoader key={k} pid={cur.pid} onNext={done} />;
    case 'redo':
      return <><div className="tag">错题重做</div><Practice key={k} pid={cur.pid} mode="redo" avoid={cur.avoid} onDone={done} /></>;
    case 'review':
      return <Practice key={k} pid={cur.pid} mode="review" onDone={done} />;
    case 'challenge':
      return <><div className="tag">难题</div><Practice key={k} pid={cur.pid} mode="challenge" onDone={done} /></>;
    case 'phase':
      return <><div className="tag">{PHASE_NAMES[cur.phase]}</div><Practice key={k} pid={cur.pid} mode="phase" srcFirst={cur.phase === 3} onDone={done} /></>;
    case 'drill':
      return <><div className="tag">{cur.why === 'redo' ? '错型重做' : ph ? '题型练习' : '高考真题'}</div><Drill key={k} mid={cur.mid} real={ph ? phReal : real} onDone={done} /></>;
    case 'weak':
      return <Weak key={k} mid={cur.mid} real={real} onDone={done} />;
    case 'entest':
      return <EnTest key={k} W={en.W} onDone={done} />;
    case 'enwords':
      return <EnWords key={k} W={en.W} ex={ex} extra={!!cur.extra} onDone={done} />;
    case 'enread':
      return <EnRead key={k} ids={[cur.id]} W={en.W} onDone={done} />;
    case 'enlisten':
      return <EnListen key={k} id={cur.id} W={en.W} onDone={done} />;
    case 'enex':
      return cur.ek === 'mcq' ? <EnRead key={k} ids={cur.ids} W={en.W} onDone={done} /> : <EnEx key={k} id={cur.ids[0]} W={en.W} onDone={done} />;
    case 'zhpoem':
      return <ZhPoem key={k} P={zh.P} mode="learn" pid={cur.pid} c={cur.c} onDone={done} />;
    case 'zhcheck':
      return <ZhPoem key={k} P={zh.P} mode="check" pid={cur.pid} onDone={done} />;
    case 'zhrecite':
      return <ZhPoem key={k} P={zh.P} mode="recite" onDone={done} />;
    case 'zhwords':
      return <ZhWords key={k} W={zh.W} extra={!!cur.extra} onDone={done} />;
    case 'zhreal':
      return <ZhReal key={k} id={cur.id} onDone={done} />;
    case 'zhtext':
    case 'zhbook':
      return <ZhRead key={k} task={cur} B={zh.B} onDone={done} />;
    case 'calc':
      return <CalcDrill key={k} onDone={done} />;
    case 'paper':
      return <Paper key={k} real={ph ? phReal : real} onDone={done} />;
    case 'daydone':
      return (
        <div className="center" key={k}>
          <div className="mark ok">✓</div>
          <div className="ask">今天的任务完成了</div>
          <div className="line">还想学，就继续</div>
          <BottomBar>
            <button type="button" className="btn" onClick={done}>继续</button>
            <div className="links"><button type="button" className="link" onClick={() => { update(s => finishTask(s, cur)); router.push('/'); }}>先到这里</button></div>
          </BottomBar>
        </div>
      );
    default:
      return (
        <div className="center" key={k}>
          <div className="ask">全部学完了</div>
          <BottomBar><button type="button" className="btn" onClick={() => router.push('/')}>好</button></BottomBar>
        </div>
      );
  } }
}
