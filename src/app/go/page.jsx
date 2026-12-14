'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useApp, loadReal } from '@/lib/store';
import { nextTask, finishTask, PHASE_NAMES } from '@/lib/engine.mjs';
import Practice from '@/components/Practice';
import CalcDrill from '@/components/CalcDrill';
import Paper from '@/components/Paper';
import Drill from '@/components/Drill';
import { LessonLoader } from '@/components/Lesson';
import { BottomBar, Loading } from '@/components/ui';
import { nowMs } from '@/lib/clock.mjs';

// 一条线：系统决定下一件事，学生只管点“继续”
export default function Go() {
  const { graph, st, update } = useApp() || {};
  const router = useRouter();
  // 任务只在做完上一件后挑一次：做题时记录会变，不能每次重画都换任务
  const [task, setTask] = useState(null);
  const [n, setN] = useState(0);
  // 真高考题库（方法表）：先载入，系统才能排“按方法刷真题”
  const [real, setReal] = useState(undefined);
  useEffect(() => { loadReal().then(r => setReal(r || null)); }, []);
  const unplaced = !!st && !st.placedAt;
  useEffect(() => { if (unplaced) router.replace('/'); }, [unplaced]); // eslint-disable-line
  useEffect(() => {
    if (graph && st && st.placedAt && !task && real !== undefined) setTask(nextTask(st, graph, nowMs(), { hasCalc: !!graph.calc, real }));
  }, [graph, st, task, real]);
  // 开发者面板要显示“现在这一屏是哪条规则排的”
  useEffect(() => {
    window.__ylgkTask = task; window.dispatchEvent(new Event('ylgk-task'));
    return () => { window.__ylgkTask = null; window.dispatchEvent(new Event('ylgk-task')); };
  }, [task]);
  if (!graph || !st || !task) return <Loading />;
  const cur = task;
  const done = () => {
    let nt;
    update(s => { finishTask(s, cur); nt = nextTask(s, graph, nowMs(), { hasCalc: !!graph.calc, real }); });
    setTask(nt); setN(x => x + 1);
    window.scrollTo(0, 0);
  };
  const k = `${n}-${cur.kind}-${cur.pid || cur.mid || ''}`;
  switch (cur.kind) {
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
      return <><div className="tag">{cur.why === 'redo' ? '错型重做' : '高考真题'}</div><Drill key={k} mid={cur.mid} real={real} onDone={done} /></>;
    case 'calc':
      return <CalcDrill key={k} onDone={done} />;
    case 'paper':
      return <Paper key={k} real={real} onDone={done} />;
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
  }
}
