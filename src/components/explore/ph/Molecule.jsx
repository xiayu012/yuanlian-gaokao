'use client';
// molecule：两个分子之间的力 F 和分子势能 Ep 随距离 r 的变化。show 可含 "F" "E"。
// 用 12-6 势：Ep = ε(x⁻¹² − 2x⁻⁶)，F = −dEp/dr = 12ε/r₀·(x⁻¹³ − x⁻⁷)，x = r/r₀；斥力取正，无穷远处 Ep = 0。
import { useCallback, useId, useRef, useState } from 'react';
import { K, clamp, fmt, round, Frame, Svg, Readout, Note, Row, Btn, Slider, Handle, useDrag } from '../common';

const W = 340, H = 262, X0 = 34, X1 = 318, YT = 88, YB = 246, YZ = 162;
const A = 0.95, B = 2.5, RM = (13 / 7) ** (1 / 6);
const E = x => x ** -12 - 2 * x ** -6, F = x => 12 * (x ** -13 - x ** -7);
const FM = -F(RM);
const px = x => X0 + ((X1 - X0) * (x - 0.8)) / (B - 0.8), ix = v => 0.8 + ((v - X0) * (B - 0.8)) / (X1 - X0);
const yF = x => YZ - (F(x) / FM) * 36, yE = x => YZ - E(x) * 74;
const path = f => { let s = ''; for (let i = 0; i <= 260; i++) { const x = 0.82 + ((B - 0.82) * i) / 260; s += `${i ? 'L' : 'M'}${px(x).toFixed(1)} ${Math.max(-400, f(x)).toFixed(1)}`; } return s; };

function Arrow({ x1, x2, y, c }) {
  const L = Math.abs(x2 - x1); if (L < 1.5) return null;
  const u = Math.sign(x2 - x1), hb = Math.min(9, L * 0.6);
  return <g><line x1={x1} y1={y} x2={x2 - u * hb} y2={y} stroke={c} strokeWidth={3} /><polygon points={`${x2},${y} ${x2 - u * hb},${y - hb / 2} ${x2 - u * hb},${y + hb / 2}`} fill={c} /></g>;
}

export default function Molecule({ p }) {
  p = p || {};
  const raw = (Array.isArray(p.show) ? p.show : typeof p.show === 'string' ? [p.show] : ['F', 'E']).filter(k => k === 'F' || k === 'E');
  const show = raw.length ? raw : ['F', 'E'];
  const hF = show.includes('F'), hE = show.includes('E');
  const [r, setR] = useState(1.4);
  const svg = useRef(null), clip = 'mo' + useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const onMove = useCallback((id, q) => setR(clamp(round(ix(q.x), 2), A, B)), []);
  const drag = useDrag(svg, onMove);

  const f = F(r), eq = Math.abs(r - 1) < 0.005, atM = Math.abs(r - RM) < 0.006;
  const kind = eq ? '分子力为零' : f > 0 ? '表现为斥力' : r >= 2 ? '引力很弱了' : '表现为引力';
  const cx = 170, half = 30 * r, len = eq ? 0 : clamp((Math.abs(f) / FM) * 30, 0, 78), dir = f > 0 ? 1 : -1;
  const yc = 36, R = 15;
  // 引力箭头从分子中心指向对方，斥力箭头从分子中心指向外侧
  return (
    <Frame>
      <Svg w={W} h={H} svgRef={svg}>
        <defs><clipPath id={clip}><rect x={X0} y={YT} width={X1 - X0} height={YB - YT} /></clipPath></defs>
        {[-1, 1].map(s => <circle key={s} cx={cx + s * half} cy={yc} r={R} fill={K.soft} stroke={K.acc} strokeWidth={2} />)}
        {[-1, 1].map(s => <Arrow key={'a' + s} x1={cx + s * half} x2={cx + s * half + s * dir * Math.min(len, dir < 0 ? half - 2 : 78)} y={yc} c={f > 0 ? K.warm : K.blue} />)}
        <path d={`M ${cx - half} ${yc + 20} v 10 M ${cx + half} ${yc + 20} v 10 M ${cx - half} ${yc + 25} H ${cx - 9} M ${cx + 9} ${yc + 25} H ${cx + half}`} stroke={K.mute} fill="none" />
        <text x={cx} y={yc + 30} fontSize="15" fontStyle="italic" fill={K.ink} textAnchor="middle">r</text>

        <line x1={X0} x2={X0} y1={YT - 4} y2={YB} stroke={K.mute} strokeWidth={1.5} />
        <line x1={X0} x2={X1 + 4} y1={YZ} y2={YZ} stroke={K.mute} strokeWidth={1.5} />
        <text x={X0 - 6} y={YZ + 5} fontSize="13" fill={K.mute} textAnchor="end">O</text>
        <text x={X1 + 9} y={YZ + 5} fontSize="14" fontStyle="italic" fill={K.ink}>r</text>
        {hF && <text x={X0 - 6} y={YT + 10} fontSize="14" fontStyle="italic" fontWeight="600" fill={K.acc} textAnchor="end">F</text>}
        {hE && <text x={X0 - 6} y={YT + (hF ? 30 : 10)} fontSize="14" fontStyle="italic" fontWeight="600" fill={K.warm} textAnchor="end">E<tspan fontSize="10" dy="3">p</tspan></text>}
        <line x1={px(1)} x2={px(1)} y1={YZ} y2={YB - 4} stroke={K.mute} strokeDasharray="4 4" />
        <g clipPath={`url(#${clip})`} fill="none" strokeWidth={2.6}>
          {hE && <path d={path(yE)} stroke={K.warm} />}
          {hF && <path d={path(yF)} stroke={K.acc} />}
        </g>
        <text x={px(1)} y={YB + 12} fontSize="14" fill={K.ink} textAnchor="middle"><tspan fontStyle="italic">r</tspan>₀</text>
        <text x={X1 + 8} y={YB + 12} fontSize="13" fill={K.mute} textAnchor="end">
          {hF && <tspan fill={K.acc}>F&gt;0 斥力，F&lt;0 引力</tspan>}
        </text>
        <line x1={px(r)} x2={px(r)} y1={YT} y2={YB} stroke={K.blue} strokeWidth={1.3} strokeDasharray="3 3" />
        {hF && yF(r) > YT && <circle cx={px(r)} cy={yF(r)} r={5} fill={K.acc} stroke="#fff" strokeWidth={1.5} />}
        {hE && yE(r) > YT && <circle cx={px(r)} cy={yE(r)} r={5} fill={K.warm} stroke="#fff" strokeWidth={1.5} />}
        <Handle x={px(r)} y={YT - 2} r={6} color={K.blue} onPointerDown={drag('r')} />
      </Svg>
      <Readout>r = {eq ? '' : fmt(r)}{eq ? 'r₀' : ' r₀'}：{kind}{atM ? '，引力最大' : ''}</Readout>
      <Note>{eq ? (hE ? '平衡位置：F = 0，分子势能最小' : '平衡位置：引力和斥力大小相等')
        : f > 0 ? `比 r₀ 近：再靠近，分子力做负功${hE ? '，势能增大' : ''}`
          : `比 r₀ 远：再拉开，分子力做负功${hE ? '，势能增大' : ''}`}</Note>
      <Slider label="r" value={r} min={A} max={B} step={0.01} onChange={setR} show={v => `${fmt(v)} r₀`} />
      <Row>
        <Btn on={eq} onClick={() => setR(1)}>到 r₀</Btn>
        <Btn on={atM} onClick={() => setR(round(RM, 2))}>引力最大处</Btn>
        <Btn on={r === B} onClick={() => setR(B)}>拉远</Btn>
      </Row>
    </Frame>
  );
}
