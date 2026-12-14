'use client';
// 互动图登记表：kind → 组件（按需加载，不拖慢首屏）。kind "svg" 是内容里直接给的静态图。
import dynamic from 'next/dynamic';
import { Component } from 'react';

const L = () => <div style={{ minHeight: 220 }} />;
const d = f => dynamic(f, { ssr: false, loading: L });
export const EXPLORES = {
  tenframe: d(() => import('./Tenframe')), blocks: d(() => import('./Blocks')), clock: d(() => import('./Clock')), share: d(() => import('./Share')),
  numline: d(() => import('./Numline')), fraction: d(() => import('./Fraction')), percent: d(() => import('./Percent')), array: d(() => import('./ArrayModel')),
  angle: d(() => import('./Angle')), area: d(() => import('./Area')), box: d(() => import('./Box')), circle: d(() => import('./Circle')),
  solid: d(() => import('./Solid')), cubes: d(() => import('./Cubes')), polygon: d(() => import('./Polygon')), transform: d(() => import('./Transform')),
  graph: d(() => import('./Graph')), unitcircle: d(() => import('./UnitCircle')), conic: d(() => import('./Conic')), seq: d(() => import('./Seq')),
  triangle: d(() => import('./Triangle')), vectors: d(() => import('./Vectors')), coord: d(() => import('./Coord')), balance: d(() => import('./Balance')),
  dice: d(() => import('./Dice')), data: d(() => import('./Data')), bars: d(() => import('./Bars')),
};

// 一张图出错不能拖垮整页：出错就不显示这张图
class Guard extends Component {
  constructor(p) { super(p); this.state = { bad: false }; }
  static getDerivedStateFromError() { return { bad: true }; }
  componentDidCatch(e) { try { console.warn('explore', e); } catch {} }
  render() { return this.state.bad ? null : this.props.children; }
}

export default function Explore({ e }) {
  if (!e || !e.kind) return null;
  if (e.kind === 'svg') return e.svg ? <div className="diagram big" dangerouslySetInnerHTML={{ __html: e.svg }} /> : null;
  const C = EXPLORES[e.kind];
  if (!C) return null;
  const { kind, ...p } = e;
  return <Guard><div className="explore"><C p={p} /></div></Guard>;
}
