'use client';
// flux：磁铁插入、停在线圈里、拔出，看感应电流方向（楞次定律）。可以直接拖磁铁，也可以播放、拖“过程”。
// 参数：pole "N" / "S"（磁铁朝下的磁极）
import { useCallback, useEffect, useRef, useState } from 'react';
import { K, clamp, Frame, Svg, Readout, Note, Row, Btn, Slider, useDrag } from '../common';

const W = 340, H = 268;
const T = ({ x, y, children, c = K.ink, a = 'middle', s = 15, b = 700 }) => (
  <text x={x} y={y} fontSize={s} fill={c} fontWeight={b} textAnchor={a} stroke="#fff" strokeWidth={3.5} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>{children}</text>
);
const MX = 120, CT = 142, CB = 226, HW = 46; // 线圈：中心 x，上沿、下沿 y，半宽
const Y0 = 50, Y1 = 128, ML = 44; // 磁铁中心 y 的最高、最低位置；半长
// 磁铁中心离线圈中心的距离 → 磁通量（越近越大，最低点仍在线圈中心上方，所以一路单调增大）
const D = y => ((CT + CB) / 2 - y) / 40;
const phi = y => (1 + D(y) ** 2) ** -1.5;
const dphi = y => { const d = D(y); return (3 * d * (1 + d * d) ** -2.5) / 40; }; // dΦ/dy（y 向下）> 0
const PEAK = (() => { let m = 0; for (let i = 0; i <= 100; i++) { const s = i / 100; m = Math.max(m, dphi(Y0 + (Y1 - Y0) * ease(s)) * (Y1 - Y0) * dease(s)); } return m; })();
function ease(s) { return (1 - Math.cos(Math.PI * s)) / 2; }
function dease(s) { return (Math.PI / 2) * Math.sin(Math.PI * s); }
// 过程 s：0～1 插入，1～1.6 停，1.6～2.6 拔出
const END = 2.6;
function stage(s) {
  if (s <= 1) return { y: Y0 + (Y1 - Y0) * ease(s), v: (Y1 - Y0) * dease(s) };
  if (s <= 1.6) return { y: Y1, v: 0 };
  const q = Math.min(1, s - 1.6); return { y: Y1 - (Y1 - Y0) * ease(q), v: -(Y1 - Y0) * dease(q) };
}

const BASIC = h => (/不动/.test(h) ? '不切割磁感线，就没有感应电流' : /远/.test(h) ? '离得远，几乎切割不到磁感线' : '线圈的导线切割磁感线，产生感应电流');

export default function Flux({ p = {} }) {
  p = p && typeof p === 'object' ? p : {};
  const [pole, setPole] = useState(String(p.pole || 'N').toUpperCase() === 'S' ? 'S' : 'N');
  const [s, setS] = useState(0);
  const [free, setFree] = useState(null); // 手拖时 {y, v}
  const [fast, setFast] = useState(false);
  const [run, setRun] = useState(false);
  const svgRef = useRef(null), hold = useRef(null), idle = useRef(0);

  useEffect(() => {
    if (!run) return undefined;
    let id, last = null; const rate = fast ? 1.3 : 0.65;
    const step = ts => { if (last != null) { const dt = Math.min(0.05, (ts - last) / 1000); setS(q => Math.min(END, q + dt * rate)); } last = ts; id = requestAnimationFrame(step); };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [run, fast]);
  useEffect(() => { if (run && s >= END) setRun(false); }, [run, s]);
  useEffect(() => () => clearTimeout(idle.current), []);
  const play = () => { if (free) { setFree(null); setS(0); setRun(true); return; } if (run) { setRun(false); return; } if (s >= END) setS(0); setRun(true); };

  const onMove = useCallback((id, q) => {
    const now = performance.now(), h = hold.current;
    if (!h) return;
    if (h.off === undefined) { h.off = q.y - h.y; h.t = now; return; }
    const y = clamp(q.y - h.off, Y0, Y1), dt = Math.max(8, now - h.t) / 1000, v = 0.5 * h.v + 0.5 * ((y - h.y) / dt) * 0.8;
    h.y = y; h.t = now; h.v = v;
    setFree({ y, v });
    clearTimeout(idle.current); idle.current = setTimeout(() => { h.v = 0; setFree(f => (f ? { ...f, v: 0 } : f)); }, 130);
  }, []);
  const drag = useDrag(svgRef, onMove);

  const base = stage(s), k = fast ? 1 : 0.5, y = free ? free.y : base.y, v = free ? free.v : base.v * k;
  // i：正 = 正面电流向右 = 从上往下看逆时针 = 线圈上端是 N 极
  const raw = clamp((dphi(y) * v) / PEAK, -1.15, 1.15), mag = Math.abs(raw) < 0.03 ? 0 : raw, i = (pole === 'N' ? 1 : -1) * mag;
  const inn = v > 0, on = mag !== 0, move = Math.abs(v) > 1;
  const grab = e => { setRun(false); hold.current = { y, v: 0 }; drag('m')(e); };

  const turns = [0, 1, 2, 3, 4], ty = j => CT + 10 + j * 14, G = [268, 184], na = i * 48;
  const up = i > 0; // 线圈上端 N
  const top = pole === 'N' ? 'S' : 'N', dir = pole === 'N' ? '向下' : '向上', opp = pole === 'N' ? '向上' : '向下';
  const cN = q => (q === 'N' ? K.bad : K.blue);
  let head, n1, n2;
  if (!on) {
    head = '磁铁不动，没有感应电流'; n1 = '线圈里有磁通量，但磁通量没有变化'; n2 = '磁通量变化时，闭合线圈里才有感应电流';
    if (move) { head = '磁铁离线圈远，磁通量几乎不变'; n1 = '靠近线圈时，磁通量变化得越快，电流越大'; }
    else if (y < Y0 + 1) n1 = '拖动磁铁，或者点“播放”';
  } else {
    head = `${pole} 极${inn ? '插入' : '拔出'}：电流俯视${up ? '逆' : '顺'}时针`;
    n1 = `${dir}的磁通量${inn ? '增大' : '减小'} → 感应磁场${inn ? opp : dir}，线圈上端是 ${up ? 'N' : 'S'} 极`;
    n2 = `线圈${inn ? '排斥磁铁（来拒）' : '吸引磁铁（去留）'}；电流从 G 的 ${up ? '+' : '−'} 端流进，指针${up ? '右' : '左'}偏`;
  }
  return (
    <Frame>
      <Svg w={W} h={H} svgRef={svgRef}>
        {/* 线圈背面 */}
        <ellipse cx={MX} cy={CT} rx={HW} ry={9} fill={K.grid} stroke={K.mute} strokeWidth={1.3} />
        {turns.map(j => <path key={j} d={`M ${MX + HW} ${ty(j) - 7} Q ${MX} ${ty(j) - 16} ${MX - HW} ${ty(j)}`} fill="none" stroke={K.warm} strokeOpacity={0.35} strokeWidth={2} />)}
        {/* 磁铁 */}
        <g style={{ cursor: 'grab', touchAction: 'none' }} onPointerDown={grab}>
          <rect x={MX - 34} y={y - ML - 6} width={68} height={ML * 2 + 12} fill="transparent" />
          <rect x={MX - 16} y={y - ML} width={32} height={ML} fill={cN(top)} /><rect x={MX - 16} y={y} width={32} height={ML} fill={cN(pole)} />
          <text x={MX} y={y - 16} fontSize="18" fontWeight="700" fill="#fff" textAnchor="middle">{top}</text><text x={MX} y={y + 28} fontSize="18" fontWeight="700" fill="#fff" textAnchor="middle">{pole}</text>
        </g>
        {/* 筒身和正面导线 */}
        <path d={`M ${MX - HW} ${CT} A ${HW} 9 0 0 0 ${MX + HW} ${CT} V ${CB} A ${HW} 9 0 0 1 ${MX - HW} ${CB} Z`} fill="#fff" fillOpacity={0.72} stroke={K.mute} strokeWidth={1.3} pointerEvents="none" />
        <g pointerEvents="none">
          {turns.map(j => <g key={j}><path d={`M ${MX - HW} ${ty(j)} Q ${MX} ${ty(j) + 16} ${MX + HW} ${ty(j) + 7}`} fill="none" stroke={K.warm} strokeWidth={3} />
            {on && j % 2 === 0 && <polygon transform={`translate(${MX} ${ty(j) + 9.8}) rotate(${up ? 4 : 184})`} points="9,0 -6,-6.5 -6,6.5" fill={K.warm} />}</g>)}
          <path d={`M ${MX + HW} ${ty(0) - 7} H ${G[0]} V ${G[1] - 34}`} fill="none" stroke={K.warm} strokeWidth={2} />
          <path d={`M ${MX + HW} ${ty(4) + 7} V ${CB + 24} H ${G[0]} V ${G[1] + 34}`} fill="none" stroke={K.warm} strokeWidth={2} />
          {on && <g><polygon transform={`translate(218 ${ty(0) - 7}) rotate(${up ? 180 : 0})`} points="7,0 -5,-5.5 -5,5.5" fill={K.warm} /><polygon transform={`translate(218 ${CB + 24}) rotate(${up ? 0 : 180})`} points="7,0 -5,-5.5 -5,5.5" fill={K.warm} /></g>}
        </g>
        {/* 电流计 */}
        <circle cx={G[0]} cy={G[1]} r={34} fill="#fff" stroke={K.ink} strokeWidth={2} />
        <path d={`M ${G[0] - 22} ${G[1] - 6} A 24 24 0 0 1 ${G[0] + 22} ${G[1] - 6}`} fill="none" stroke={K.mute} strokeWidth={1.3} />
        <line x1={G[0]} x2={G[0]} y1={G[1] - 21} y2={G[1] - 16} stroke={K.ink} strokeWidth={1.4} />
        <line x1={G[0]} y1={G[1] + 10} x2={G[0] + 32 * Math.sin((na * Math.PI) / 180)} y2={G[1] + 10 - 32 * Math.cos((na * Math.PI) / 180)} stroke={K.bad} strokeWidth={2.2} strokeLinecap="round" />
        <T x={G[0]} y={G[1] + 27} s={14}>G</T>
        <T x={G[0] + 13} y={G[1] + 50} s={16} c={K.mute}>+</T><T x={G[0] + 13} y={G[1] - 38} s={16} c={K.mute}>−</T>
        {/* 线圈两端的磁极、磁铁运动方向和受力 */}
        {on && <g><T x={MX - HW - 16} y={CT + 8} s={18} c={cN(up ? 'N' : 'S')}>{up ? 'N' : 'S'}</T><T x={MX - HW - 16} y={CB + 6} s={18} c={cN(up ? 'S' : 'N')}>{up ? 'S' : 'N'}</T></g>}
        {(on || move) && (() => { const q = inn ? 1 : -1, Lv = 40 * Math.min(1.1, Math.abs(v) / ((Y1 - Y0) * 1.57)), Lf = 40 * Math.abs(mag); const A = (x, d, c, L) => L < 11 ? null : <g><line x1={x} x2={x} y1={64} y2={64 + d * (L - 9)} stroke={c} strokeWidth={3} /><polygon points={`${x},${64 + d * L} ${x - 6},${64 + d * (L - 10)} ${x + 6},${64 + d * (L - 10)}`} fill={c} /></g>; return <g>{A(62, q, K.blue, Lv)}{Lv >= 11 && <T x={44} y={69} s={14} c={K.blue}>v</T>}{A(178, -q, K.acc, Lf)}{on && Lf >= 11 && <T x={190} y={69} a="start" s={14} c={K.acc}>线圈对磁铁的力</T>}</g>; })()}
      </Svg>
      <Readout>{head}</Readout>
      {p?.basic ? <Note>{BASIC(head)}</Note> : <><Note>{n1}</Note><Note>{n2}</Note></>}
      <Slider label="过程" value={s} min={0} max={END} step={0.01} onChange={q => { setRun(false); setFree(null); setS(q); }} show={q => (q <= 0 ? '开始' : q < 1 ? '插入' : q <= 1.6 ? '停住' : q < END ? '拔出' : '结束')} />
      <Row>
        <Btn on={run} onClick={play}>{run ? '暂停' : s >= END ? '重来' : '播放'}</Btn>
        <Btn onClick={() => setPole(pole === 'N' ? 'S' : 'N')}>{pole} 极朝下</Btn>
        <Btn on={fast} onClick={() => setFast(!fast)}>{fast ? '快速' : '慢速'}</Btn>
      </Row>
    </Frame>
  );
}
