// 开发者模式：解释“这一屏为什么是它”——对应哪条引擎规则、调研里的哪项功能
import { indexGraph, dueRedos, dueReviews, dayState, seniorPhase, bandOf, predictScore, PHASE_NAMES, REVIEWS_PER_DAY, BAND_FOCUS, DAY } from './engine.mjs';

export function explainTask(task, st, graph, now) {
  if (!task || !graph || !st) return [];
  const { byPoint } = indexGraph(graph);
  const p = task.pid ? byPoint[task.pid] : null;
  const name = p ? `${p.title}（${p.unit.title}）` : '';
  const day = { ...(st.day && st.day.k ? st.day : dayState(JSON.parse(JSON.stringify(st)), now)) };
  const L = [];
  switch (task.kind) {
    case 'redo': {
      const w = st.wrong?.[task.pid];
      L.push(`错题闭卷重做（功能 5）：${name}`);
      if (w) L.push(`第 ${w.k + 1} 关（3 天 / 3 周 / 3 个月），连对 2 次过关，换一道同题型的题`);
      L.push(`今天到期的错题还有 ${dueRedos(st, now, graph).length} 个，排在所有事前面`);
      break;
    }
    case 'review':
      L.push(`间隔复习 + 交错（功能 7）：${name}`);
      L.push(`到期 ${dueReviews(st, now, 60).length} 个，按单元轮流出、不提示题型；今天已复习 ${day.rv}/${REVIEWS_PER_DAY}`);
      break;
    case 'calc': L.push('计算专项（功能 11）：高中每天一组限时短计算，排在新课前'); break;
    case 'lesson':
      if (task.phase) L.push(`${PHASE_NAMES[task.phase]}（功能 10）：这个点还没学会，直接上课：${name}`);
      else L.push(`${p?.kind === 'type' ? '题型课（功能 1：方法→例题→留最后一步→自己做）' : '新课'}：主线上第一个还没学会的点：${name}`);
      break;
    case 'challenge': L.push(`一道难题：从最近学会的点里挑难度 3 的题：${name}`); break;
    case 'phase': {
      const ph = task.phase;
      L.push(`${PHASE_NAMES[ph]}（功能 10）：${name}`);
      L.push(ph === 1 ? '一轮按章节顺序过一遍' : ph === 2 ? '二轮只出题型，跨单元交错' : '三轮优先真题，标出处、计时（功能 2、3）');
      L.push(`今天阶段复习已做 ${day.ph} 题，满 8 题出“今天的任务完成了”`);
      break;
    }
    case 'weak': {
      const c = st.wk?.c?.[task.mid];
      L.push(`抓薄弱处：做错的真题先找卡在哪，补到换两道同类真题都做对为止（${task.mid}）`);
      if (c) L.push(`第 ${c.round + 1} 轮，阶段 ${c.stage}，已问 ${c.ask.length} 道${c.k ? `，卡在 ${c.k} ${c.t || ''}` : ''}，原题 ${c.qid}`);
      break;
    }
    case 'drill': L.push(task.why === 'redo' ? `错型重做：这个方法前几天做错了，换一道同方法的真高考题（${task.mid}）` : task.why === 'review' ? `方法复习：已经做熟的方法到了间隔复习的日子（${task.mid}）` : `高考真题按方法练：挑还没练熟、高考常考的方法（${task.mid}），一道真题`); break;
    case 'paper': L.push(`整卷实战（功能 12）：${PHASE_NAMES[task.phase || seniorPhase(now)]}期间${(task.phase || seniorPhase(now)) === 3 ? '每周' : '每两周'}一套；有真题就用还没做过的新高考真卷，120 分钟`); break;
    case 'daydone': L.push('今天的计划做完了（只出现一次），再点继续就接着上新课'); break;
    default: L.push(task.kind);
  }
  const band = bandOf(st, graph), ps = predictScore(st, graph);
  L.push(`预测 ${ps.low}~${ps.high}，目标分档 ${band}（功能 8）：${BAND_FOCUS[band]}`);
  return L;
}
export { DAY };
