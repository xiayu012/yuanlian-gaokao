'use client';
// 互动图（explore）共用的小零件。每种互动图一个文件，导出默认组件 ({ p }) => JSX，p 是内容里的参数（可能缺省）。
// 约定：
//  - 只用 SVG + React，不引外部资源；宽度跟随容器（viewBox + width 100%），在 360px 宽的手机上也要好点好拖。
//  - 拖动用 Pointer Events（手指、鼠标都行），拖动时 touch-action: none，不让页面跟着滚。
//  - 下面一行 Readout 用大号字显示当前的数和结论（例如“3 + 5 = 8”）；控件用 Slider / Btn。
//  - 不判对错，不弹窗，不出现年级字样。颜色只用 K 里的。
import { useCallback, useRef } from 'react';
import s from './explore.module.css';

export const K = { acc: '#1f6f5c', acc2: '#2e9478', soft: '#e6f1ed', ink: '#1d2320', mute: '#8a938e', line: '#e3e7e2', grid: '#eef1ef', warm: '#e0702c', warmSoft: '#fbe9dc', blue: '#2f6fb0', blueSoft: '#e3eef9', bad: '#c0392b' };
export const SERIES = [K.acc, K.warm, K.blue, '#8e44ad'];

export const num = (v, d) => (v === undefined || v === null || Number.isNaN(+v) ? d : +v);
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const round = (v, k = 2) => { const f = 10 ** k; return Math.round(v * f) / f; };
// 显示数：整数原样，小数最多两位，负号用 −
export const fmt = (v, k = 2) => { const r = round(v, k); return (r < 0 ? '−' : '') + String(Math.abs(r)); };

export function Frame({ children, h = 'auto' }) { return <div className={s.frame} style={{ minHeight: h }}>{children}</div>; }
export function Svg({ w, h, children, svgRef, ...rest }) {
  return <svg ref={svgRef} className={s.svg} viewBox={`0 0 ${w} ${h}`} width="100%" preserveAspectRatio="xMidYMid meet" {...rest}>{children}</svg>;
}
export function Readout({ children }) { return <div className={s.read}>{children}</div>; }
export function Note({ children }) { return <div className={s.note}>{children}</div>; }
export function Row({ children }) { return <div className={s.row}>{children}</div>; }
export function Btn({ on, onClick, children }) { return <button type="button" className={on ? `${s.btn} ${s.on}` : s.btn} onClick={onClick}>{children}</button>; }

// 滑块：label 可含简单文字；显示当前值
export function Slider({ label, value, min, max, step = 1, onChange, show = v => fmt(v) }) {
  return (
    <label className={s.slider}>
      <span className={s.sl}>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(+e.target.value)} />
      <span className={s.sv}>{show(value)}</span>
    </label>
  );
}

// 屏幕坐标 → SVG 坐标
export function toSvg(svg, e) {
  const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
  const m = svg.getScreenCTM(); return m ? p.matrixTransform(m.inverse()) : { x: 0, y: 0 };
}
// 拖动：在 SVG 元素上用 onPointerDown={drag(id)}；onMove(id, {x,y}) 收到 SVG 坐标
export function useDrag(svgRef, onMove) {
  const cur = useRef(null);
  const move = useCallback(e => { if (cur.current == null || !svgRef.current) return; e.preventDefault(); onMove(cur.current, toSvg(svgRef.current, e)); }, [onMove, svgRef]);
  const up = useCallback(() => { cur.current = null; window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); }, [move]);
  return id => e => {
    e.preventDefault(); cur.current = id;
    try { e.target.setPointerCapture?.(e.pointerId); } catch {}
    onMove(id, toSvg(svgRef.current, e));
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up);
  };
}
// 一个可拖的圆点（大触控区域 + 小可见点）
export function Handle({ x, y, onPointerDown, color = K.acc, r = 7, label }) {
  return (
    <g style={{ cursor: 'grab', touchAction: 'none' }} onPointerDown={onPointerDown}>
      <circle cx={x} cy={y} r={22} fill="transparent" />
      <circle cx={x} cy={y} r={r + 3} fill="#fff" stroke={color} strokeWidth={2.5} />
      <circle cx={x} cy={y} r={r - 2} fill={color} />
      {label && <text x={x + 12} y={y - 12} fontSize="15" fill={K.ink} fontWeight="600">{label}</text>}
    </g>
  );
}
// 坐标系换算：数学坐标 [x0,x1]×[y0,y1] ↔ 像素（y 向上）
export function plane(x0, x1, y0, y1, W, H, pad = 24) {
  const sx = (W - 2 * pad) / (x1 - x0), sy = (H - 2 * pad) / (y1 - y0);
  return { X: x => pad + (x - x0) * sx, Y: y => H - pad - (y - y0) * sy, ix: px => x0 + (px - pad) / sx, iy: py => y0 + (H - pad - py) / sy, sx, sy };
}
// 坐标轴和网格
export function Axes({ P, x0, x1, y0, y1, grid = true, labels = true, step = 1 }) {
  const xs = [], ys = [];
  const st = Math.max(step, Math.ceil((x1 - x0) / 14));
  for (let v = Math.ceil(x0 / st) * st; v <= x1; v += st) xs.push(v);
  const sty = Math.max(step, Math.ceil((y1 - y0) / 14));
  for (let v = Math.ceil(y0 / sty) * sty; v <= y1; v += sty) ys.push(v);
  return (
    <g>
      {grid && xs.map(v => <line key={'gx' + v} x1={P.X(v)} x2={P.X(v)} y1={P.Y(y0)} y2={P.Y(y1)} stroke={K.grid} />)}
      {grid && ys.map(v => <line key={'gy' + v} y1={P.Y(v)} y2={P.Y(v)} x1={P.X(x0)} x2={P.X(x1)} stroke={K.grid} />)}
      {y0 <= 0 && y1 >= 0 && <line x1={P.X(x0)} x2={P.X(x1)} y1={P.Y(0)} y2={P.Y(0)} stroke={K.mute} strokeWidth="1.5" />}
      {x0 <= 0 && x1 >= 0 && <line y1={P.Y(y0)} y2={P.Y(y1)} x1={P.X(0)} x2={P.X(0)} stroke={K.mute} strokeWidth="1.5" />}
      {labels && xs.filter(v => v !== 0).map(v => <text key={'lx' + v} x={P.X(v)} y={clamp(P.Y(0) + 16, 14, P.Y(y0) + 16)} fontSize="11" fill={K.mute} textAnchor="middle">{v}</text>)}
      {labels && ys.filter(v => v !== 0).map(v => <text key={'ly' + v} x={clamp(P.X(0) - 6, 12, P.X(x1))} y={P.Y(v) + 4} fontSize="11" fill={K.mute} textAnchor="end">{v}</text>)}
      {labels && x0 <= 0 && x1 >= 0 && y0 <= 0 && y1 >= 0 && <text x={P.X(0) - 5} y={P.Y(0) + 14} fontSize="11" fill={K.mute} textAnchor="end">O</text>}
    </g>
  );
}
