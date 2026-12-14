'use client';
// 角：拖动一条边改变角的大小（0°~360°），也可以把边拉长、缩短（角不变）。
// 参数：deg(60)；show(["protractor"])，可含 "protractor"(量角器，内外两圈刻度) "type"(锐角/直角/钝角/平角/周角)。
// show 为空数组时：不显示度数，只和开始时的角比大小（虚线是开始时的边）。
import { useCallback, useRef, useState } from 'react';
import { Frame, Svg, Readout, Note, Row, Btn, Slider, Handle, useDrag, K, num, clamp } from './common';

const W = 340, H = 276, VX = 170, VY = 166, PR = 140;
const rad = d => (d * Math.PI) / 180;
const pt = (r, d) => [VX + r * Math.cos(rad(d)), VY - r * Math.sin(rad(d))];
const f1 = v => v.toFixed(1);

// 从顶点出发、角度 d 方向上能画多长（不出画布）
function reach(L, d) {
  const s = Math.sin(rad(d)), c = Math.cos(rad(d));
  let m = L;
  if (s < -1e-6) m = Math.min(m, (H - 14 - VY) / -s);
  if (s > 1e-6) m = Math.min(m, (VY - 14) / s);
  if (Math.abs(c) > 1e-6) m = Math.min(m, (c > 0 ? W - 14 - VX : VX - 14) / Math.abs(c));
  return m;
}
// 角的扇形（从 a0 逆时针到 a1）
function sector(r, a0, a1) {
  const sw = a1 - a0;
  if (sw <= 0.01) return '';
  if (sw >= 359.99) {
    const [x0, y0] = pt(r, a0), [x1, y1] = pt(r, a0 + 180);
    return `M${f1(x0)} ${f1(y0)}A${r} ${r} 0 1 0 ${f1(x1)} ${f1(y1)}A${r} ${r} 0 1 0 ${f1(x0)} ${f1(y0)}Z`;
  }
  const [x0, y0] = pt(r, a0), [x1, y1] = pt(r, a1);
  return `M${VX} ${VY}L${f1(x0)} ${f1(y0)}A${r} ${r} 0 ${sw > 180 ? 1 : 0} 0 ${f1(x1)} ${f1(y1)}Z`;
}
function typeOf(d) {
  if (d === 0) return '';
  if (d < 90) return '锐角';
  if (d === 90) return '直角';
  if (d < 180) return '钝角';
  if (d === 180) return '平角';
  if (d < 360) return '';
  return '周角';
}
const typeText = d => ({ 锐角: '锐角：比直角小', 直角: '直角', 钝角: '钝角：比直角大，比平角小', 平角: '平角：两条边成一条直线', 周角: '周角：转了一整圈' }[typeOf(d)]
  || (d === 0 ? '两条边重合' : '比平角还大'));

function Protractor() {
  const ticks = [], labs = [];
  for (let i = 0; i <= 180; i++) {
    const len = i % 10 === 0 ? 13 : i % 5 === 0 ? 9 : 5;
    const [x0, y0] = pt(PR, i), [x1, y1] = pt(PR - len, i);
    ticks.push(<line key={i} x1={f1(x0)} y1={f1(y0)} x2={f1(x1)} y2={f1(y1)} stroke={K.blue} strokeWidth={i % 10 === 0 ? 1.1 : 0.7} />);
    if (i % 10 === 0) {
      const la = i === 0 ? 3 : i === 180 ? 177 : i; // 0 和 180 的数字抬到底边上面一点
      const [ox, oy] = pt(PR - 22, la), [ix, iy] = pt(PR - 40, la);
      labs.push(<text key={'o' + i} x={f1(ox)} y={f1(oy + 3.5)} fontSize="9" fill={K.mute} textAnchor="middle">{180 - i}</text>);
      labs.push(<text key={'i' + i} x={f1(ix)} y={f1(iy + 3.5)} fontSize="9" fill={K.ink} textAnchor="middle">{i}</text>);
    }
  }
  return (
    <g>
      <path d={`M${VX - PR} ${VY}A${PR} ${PR} 0 0 1 ${VX + PR} ${VY}Z`} fill={K.blueSoft} fillOpacity="0.55" stroke={K.blue} strokeWidth="1.2" />
      <path d={`M${VX - 18} ${VY}A18 18 0 0 1 ${VX + 18} ${VY}`} fill="none" stroke={K.blue} strokeWidth="0.8" />
      <line x1={VX} x2={VX} y1={VY} y2={VY - 8} stroke={K.blue} />
      {ticks}{labs}
    </g>
  );
}

export default function Angle({ p }) {
  const q = p && typeof p === 'object' ? p : {};
  const show = Array.isArray(q.show) ? q.show : typeof q.show === 'string' ? [q.show] : ['protractor'];
  const prot = show.includes('protractor'), typ = show.includes('type');
  const d0 = clamp(Math.round(num(q.deg, 60)), 0, 360);
  const L0 = prot ? 160 : 125;
  const [deg, setDeg] = useState(d0);
  const [L1, setL1] = useState(L0);
  const [L2, setL2] = useState(L0);
  const svgRef = useRef(null);

  const onMove = useCallback((id, pt0) => {
    const dx = pt0.x - VX, dy = VY - pt0.y;
    if (id === 'a') { setL1(clamp(dx, 50, 160)); return; }
    const len = Math.hypot(dx, dy);
    if (len < 10) return;
    let raw = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (raw < 0) raw += 360;
    setDeg(prev => {
      let v = raw;
      while (v - prev > 180) v -= 360;
      while (prev - v > 180) v += 360;
      v = clamp(Math.round(v), 0, 360);
      if (!prot) for (const s of [90, 180, 360]) if (Math.abs(v - s) <= 2) v = s; // 没有量角器时，靠近直角、平角、周角吸一下
      return v;
    });
    setL2(clamp(len, 50, 160));
  }, [prot]);
  const drag = useDrag(svgRef, onMove);

  const l1 = reach(L1, 0), l2 = reach(L2, deg);
  const [ax, ay] = pt(l1, 0), [bx, by] = pt(l2, deg);
  const ar = Math.max(16, Math.min(30, l1 * 0.3, l2 * 0.3));
  const mid = deg / 2, lr = deg < 20 ? ar + 30 : ar + 16;
  const [tx, ty] = pt(lr, deg >= 360 ? 45 : mid);
  const ty0 = typeOf(deg);

  // 读数和提示
  let main, note;
  if (prot) {
    main = `${deg}°` + (typ && ty0 ? `　${ty0}` : '');
    note = deg > 0 && deg < 180 ? `从 0 那一圈读：${deg}°（另一圈对着 ${180 - deg}°，不要读错）`
      : deg === 180 ? '两条边成一条直线'
      : deg > 180 && deg < 360 ? `${deg}° = 180° + ${deg - 180}°`
      : deg === 360 ? '转了一整圈，两条边重合' : '两条边重合，拖动圆点让边张开';
  } else if (typ) {
    main = typeText(deg);
    note = '虚线是一个直角，拿它来比一比';
  } else {
    const same = deg === d0, longer = Math.round(L1) !== L0 || Math.round(L2) !== L0;
    main = same ? (longer ? '边长变了，角一样大' : '角的两条边从顶点出发') : deg > d0 ? '张口变大，角变大' : '张口变小，角变小';
    note = '虚线是开始时的角；拖圆点让边张开、合拢，或把边拉长';
  }

  return (
    <Frame>
      <Svg w={W} h={H} svgRef={svgRef}>
        {prot && <Protractor />}
        {/* 参照：开始时的边 / 直角 */}
        {!prot && !typ && deg !== d0 && (() => { const r0 = reach(L0, d0), [gx, gy] = pt(r0, d0); return <line x1={VX} y1={VY} x2={gx} y2={gy} stroke={K.mute} strokeWidth="2" strokeDasharray="6 5" />; })()}
        {!prot && typ && deg !== 90 && <line x1={VX} y1={VY} x2={VX} y2={VY - 110} stroke={K.mute} strokeWidth="1.6" strokeDasharray="6 5" />}
        {/* 角的张口 */}
        {deg === 90 ? (
          <g>
            <rect x={VX} y={VY - 18} width="18" height="18" fill={K.warmSoft} />
            <path d={`M${VX + 18} ${VY}L${VX + 18} ${VY - 18}L${VX} ${VY - 18}`} fill="none" stroke={K.warm} strokeWidth="2" />
          </g>
        ) : <path d={sector(ar, 0, deg)} fill={K.warmSoft} stroke={K.warm} strokeWidth="2" />}
        {/* 量角器上延长两条边，方便读数 */}
        {prot && l1 < PR + 6 && <line x1={ax} y1={ay} x2={VX + PR + 6} y2={VY} stroke={K.acc} strokeWidth="1.2" strokeDasharray="3 4" />}
        {prot && deg <= 180 && l2 < PR + 6 && (() => { const [ex, ey] = pt(PR + 6, deg); return <line x1={bx} y1={by} x2={ex} y2={ey} stroke={K.acc} strokeWidth="1.2" strokeDasharray="3 4" />; })()}
        <line x1={VX} y1={VY} x2={ax} y2={ay} stroke={K.ink} strokeWidth="3" strokeLinecap="round" />
        <line x1={VX} y1={VY} x2={bx} y2={by} stroke={K.acc} strokeWidth="3" strokeLinecap="round" />
        <circle cx={VX} cy={VY} r="4" fill={K.ink} />
        {prot && deg > 0 && deg <= 180 && (() => { const [rx, ry] = pt(PR - 40, deg); return <circle cx={rx} cy={ry} r="11" fill="none" stroke={K.warm} strokeWidth="1.5" />; })()}
        {prot && deg > 0 && <text x={tx} y={ty + 5} fontSize="14" fontWeight="700" fill={K.warm} textAnchor="middle">{deg}°</text>}
        {!prot && <text x={VX - 8} y={VY + 18} fontSize="13" fill={K.mute} textAnchor="end">顶点</text>}
        <Handle x={ax} y={ay} onPointerDown={drag('a')} color={K.ink} r={6} />
        <Handle x={bx} y={by} onPointerDown={drag('b')} />
      </Svg>
      <Readout>{main}</Readout>
      {note && <Note>{note}</Note>}
      <Row>
        <Btn onClick={() => setDeg(d => clamp(d - 1, 0, 360))}>{prot ? '−1°' : '小一点'}</Btn>
        <Btn onClick={() => setDeg(d => clamp(d + 1, 0, 360))}>{prot ? '+1°' : '大一点'}</Btn>
      </Row>
      {prot && <Slider label="角" value={deg} min={0} max={360} onChange={v => setDeg(clamp(Math.round(v), 0, 360))} show={v => `${v}°`} />}
    </Frame>
  );
}
