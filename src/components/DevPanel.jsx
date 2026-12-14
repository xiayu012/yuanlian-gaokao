'use client';
// 开发者模式（?dev=1 打开）：一键变成某阶段的学生、时间穿越、看这一屏是哪条规则排的、跳到任意一课。
// 只改本机的一份单独进度，不发任何学习数据到服务器，不影响推荐模型。
import { useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useApp, loadReal } from '@/lib/store';
import { isDev, setDev, devOffset, setDevOffset, nowMs } from '@/lib/clock.mjs';
import { nextTask, seniorPhase, PHASE_NAMES, DAY } from '@/lib/engine.mjs';
import { PRESETS, makePreset } from '@/lib/devpresets.mjs';
import { explainTask } from '@/lib/devinfo.mjs';
import { GRADE_NAMES } from '@/lib/labels';
import { BASE } from '@/lib/base';

const WD = '日一二三四五六';
function fmtDay(t) {
  const d = new Date(t + 8 * 3600e3);
  return `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()} 周${WD[d.getUTCDay()]}`;
}

export default function DevPanel() {
  const app = useApp() || {};
  const { graph, st, replace, reset } = app;
  const [on, setOn] = useState(false);
  const [open, setOpen] = useState(false);
  const [task, setTask] = useState(null);
  const [real, setReal] = useState(null);
  useEffect(() => { loadReal().then(setReal); }, []);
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
  const now = on ? nowMs() : 0;
  const shown = useMemo(() => {
    if (!on || !graph || !st || !st.placedAt) return null;
    return task || nextTask(JSON.parse(JSON.stringify(st)), graph, now, { hasCalc: !!graph.calc, real });
  }, [on, graph, st, task, now, real]);
  if (!on || !graph || !st) return null;
  const lines = shown ? explainTask(shown, st, graph, now) : ['还没定级：先选年级（或用下面的预设学生）'];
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

          <div className="devsec">
            <div className="devt">看功能</div>
            <button type="button" className="devitem" onClick={() => go('/dev/features')}><b>12 项提分功能演示</b><span>每项一个按钮，直接看效果</span></button>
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
