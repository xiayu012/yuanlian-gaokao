'use client';
// wave：机械波。mode："travel" 波的传播（波形图 + P 点振动图像）；"add" 两个脉冲相遇叠加；"interfere" 水波干涉俯视图。
// 参数：A(2 cm) lam(4 m) T(2 s) dir(1 向右，-1 向左) show(["point"])
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { K, num, clamp, fmt, Frame, Svg, Readout, Note, Row, Btn, Slider, Handle, useDrag } from '../common';

const W = 340, PI2 = 2 * Math.PI;
const halo = { paintOrder: 'stroke', stroke: '#fff', strokeWidth: 4, strokeLinejoin: 'round' };

function Arrow({ x1, y1, x2, y2, color, w = 2.4, head = 9 }) {
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy);
  if (L < 2) return null;
  const ux = dx / L, uy = dy / L, hb = Math.min(head, L * 0.6), bx = x2 - ux * hb, by = y2 - uy * hb, hw = hb * 0.45;
  return (
    <g>
      <line x1={x1} y1={y1} x2={bx} y2={by} stroke={color} strokeWidth={w} />
      <polygon points={`${x2},${y2} ${bx - uy * hw},${by + ux * hw} ${bx + uy * hw},${by - ux * hw}`} fill={color} />
    </g>
  );
}

// 播放：t 从 0 到 end；dur 是放完一遍的秒数；loop 时循环
function usePlay(end, dur, loop) {
  const [t, setT] = useState(0);
  const [run, setRun] = useState(false);
  useEffect(() => {
    if (!run) return undefined;
    let id = 0, last = null;
    const step = now => {
      const dt = last == null ? 0 : Math.min(0.1, (now - last) / 1000); last = now;
      setT(o => { const n = o + (dt * end) / dur; return loop ? n % end : Math.min(end, n); });
      id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [run, end, dur, loop]);
  const over = !loop && t >= end;
  useEffect(() => { if (run && over) setRun(false); }, [run, over]);
  const toggle = () => { if (!run && over) setT(0); setRun(r => !r); };
  return { t, run, seek: v => { setRun(false); setT(v); }, toggle, name: run ? '暂停' : over ? '重来' : '播放' };
}
function PlayBar({ play, end, unit = 's' }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <Btn on={play.run} onClick={play.toggle}>{play.name}</Btn>
      <div style={{ flex: 1, minWidth: 0 }}><Slider label="t" value={play.t} min={0} max={end} step={end / 80} onChange={play.seek} show={v => `${fmt(v)} ${unit}`} /></div>
    </div>
  );
}
const curve = (f, a, b, X, Y, n = 160) => {
  let d = '';
  for (let i = 0; i <= n; i++) { const u = a + ((b - a) * i) / n; d += `${i ? 'L' : 'M'}${X(u).toFixed(1)} ${Y(f(u)).toFixed(1)}`; }
  return d;
};

// 一幅坐标图：刻度写在图框下沿，不压曲线
function Plot({ y, amp, span, A, unitX, title, children }) {
  const X = u => 40 + (u / span) * 266, half = amp + 8;
  return (
    <g>
      {[0, 1, 2, 3, 4].map(i => <line key={i} x1={X((span * i) / 4)} x2={X((span * i) / 4)} y1={y - half} y2={y + half} stroke={i ? K.line : K.mute} strokeWidth={i ? 1 : 1.5} />)}
      <line x1={40} x2={322} y1={y} y2={y} stroke={K.mute} strokeWidth={1.5} />
      {[1, -1].map(s => <line key={s} x1={40} x2={306} y1={y - s * amp} y2={y - s * amp} stroke={K.grid} />)}
      {[1, 0, -1].map(s => <text key={s} x={s ? 36 : 32} y={y - s * amp + 5} fontSize="13" fill={K.mute} textAnchor="end">{s ? fmt(s * A) : '0'}</text>)}
      {[1, 2, 3, 4].map(i => <text key={i} x={X((span * i) / 4)} y={y + half + 14} fontSize="13" fill={K.mute} textAnchor="middle">{fmt((span * i) / 4)}</text>)}
      <text x={340} y={y - 7} fontSize="13" fill={K.mute} textAnchor="end">{unitX}</text>
      <text x={40} y={y - half - 5} fontSize="13" fill={K.mute} textAnchor="middle">y/cm</text>
      <text x={306} y={y - half - 5} fontSize="13" fill={K.ink} textAnchor="end">{title}</text>
      {children}
    </g>
  );
}

function Travel({ A, lam, T, dir0, point }) {
  const [dir, setDir] = useState(dir0);
  const [xp, setXp] = useState(lam);
  const play = usePlay(2 * T, 8, false);
  const svgRef = useRef(null);
  const onMove = useCallback((id, s) => setXp(clamp(Math.round(((s.x - 40) / 266) * 16), 0, 16) * (lam / 8)), [lam]);
  const drag = useDrag(svgRef, onMove);
  const t = play.t, amp = 37, y1 = 66, y2 = 190;
  const y = (x, tt) => A * Math.sin(PI2 * (x / lam - (dir * tt) / T));
  const X = u => 40 + (u / (2 * lam)) * 266, Xt = u => 40 + (u / (2 * T)) * 266;
  const Y = c => v => c - (v / A) * amp;
  const yp = y(xp, t), vp = -dir * Math.cos(PI2 * (xp / lam - (dir * t) / T)); // vp：以最大振动速度为 1
  const v = lam / T, still = Math.abs(vp) < 0.02;
  const act = still ? (yp > 0 ? '在波峰，速度为 0' : '在波谷，速度为 0') : vp > 0 ? '正向上运动' : '正向下运动';
  return (
    <Frame>
      <Svg w={W} h={point ? 254 : 130} svgRef={svgRef}>
        <Plot y={y1} amp={amp} span={2 * lam} A={A} unitX="x/m" title="波形图">
          <Arrow x1={dir > 0 ? 96 : 146} x2={dir > 0 ? 146 : 96} y1={13} y2={13} color={K.warm} />
          <text x={86} y={18} fontSize="14" fontStyle="italic" fontWeight="600" fill={K.warm} textAnchor="end">v</text>
          <path d={curve(x => y(x, 0), 0, 2 * lam, X, Y(y1))} fill="none" stroke={K.mute} strokeWidth={1.5} strokeDasharray="4 4" opacity={0.7} />
          <path d={curve(x => y(x, t), 0, 2 * lam, X, Y(y1))} fill="none" stroke={K.acc} strokeWidth={3} />
        </Plot>
        {point && (
          <Plot y={y2} amp={amp} span={2 * T} A={A} unitX="t/s" title="P 点的振动图像">
            <path d={curve(u => y(xp, u), 0, 2 * T, Xt, Y(y2))} fill="none" stroke={K.blue} strokeWidth={1.6} opacity={0.45} />
            {t > 0 && <path d={curve(u => y(xp, u), 0, t, Xt, Y(y2))} fill="none" stroke={K.blue} strokeWidth={3} />}
            <circle cx={Xt(t)} cy={Y(y2)(yp)} r={5.5} fill={K.blue} stroke="#fff" strokeWidth={1.5} />
          </Plot>
        )}
        {point && (
          <g>
            <line x1={X(xp)} x2={X(xp)} y1={y1 - amp} y2={y1 + amp} stroke={K.blue} strokeWidth={1.2} strokeDasharray="3 3" />
            {!still && <Arrow x1={X(xp)} y1={Y(y1)(yp)} x2={X(xp)} y2={Y(y1)(yp) - vp * 32} color={K.warm} />}
            <Handle x={X(xp)} y={Y(y1)(yp)} color={K.blue} r={5} onPointerDown={drag('p')} />
            <text x={X(xp) + (xp > 1.9 * lam ? -14 : 14)} y={Y(y1)(yp) + 5} fontSize="15" fontWeight="600" fill={K.blue} textAnchor={xp > 1.9 * lam ? 'end' : 'start'} style={halo}>P</text>
          </g>
        )}
      </Svg>
      <Readout>{point ? `P：y = ${fmt(yp)} cm，${act}` : `经过 ${fmt(t)} s，波形向${dir > 0 ? '右' : '左'}平移 ${fmt(v * t)} m`}</Readout>
      <Note>{point ? `波形已向${dir > 0 ? '右' : '左'}平移 vt = ${fmt(v * t)} m，P 只上下振动` : `v = λ/T = ${fmt(lam)}/${fmt(T)} = ${fmt(v)} m/s，虚线是 t = 0 时的波形`}</Note>
      <PlayBar play={play} end={2 * T} />
      <Row>
        <Btn on={dir > 0} onClick={() => setDir(1)}>波向右传</Btn>
        <Btn on={dir < 0} onClick={() => setDir(-1)}>波向左传</Btn>
      </Row>
    </Frame>
  );
}

function Add({ A, lam, T }) {
  const [opp, setOpp] = useState(false);
  const play = usePlay(2 * T, 7, false);
  const t = play.t, v = lam / T, L = 3 * lam, mid = 1.5 * lam, c = 98, k = 36;
  const hump = u => (Math.abs(u) < lam / 4 ? Math.cos((PI2 * u) / lam) : 0);
  const c1 = lam / 2 + v * t, c2 = 2.5 * lam - v * t, s2 = opp ? -1 : 1;
  const f1 = x => A * hump(x - c1), f2 = x => s2 * A * hump(x - c2), f = x => f1(x) + f2(x);
  const X = u => 34 + (u / L) * 292, Y = q => c - (q / A) * k;
  const a = f1(mid), b = f2(mid), meet = Math.abs(c1 - c2) < lam / 2 - 1e-9, met = c1 > c2 && !meet;
  const same = Math.abs(c1 - c2) < lam * 0.02;
  return (
    <Frame>
      <Svg w={W} h={192}>
        {[2, 1, -1, -2].map(i => <g key={i}><line x1={34} x2={326} y1={Y(i * A)} y2={Y(i * A)} stroke={K.grid} /><text x={29} y={Y(i * A) + 5} fontSize="13" fill={K.mute} textAnchor="end">{fmt(i * A)}</text></g>)}
        <line x1={34} x2={330} y1={c} y2={c} stroke={K.mute} strokeWidth={1.5} />
        <line x1={34} x2={34} y1={18} y2={180} stroke={K.mute} strokeWidth={1.5} />
        <text x={34} y={12} fontSize="13" fill={K.mute} textAnchor="middle">y/cm</text>
        <line x1={X(mid)} x2={X(mid)} y1={20} y2={176} stroke={K.mute} strokeWidth={1} strokeDasharray="3 4" />
        <text x={X(mid)} y={190} fontSize="13" fill={K.mute} textAnchor="middle">中点 M</text>
        <path d={curve(f, 0, L, X, Y, 360)} fill="none" stroke={K.warm} strokeWidth={4} strokeLinejoin="round" />
        <path d={curve(f1, 0, L, X, Y, 360)} fill="none" stroke={K.acc} strokeWidth={1.8} strokeDasharray="5 4" />
        <path d={curve(f2, 0, L, X, Y, 360)} fill="none" stroke={K.blue} strokeWidth={1.8} strokeDasharray="5 4" />
        {!meet && <Arrow x1={X(c1) - 14} x2={X(c1) + 14} y1={Y(1.4 * A)} y2={Y(1.4 * A)} color={K.acc} />}
        {!meet && <Arrow x1={X(c2) + 14} x2={X(c2) - 14} y1={Y(1.4 * s2 * A)} y2={Y(1.4 * s2 * A)} color={K.blue} />}
        <circle cx={X(mid)} cy={Y(a + b)} r={5.5} fill={K.warm} stroke="#fff" strokeWidth={1.5} />
      </Svg>
      <Readout>{`M 点位移：${fmt(a)} ${b < -1e-9 ? '−' : '+'} ${fmt(Math.abs(b))} = ${fmt(a + b)} cm`}</Readout>
      <Note>{same && opp ? '此刻位移处处为 0，但质点仍有速度，波没有消失' : meet ? '重叠处，位移等于两列波位移的矢量和' : met ? '相遇后各自保持原来的波形继续传播' : '两列波相向传播，还没有相遇'}</Note>
      <PlayBar play={play} end={2 * T} />
      <Row>
        <Btn on={!opp} onClick={() => setOpp(false)}>波峰遇波峰</Btn>
        <Btn on={opp} onClick={() => setOpp(true)}>波峰遇波谷</Btn>
      </Row>
    </Frame>
  );
}

const LP = 32, SY = 184, IH = 222; // 一个波长画 32 像素
function hyper(n, c) { // Δr = nλ 的线（n>0：右支，S₁ 更远）；c 是半间距（像素）
  const a = (Math.abs(n) * LP) / 2;
  if (a >= c - 1e-6) return null;
  const b = Math.sqrt(c * c - a * a), s = Math.sign(n) || 1;
  const pts = [];
  for (let i = -30; i <= 30; i++) { const y = i * 8; pts.push([170 + s * a * Math.sqrt(1 + (y / b) ** 2), SY + y]); }
  return pts;
}
function Interfere({ A, T, lam }) {
  const [gap, setGap] = useState(3);
  const [lines, setLines] = useState(true);
  const [pos, setPos] = useState(() => { const c = 1.5 * LP, a = LP / 2, b = Math.sqrt(c * c - a * a), y = 104; return [170 + a * Math.sqrt(1 + (y / b) ** 2), SY - y]; });
  const play = usePlay(T, 2.4, true);
  const svgRef = useRef(null);
  const clip = 'wi' + useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const c = (gap * LP) / 2, S = [[170 - c, SY], [170 + c, SY]];
  const onMove = useCallback((id, s) => setPos([clamp(s.x, 14, W - 14), clamp(s.y, 14, IH - 14)]), []);
  const drag = useDrag(svgRef, onMove);
  const r1 = Math.hypot(pos[0] - S[0][0], pos[1] - SY) / LP, r2 = Math.hypot(pos[0] - S[1][0], pos[1] - SY) / LP;
  const raw = r1 - r2, half = Math.round(raw * 2) / 2, near = Math.abs(raw - half) < 0.05, dr = near ? half : raw;
  const strong = near && Number.isInteger(half), weak = near && !strong;
  const ph = play.t / T, yP = A * (Math.cos(PI2 * (ph - r1)) + Math.cos(PI2 * (ph - r2)));
  const am = 2 * A * Math.abs(Math.cos(Math.PI * dr));
  const rings = [];
  S.forEach((q, i) => { for (let n = 0; n < 12; n++) { rings.push([q, (n + ph) * LP, 0, `${i}c${n}`]); rings.push([q, (n + ((ph + 0.5) % 1)) * LP, 1, `${i}t${n}`]); } });
  const N = Math.ceil(gap);
  const ord = []; for (let n = -N; n <= N; n++) { ord.push(n); if (n < N) ord.push(n + 0.5); }
  return (
    <Frame>
      <Svg w={W} h={IH} svgRef={svgRef}>
        <defs><clipPath id={clip}><rect x={0} y={0} width={W} height={IH} rx={10} /></clipPath></defs>
        <g clipPath={`url(#${clip})`} pointerEvents="none">
          <rect width={W} height={IH} fill={K.blueSoft} opacity={0.45} />
          {rings.map(([q, r, tr, key]) => r > 1 && r < 300 && <circle key={key} cx={q[0]} cy={q[1]} r={r} fill="none" stroke={K.blue} strokeWidth={tr ? 1 : 1.5} strokeDasharray={tr ? '3 4' : undefined} opacity={tr ? 0.4 : 0.6} />)}
          {lines && ord.map(n => {
            const h = hyper(n, c); if (!h) return null;
            const st = Number.isInteger(n);
            return <polyline key={n} points={h.map(q => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(' ')} fill="none" stroke={st ? K.acc : K.warm} strokeWidth={st ? 3 : 2} strokeDasharray={st ? undefined : '7 5'} opacity={0.75} />;
          })}
          {S.map((q, i) => <line key={i} x1={q[0]} y1={q[1]} x2={pos[0]} y2={pos[1]} stroke={K.ink} strokeWidth={1.6} />)}
          {S.map((q, i) => <g key={i}><circle cx={q[0]} cy={q[1]} r={5} fill={K.ink} /><text x={q[0]} y={q[1] + 23} fontSize="15" fontWeight="600" fill={K.ink} textAnchor="middle" style={halo}>{i ? 'S₂' : 'S₁'}</text></g>)}
        </g>
        <Handle x={pos[0]} y={pos[1]} color={strong ? K.acc : weak ? K.warm : K.ink} r={6} onPointerDown={drag('p')} />
        <text x={pos[0] + (pos[0] > 300 ? -14 : 14)} y={pos[1] + 5} fontSize="15" fontWeight="600" fill={K.ink} textAnchor={pos[0] > 300 ? 'end' : 'start'} style={halo} pointerEvents="none">P</text>
      </Svg>
      <Readout>{`路程差 ${fmt(Math.abs(dr))}λ：${strong ? '振动加强' : weak ? '振动减弱' : '介于两者之间'}`}</Readout>
      <Note>{`P 的振幅 ${fmt(am)} cm，此刻位移 ${fmt(yP)} cm（λ = ${fmt(lam)} m）`}</Note>
      <Note>实圆波峰，虚圆波谷；绿线加强，橙虚线减弱</Note>
      <PlayBar play={play} end={T} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Btn on={lines} onClick={() => setLines(!lines)}>加强减弱线</Btn>
        <div style={{ flex: 1, minWidth: 0 }}><Slider label="间距" value={gap} min={1} max={5} step={0.5} onChange={setGap} show={v => `${fmt(v)}λ`} /></div>
      </div>
    </Frame>
  );
}

export default function Wave({ p }) {
  const q = p && typeof p === 'object' ? p : {};
  const A = clamp(Math.abs(num(q.A, 2)) || 2, 0.01, 1000), lam = clamp(Math.abs(num(q.lam, 4)) || 4, 0.01, 10000), T = clamp(Math.abs(num(q.T, 2)) || 2, 0.02, 1000);
  const show = Array.isArray(q.show) ? q.show : typeof q.show === 'string' ? [q.show] : ['point'];
  if (q.mode === 'add') return <Add A={A} lam={lam} T={T} />;
  if (q.mode === 'interfere') return <Interfere A={A} lam={lam} T={T} />;
  return <Travel A={A} lam={lam} T={T} dir0={num(q.dir, 1) < 0 ? -1 : 1} point={show.includes('point')} />;
}
