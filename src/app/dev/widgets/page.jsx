'use client';
// 开发用：每种交互题型一道样题，可以作答并看对错
import { useState } from 'react';
import Rich from '@/components/Rich';
import { WIDGETS, WIDGET_SOLUTIONS, checkWidget, checkParts } from '@/components/widgets';
import { SAMPLES } from '@/components/widgets/samples.mjs';
import s from '@/components/widgets/widgets.module.css';

function Sample({ title, q }) {
  const [run, setRun] = useState(0);
  const [res, setRes] = useState(null);
  const [show, setShow] = useState(false);
  const W = WIDGETS[q.type], Sol = WIDGET_SOLUTIONS[q.type];
  const onSubmit = v => {
    const ok = checkWidget(q, v);
    setRes({ ok, v, parts: q.type === 'steps' ? checkParts(q, v) : null });
  };
  const again = () => { setRun(n => n + 1); setRes(null); setShow(false); };
  return (
    <div className={s.dcard}>
      <div className={s.dtitle}>{q.type} · {title}</div>
      <div className={s.dstem}><Rich text={q.stem} /></div>
      {q.svg && <div className={s.dsvg} dangerouslySetInnerHTML={{ __html: q.svg }} />}
      <W key={run} q={q} disabled={!!res} onSubmit={onSubmit} />
      {res && (
        <div className={`${s.dres} ${res.ok ? s.dok : s.dbad}`}>
          {res.ok ? '✓ 对了' : '✗ 不对'}
          {res.parts && <span>（{res.parts.map((x, i) => `第${i + 1}问${x ? '✓' : '✗'}`).join('，')}）</span>}
        </div>
      )}
      {res && (
        <div className={s.bar}>
          {!res.ok && <button type="button" className={s.link} onClick={() => setShow(x => !x)}>{show ? '收起答案' : '看正确答案'}</button>}
          <button type="button" className={s.link} onClick={again} style={{ marginLeft: 'auto' }}>再做一次</button>
        </div>
      )}
      {show && Sol && <Sol q={q} />}
      {res && <details><summary className={s.dtitle}>提交的值</summary><pre style={{ fontSize: 12, whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>{JSON.stringify(res.v)}</pre></details>}
    </div>
  );
}

export default function WidgetsDemo() {
  return (
    <div className={s.demo}>
      <h1 style={{ fontSize: 22, margin: '6px 0' }}>交互题型</h1>
      {SAMPLES.map(x => <Sample key={x.q.id} {...x} />)}
    </div>
  );
}
