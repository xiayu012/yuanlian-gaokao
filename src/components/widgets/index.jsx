'use client';
// 交互题型入口
//   WIDGETS[type]          → 组件 ({ q, disabled, onSubmit, value? })：自己画交互和一个“确定”，确定时 onSubmit(value)（可 JSON 序列化）
//   WIDGET_SOLUTIONS[type] → 组件 ({ q })：在同一个控件上只读展示正确答案
//   checkWidget(q, value)  → 对/错；checkParts(q, value) → 解答题每一问的对错
// value 可选：传入时控件按这个作答初始化（配合 disabled 用来回看学生的作答，会逐项标出对错）
import Grid from './Grid';
import NumberLine from './NumberLine';
import Vertical from './Vertical';
import Bars from './Bars';
import Judge from './Judge';
import Match from './Match';
import Order from './Order';
import Steps from './Steps';
import { REG } from './registry';
import { solutionValue } from '@/lib/widgets.mjs';

export { checkWidget, checkParts, solutionValue, validateWidget, isWidgetType, WIDGET_TYPES } from '@/lib/widgets.mjs';

export const WIDGETS = { grid: Grid, numberline: NumberLine, vertical: Vertical, bars: Bars, judge: Judge, match: Match, order: Order, steps: Steps };

function solutionOf(W) {
  function Solution({ q }) {
    let v;
    try { v = solutionValue(q); } catch { return null; }
    return <W q={q} value={v} disabled solution />;
  }
  return Solution;
}
export const WIDGET_SOLUTIONS = Object.fromEntries(Object.entries(WIDGETS).map(([k, W]) => [k, solutionOf(W)]));

REG.widgets = WIDGETS;
REG.solutions = WIDGET_SOLUTIONS;
