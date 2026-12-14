'use client';
import s from './widgets.module.css';

export const cx = (...a) => a.filter(Boolean).join(' ');

// 换题时（q 对象变了）重置控件内部状态：用一个随 q 递增的 key 重新挂载
const ids = new WeakMap();
let nextId = 1;
function qKey(q) {
  if (!q || typeof q !== 'object') return 0;
  if (!ids.has(q)) ids.set(q, nextId++);
  return ids.get(q);
}
export function keyed(Inner) {
  function Widget(props) { const n = qKey(props.q); return <Inner key={n} {...props} />; }
  Widget.displayName = `Widget(${Inner.name || 'inner'})`;
  return Widget;
}

// 共同的约定：
//   ro   只读（题目外部 disabled、自己已交、或在展示答案）
//   mark 只读时是否把学生的作答逐项标对错（展示标准答案时不标）
export function useMode({ disabled, solution, value }, done) {
  const ro = !!(disabled || done || solution);
  const mark = ro && !solution && (done || value !== undefined);
  return { ro, mark };
}

export function Submit({ disabled, onClick, children = '确定' }) {
  return <button type="button" className={s.submit} disabled={disabled} onClick={onClick}>{children}</button>;
}
export function UndoBtn({ disabled, onClick }) {
  return (
    <button type="button" className={s.tool} disabled={disabled} onClick={onClick} aria-label="撤销" title="撤销">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></svg>
    </button>
  );
}

// 屏幕坐标 → SVG 用户坐标
export function svgPoint(svg, e) {
  const p = svg.createSVGPoint();
  p.x = e.clientX; p.y = e.clientY;
  const m = svg.getScreenCTM();
  return m ? p.matrixTransform(m.inverse()) : { x: 0, y: 0 };
}

export const COLORS = { acc: '#1f6f5c', accSoft: '#e6f1ed', ink: '#1d2320', mute: '#8a938e', line: '#e3e7e2', ok: '#2f855a', bad: '#c0392b' };
