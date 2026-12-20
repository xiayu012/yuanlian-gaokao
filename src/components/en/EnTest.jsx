'use client';
// 英语词汇量测试：每屏一个词，选中文意思；不认识就点“不认识”，不要猜
import { useMemo, useState } from 'react';
import { useApp } from '@/lib/store';
import { createTest, testNext, testRecord, testFinish, vocabSize, meaningChoices } from '@/lib/en.mjs';
import { nowMs } from '@/lib/clock.mjs';
import { BottomBar, Progress } from '../ui';
import { Say } from './Say';

export default function EnTest({ W, onDone }) {
  const { update } = useApp();
  const [t] = useState(() => createTest());
  const [step, setStep] = useState('intro');
  const [, force] = useState(0);
  const [size, setSize] = useState(0);
  const cur = step === 'test' ? testNext(t) : null;
  const opts = useMemo(() => (cur ? meaningChoices(W, cur.w) : []), [cur?.w]); // eslint-disable-line
  const answer = (ok, skip = false) => {
    testRecord(t, ok, skip);
    if (!testNext(t)) {
      let n = 0;
      update(s => { testFinish(s, t, nowMs()); n = vocabSize(s); });
      setSize(n); setStep('result');
    } else force(x => x + 1);
  };
  if (step === 'intro') return (
    <div className="center">
      <div className="ask">先看看你认识多少英语单词</div>
      <div className="line">每个词选中文意思，不认识就点“不认识”，别猜。大约三分钟。</div>
      <BottomBar><button type="button" className="btn" onClick={() => setStep('test')}>开始</button></BottomBar>
    </div>
  );
  if (step === 'result') return (
    <div className="center">
      <div className="line">你大约认识</div>
      <div className="big-n">{size.toLocaleString()}</div>
      <div className="line">个英语单词</div>
      <div className="en-goal">高考要求约 3,200 个；阅读想稳拿高分，要 5,000 个以上。{size >= 1700 ? '接下来每天背一点、读一篇。' : '接下来每天背一点，认识的词够了就开始读高考真题文章。'}</div>
      <BottomBar><button type="button" className="btn" onClick={onDone}>继续</button></BottomBar>
    </div>
  );
  if (!cur) return null;
  const total = t.items.length, done = t.res.length;
  return (
    <div className="q en-q" key={cur.w}>
      <Progress value={done / Math.max(done + 8, total * 0.6)} />
      <div className="en-word">{W[cur.w][0]} <Say text={W[cur.w][0]} /></div>
      <div className="opts">
        {opts.map(j => (
          <button key={j} type="button" className="opt" onClick={() => answer(j === cur.w)}>{W[j][2]}</button>
        ))}
      </div>
      <div className="links"><button type="button" className="link" onClick={() => answer(false, true)}>不认识</button></div>
    </div>
  );
}
