'use client';
// gas：活塞里的气体。参数 mode "T" 等温 / "p" 等压 / "V" 等容 / "Q" 绝热；p(1，×10⁵ Pa) V(2 L) T(300 K) 是初始状态。
// basic：只看气缸和分子，温度用 ℃，不画 p-V 图
// 分子速率 ∝ √T；绝热按空气 γ = 1.4。
import { useEffect, useRef, useState } from 'react';
import { K, num, clamp, fmt, Frame, Svg, Readout, Note, Row, Btn, Slider } from '../common';

const W = 340, H = 222, GAM = 1.4;
const CX = 12, CW = 112, FLOOR = 198, HV0 = 64; // 气缸；初始体积对应的高度
const GX = 172, GR = 332, GT = 24, GB = 186;     // 图的边界
const MOL = Array.from({ length: 20 }, (_, i) => {
  const a = i * 2.39996 + 0.5, v = 0.75 + 0.5 * ((i * 0.618) % 1);
  return { x: (i * 0.7549 + 0.11) % 1, y: (i * 0.5698 + 0.31) % 1, vx: Math.cos(a) * v, vy: Math.sin(a) * v };
});
// 在 0~1 之间来回弹：位置和当前方向
const bounce = u => { const m = ((u % 2) + 2) % 2; return m <= 1 ? [m, 1] : [2 - m, -1]; };

function Arrow({ x1, y1, x2, y2, c, w = 3 }) {
  const L = Math.hypot(x2 - x1, y2 - y1); if (L < 1) return null;
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L, hb = Math.min(9, L * 0.6), bx = x2 - ux * hb, by = y2 - uy * hb, hw = hb * 0.5;
  return <g><line x1={x1} y1={y1} x2={bx} y2={by} stroke={c} strokeWidth={w} /><polygon points={`${x2},${y2} ${bx - uy * hw},${by + ux * hw} ${bx + uy * hw},${by - ux * hw}`} fill={c} /></g>;
}
const NAME = { T: '等温', p: '等压', V: '等容', Q: '绝热' };
const VAR = { p: ['p', '10⁵ Pa'], V: ['V', 'L'], T: ['T', 'K'] };

export default function Gas({ p }) {
  p = p || {};
  const mode = NAME[p.mode] ? p.mode : 'T', basic = !!p.basic;
  const p0 = clamp(num(p.p, 1), 0.1, 50), V0 = clamp(num(p.V, 2), 0.1, 50), T0 = clamp(num(p.T, 300), 50, 2000);
  const [x, setX] = useState(1);        // 主变量（V 或 T）是初始值的几倍
  const [tk, setTk] = useState(1);      // 等温线的温度是初始温度的几倍
  const [g, setG] = useState(mode === 'p' ? 'VT' : mode === 'V' ? 'pT' : 'pV');
  const [run, setRun] = useState(basic);
  const [ph, setPh] = useState([0, 0]);

  // 状态（都用初始值的倍数）
  const st = (s, k = tk) => mode === 'T' ? { V: s, T: k, p: k / s } : mode === 'p' ? { V: s, T: s, p: 1 } : mode === 'V' ? { V: 1, T: s, p: s } : { V: s, T: s ** (1 - GAM), p: s ** -GAM };
  const S = st(x);
  const hGas = HV0 * S.V, top = FLOOR - hGas, spd = Math.sqrt(S.T);

  const step = useRef(null);
  step.current = dt => setPh(([a, b]) => [a + dt * spd * 62 / (CW - 10), b + dt * spd * 62 / Math.max(10, hGas - 8)]);
  useEffect(() => {
    if (!run) return undefined;
    let id, last;
    const loop = t => { if (last != null) step.current(Math.min(0.05, (t - last) / 1000)); last = t; id = requestAnimationFrame(loop); };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [run]);

  // 图
  const [yk, xk] = [g[0], g[1]];
  const big = mode === 'T' || mode === 'Q';
  const mx = { V: 2.35, T: 2.35, p: big ? 3.3 : 2.35 };
  const base = { p: p0, V: V0, T: T0 };
  const X = v => GX + ((GR - GX) * v) / mx[xk], Y = v => GB - ((GB - GT) * v) / mx[yk];
  const curve = (f, a = 0.5, b = 2) => Array.from({ length: 41 }, (_, i) => { const q = f(a + ((b - a) * i) / 40); return `${i ? 'L' : 'M'} ${X(q[xk]).toFixed(1)} ${Y(q[yk]).toFixed(1)}`; }).join(' ');
  const ext = (mode === 'p' && g === 'VT') || (mode === 'V' && g === 'pT');
  const ref = mode === 'Q' ? s => ({ V: s, T: 1, p: 1 / s }) : mode === 'T' && Math.abs(tk - 1) > 0.01 ? s => st(s, 1) : null;
  const legend = !ref ? null : mode === 'Q' ? ['实线：绝热', '虚线：等温'] : [`实线：${fmt(T0 * tk, 0)} K`, `虚线：${fmt(T0, 0)} K`];
  const ticks = k => (mx[k] > 3 ? [1, 2, 3] : [1, 2]);
  const lab = (k, m) => fmt(base[k] * m, k === 'T' ? 0 : 2);

  const up = x > 1.004, dn = x < 0.996;
  const txt = {
    T: ['温度不变，分子平均速率不变，内能不变', dn ? '内能不变；分子变密，撞壁更频繁，气体放热' : up ? '内能不变；分子变稀，撞壁变少，气体吸热' : 'pV 不变，图线是双曲线的一支'],
    p: ['压强不变，V 和 T 成正比', up ? '升温：分子撞得更重，要变稀才能保持压强' : dn ? '降温：分子撞得更轻，要变密才能保持压强' : '延长线过原点（绝对零度）'],
    V: ['体积不变，p 和 T 成正比', up ? '升温：分子更快，撞得更重更频繁；不做功' : dn ? '降温：分子更慢，撞得更轻更少；不做功' : '延长线过原点（绝对零度）'],
    Q: ['和外界没有热交换，pV 会变', dn ? '压缩：外界对气体做功，内能增大，温度升高' : up ? '膨胀：气体对外做功，内能减小，温度降低' : 'p-V 图上绝热线比等温线陡'],
  }[mode];

  const pv = fmt(p0 * S.p), Vv = fmt(V0 * S.V), Tv = fmt(T0 * S.T, 0);
  const mainIsV = mode === 'T' || mode === 'Q';
  const fl = 15 * S.p, mid = CX + CW / 2;
  const cel = `${fmt(T0 * S.T - 273, 0)} ℃`;
  const plain = mode === 'V'
    ? (up ? '分子跑得更快，撞得更猛' : dn ? '分子跑得慢了，但没有停下' : '分子一直在做无规则运动')
    : dn ? '活塞对气体做功，内能增大' : up ? '气体对活塞做功，内能减小' : '拖动体积，压缩或放开气体';
  return (
    <Frame>
      <Svg w={W} h={H} viewBox={basic ? `-102 0 ${W} ${H}` : undefined}>
        <rect x={CX} y={top} width={CW} height={hGas} fill={K.soft} />
        <path d={`M ${CX} 44 V ${FLOOR} H ${CX + CW} V 44`} fill="none" stroke={K.ink} strokeWidth={2.5} />
        {MOL.map((m, i) => {
          const [bx, sx] = bounce(m.x + m.vx * ph[0]), [by, sy] = bounce(m.y + m.vy * ph[1]);
          const cx = CX + 6 + bx * (CW - 12), cy = top + 5 + by * (hGas - 10), t = 10 * spd;
          return <g key={i}><line x1={cx} y1={cy} x2={clamp(cx - sx * m.vx * t, CX + 2, CX + CW - 2)} y2={clamp(cy - sy * m.vy * t, top + 1, FLOOR - 2)} stroke={K.acc2} strokeWidth={1.6} opacity={0.45} /><circle cx={cx} cy={cy} r={3} fill={K.acc} /></g>;
        })}
        <rect x={CX + 1.5} y={top - 9} width={CW - 3} height={9} fill={K.mute} />
        {mode === 'V' && <g fill={K.ink}><rect x={CX + 1} y={top - 15} width={10} height={6} /><rect x={CX + CW - 11} y={top - 15} width={10} height={6} /></g>}
        <Arrow x1={mid} y1={top - 9 - fl} x2={mid} y2={top - 9} c={K.warm} />
        {fl > 6 && <text x={mid + 9} y={top - 9 - fl / 2 + (fl < 14 ? 0 : 4)} fontSize="13" fill={K.warm}>压力</text>}
        <text x={mid} y={216} fontSize="14" fill={K.ink} textAnchor="middle">{basic ? cel : <>{mode === 'T' ? '导热' : mode === 'Q' ? '绝热' : ''}{mode === 'T' || mode === 'Q' ? '气缸 ' : ''}{Tv} K</>}</text>
        {!basic && <g>

        {ticks(xk).map(m => <g key={'x' + m}><line x1={X(m)} x2={X(m)} y1={GT} y2={GB} stroke={K.grid} /><text x={X(m)} y={GB + 16} fontSize="13" fill={K.mute} textAnchor="middle">{lab(xk, m)}</text></g>)}
        {ticks(yk).map(m => <g key={'y' + m}><line x1={GX} x2={GR} y1={Y(m)} y2={Y(m)} stroke={K.grid} /><text x={GX - 5} y={Y(m) + 4} fontSize="13" fill={K.mute} textAnchor="end">{lab(yk, m)}</text></g>)}
        <path d={`M ${GX} ${GT - 8} V ${GB} H ${GR + 4}`} fill="none" stroke={K.mute} strokeWidth={1.5} />
        <text x={GX - 5} y={GB + 15} fontSize="13" fill={K.mute} textAnchor="end">O</text>
        <text x={GX + 6} y={GT - 9} fontSize="13" fill={K.ink}><tspan fontStyle="italic">{VAR[yk][0]}</tspan> / {VAR[yk][1]}</text>
        <text x={GR + 4} y={GB + 32} fontSize="13" fill={K.ink} textAnchor="end"><tspan fontStyle="italic">{VAR[xk][0]}</tspan> / {VAR[xk][1]}</text>
        {ref && <path d={curve(ref)} fill="none" stroke={K.mute} strokeWidth={1.6} strokeDasharray="5 4" />}
        {ext && <line x1={X(0)} y1={Y(0)} x2={X(0.5)} y2={Y(0.5)} stroke={K.acc} strokeWidth={1.6} strokeDasharray="5 4" />}
        <path d={curve(s => st(s))} fill="none" stroke={K.acc} strokeWidth={2.6} />
        {legend && g === 'pV' && legend.map((t, i) => <text key={t} x={GR} y={GT + 14 + i * 18} fontSize="13" fill={i ? K.mute : K.acc} textAnchor="end">{t}</text>)}
        <path d={`M ${GX} ${Y(S[yk])} H ${X(S[xk])} V ${GB}`} fill="none" stroke={K.warm} strokeWidth={1.2} strokeDasharray="3 3" />
        <circle cx={X(S[xk])} cy={Y(S[yk])} r={5.5} fill={K.warm} stroke="#fff" strokeWidth={1.5} />
        </g>}
      </Svg>
      {basic && <Readout>{cel}：{up ? (mode === 'V' ? '温度升高' : '体积变大，温度降低') : dn ? (mode === 'V' ? '温度降低' : '体积变小，温度升高') : '开始'}</Readout>}
      {basic && <Note>{plain}</Note>}
      {!basic && <Readout>{fmt(p0 * S.p)}×10⁵ Pa，{Vv} L，{Tv} K</Readout>}
      {!basic && (mode !== 'T' || !(up || dn)) && <Note>{txt[0]}</Note>}
      {!basic && (mode !== 'T' || up || dn) && <Note>{txt[1]}</Note>}
      {mainIsV
        ? <Slider label={basic ? '体积' : '体积 V'} value={x} min={0.5} max={basic ? 1.5 : 2} step={0.05} onChange={setX} show={() => `${Vv} L`} />
        : <Slider label={basic ? '温度' : '温度 T'} value={x} min={basic ? 0.8 : 0.5} max={basic ? 1.6 : 2} step={basic ? 0.02 : 0.05} onChange={setX} show={() => (basic ? cel : `${Tv} K`)} />}
      {mode === 'T' && <Slider label="温度 T" value={tk} min={0.75} max={1.5} step={0.05} onChange={setTk} show={() => `${Tv} K`} />}
      <Row>
        <Btn on={run} onClick={() => setRun(r => !r)}>{run ? '暂停' : '播放'}</Btn>
        {!basic && [['pV', 'p-V'], ['pT', 'p-T'], ['VT', 'V-T']].map(([k, t]) => <Btn key={k} on={g === k} onClick={() => setG(k)}>{t}</Btn>)}
      </Row>
    </Frame>
  );
}
