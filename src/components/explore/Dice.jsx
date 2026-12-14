'use client';
// 随机事件、频率和概率、古典概型：抛硬币 / 掷骰子 / 两个骰子点数和 / 转盘 / 摸球。
// 按钮做 1、10、100 次，下方频率条（绿）和理论概率（橙线）并排对比。
import { useEffect, useMemo, useRef, useState } from 'react';
import { Frame, Svg, Readout, Note, Row, Btn, K, SERIES, num, clamp, round } from './common';

const W = 340, H = 330;
const PAL = [K.acc, K.warm, K.blue, SERIES[3], K.acc2, K.bad, K.mute, K.ink];
const LET = 'ABCDEFGHIJKL';
const MODES = ['coin', 'die', 'twodice', 'spinner', 'bag'];

const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
// 概率写法：整数权重时写成最简分数，并给出两位小数
function pText(w, sum) {
  const p = sum > 0 ? w / sum : 0;
  const d = round(p, 2);
  const exact = Math.abs(d - p) < 1e-9;
  if (Number.isInteger(w) && Number.isInteger(sum) && sum > 0) {
    const g = gcd(w, sum), a = w / g, b = sum / g;
    if (b === 1) return String(a);
    return `${a}/${b} ${exact ? '=' : '≈'} ${d}`;
  }
  return `${exact ? '' : '≈ '}${d}`;
}

function ballColor(name, i) {
  const s = String(name);
  if (s.includes('红')) return K.bad;
  if (s.includes('白')) return '#fff';
  if (s.includes('黑')) return K.ink;
  if (s.includes('蓝')) return K.blue;
  if (s.includes('绿')) return K.acc;
  if (s.includes('黄') || s.includes('橙')) return K.warm;
  if (s.includes('紫')) return SERIES[3];
  if (s.includes('灰')) return K.mute;
  return PAL[(i + 2) % PAL.length];
}

function parseSectors(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return Array(clamp(Math.round(v), 2, 12)).fill(1);
  if (Array.isArray(v)) {
    const a = v.map(x => num(x, 0)).filter(x => Number.isFinite(x) && x > 0).map(x => Math.min(x, 1000)).slice(0, 12);
    if (a.length >= 1) return a.length === 1 ? [a[0], a[0]] : a;
  }
  return [1, 1, 1, 1];
}

function parseBalls(v) {
  let pairs = [];
  if (Array.isArray(v)) {
    const m = new Map();
    for (const x of v) {
      if (Array.isArray(x) && x.length >= 2) m.set(String(x[0]), (m.get(String(x[0])) || 0) + num(x[1], 0));
      else if (typeof x === 'string' || typeof x === 'number') m.set(String(x), (m.get(String(x)) || 0) + 1);
    }
    pairs = [...m.entries()];
  } else if (v && typeof v === 'object') pairs = Object.entries(v);
  pairs = pairs.map(([k, c]) => [String(k).slice(0, 6), clamp(Math.round(num(c, 0)), 0, 20)]).filter(([, c]) => c > 0).slice(0, 8);
  return pairs.length ? pairs : [['红', 3], ['白', 2]];
}

// 结果清单：label 轴上的短名，nm 读数里的名字，sh 历史记录里的一个字，w 权重
function setup(p) {
  let mode = typeof p.mode === 'string' && MODES.includes(p.mode) ? p.mode : null;
  if (!mode) mode = p.balls ? 'bag' : p.sectors ? 'spinner' : 'die';
  let outs;
  if (mode === 'coin') outs = [{ label: '正面', nm: '正面', sh: '正', w: 1 }, { label: '反面', nm: '反面', sh: '反', w: 1 }];
  else if (mode === 'die') outs = [1, 2, 3, 4, 5, 6].map(k => ({ label: String(k), nm: `点数 ${k}`, sh: String(k), w: 1 }));
  else if (mode === 'twodice') outs = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(s => ({ label: String(s), nm: `和为 ${s}`, sh: String(s), w: 6 - Math.abs(s - 7) }));
  else if (mode === 'spinner') outs = parseSectors(p.sectors).map((w, i) => ({ label: LET[i], nm: `${LET[i]} 区`, sh: LET[i], w, color: PAL[i % PAL.length] }));
  else outs = parseBalls(p.balls).map(([k, c], i) => ({ label: k, nm: k.endsWith('球') ? k : `${k}球`, sh: k.slice(0, 1), w: c, color: ballColor(k, i) }));
  const sum = outs.reduce((s, o) => s + o.w, 0);
  return { mode, outs, sum };
}

function sample(cfg) {
  if (cfg.mode === 'twodice') {
    const a = 1 + Math.floor(Math.random() * 6), b = 1 + Math.floor(Math.random() * 6);
    return { o: a + b - 2, d: [a, b] };
  }
  let r = Math.random() * cfg.sum;
  for (let i = 0; i < cfg.outs.length; i++) { r -= cfg.outs[i].w; if (r < 0) return { o: i }; }
  return { o: cfg.outs.length - 1 };
}

const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
function DieFace({ x, y, s, v }) {
  const q = s * 0.27;
  return (
    <g>
      <rect x={x - s / 2} y={y - s / 2} width={s} height={s} rx={s * 0.18} fill="#fff" stroke={K.ink} strokeWidth="2" />
      {v ? (PIPS[v] || []).map(([a, b], i) => <circle key={i} cx={x + a * q} cy={y + b * q} r={s * 0.085} fill={v === 1 ? K.bad : K.ink} />)
        : <text x={x} y={y + s * 0.15} fontSize={s * 0.42} textAnchor="middle" fill={K.mute}>?</text>}
    </g>
  );
}

const arc = (cx, cy, r, a0, a1) => {
  // 角度从正上方顺时针，单位度
  const pt = a => [cx + r * Math.sin(a * Math.PI / 180), cy - r * Math.cos(a * Math.PI / 180)];
  if (a1 - a0 >= 359.999) return `M${cx - r},${cy} a${r},${r} 0 1,0 ${2 * r},0 a${r},${r} 0 1,0 ${-2 * r},0`;
  const [x0, y0] = pt(a0), [x1, y1] = pt(a1);
  return `M${cx},${cy} L${x0},${y0} A${r},${r} 0 ${a1 - a0 > 180 ? 1 : 0},1 ${x1},${y1} Z`;
};

export default function Dice({ p }) {
  const P = p && typeof p === 'object' ? p : {};
  const cfg = useMemo(() => setup(P), [JSON.stringify([P.mode, P.sectors, P.balls])]); // eslint-disable-line react-hooks/exhaustive-deps
  const { mode, outs, sum } = cfg;
  const n = outs.length;
  const cfgKey = mode + JSON.stringify(outs.map(o => [o.label, o.w]));

  const [counts, setCounts] = useState(() => outs.map(() => 0));
  const [last, setLast] = useState(null);
  const [hist, setHist] = useState([]);
  const [rolling, setRolling] = useState(false);
  const [face, setFace] = useState(null);
  const [ang, setAng] = useState(0);
  const [sel, setSel] = useState(mode === 'twodice' ? 5 : 0);
  const [grid, setGrid] = useState(false);
  const raf = useRef(0), timer = useRef(0), busy = useRef(false);

  const stop = () => { cancelAnimationFrame(raf.current); clearTimeout(timer.current); busy.current = false; };
  useEffect(() => stop, []);
  // 参数换了就清零
  const firstKey = useRef(cfgKey);
  useEffect(() => {
    if (firstKey.current === cfgKey) return;
    firstKey.current = cfgKey;
    stop(); setCounts(outs.map(() => 0)); setLast(null); setHist([]); setRolling(false); setAng(0); setSel(mode === 'twodice' ? 5 : 0);
  }, [cfgKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const spinTo = (a, r) => {
    let c = 0; for (let i = 0; i < r.o; i++) c += outs[i].w;
    const s0 = c / sum * 360, s1 = (c + outs[r.o].w) / sum * 360;
    const th = s0 + (0.15 + 0.7 * Math.random()) * (s1 - s0);
    return a + 720 + (((th - a) % 360) + 360) % 360;
  };
  const commit = rs => {
    setCounts(c => { const m = outs.map((_, i) => c[i] || 0); rs.forEach(r => { m[r.o] += 1; }); return m; });
    setLast(rs[rs.length - 1]);
    setHist(h => [...h, ...rs.map(r => r.o)].slice(-14));
  };
  const once = () => {
    if (busy.current) return;
    busy.current = true;
    const r = sample(cfg);
    setRolling(true);
    if (mode === 'spinner') {
      setAng(a => spinTo(a, r));
      timer.current = setTimeout(() => { commit([r]); setRolling(false); busy.current = false; }, 950);
      return;
    }
    const t0 = performance.now(); let tl = 0;
    const step = t => {
      if (t - t0 < 480) {
        if (t - tl > 70) { tl = t; setFace(sample(cfg)); }
        raf.current = requestAnimationFrame(step);
      } else { commit([r]); setRolling(false); busy.current = false; }
    };
    raf.current = requestAnimationFrame(step);
  };
  const batch = k => {
    if (busy.current) return;
    const rs = Array.from({ length: k }, () => sample(cfg));
    commit(rs);
    if (mode === 'spinner') setAng(a => spinTo(a, rs[rs.length - 1]));
  };
  const reset = () => { stop(); setRolling(false); setCounts(outs.map(() => 0)); setLast(null); setHist([]); };

  const total = outs.reduce((s, _, i) => s + (counts[i] || 0), 0);
  const disp = rolling && mode !== 'spinner' ? face : last;
  const si = clamp(sel, 0, n - 1);

  // ---------- 上半：器具 ----------
  let device = null;
  const cx = W / 2;
  if (mode === 'coin') {
    const v = disp ? disp.o : -1;
    device = (
      <g>
        <circle cx={cx} cy={68} r={50} fill={K.warmSoft} stroke={K.warm} strokeWidth="3" />
        <circle cx={cx} cy={68} r={41} fill="none" stroke={K.warm} strokeWidth="1" strokeDasharray="3 3" />
        <text x={cx} y={81} fontSize="38" fontWeight="700" textAnchor="middle" fill={v < 0 ? K.mute : K.ink}>{v < 0 ? '?' : v === 0 ? '正' : '反'}</text>
      </g>
    );
  } else if (mode === 'die') {
    device = <DieFace x={cx} y={68} s={84} v={disp ? disp.o + 1 : 0} />;
  } else if (mode === 'twodice' && !grid) {
    const d = disp && disp.d ? disp.d : null;
    device = (
      <g>
        <DieFace x={70} y={68} s={68} v={d ? d[0] : 0} />
        <text x={118} y={78} fontSize="26" textAnchor="middle" fill={K.mute}>+</text>
        <DieFace x={166} y={68} s={68} v={d ? d[1] : 0} />
        <text x={214} y={78} fontSize="26" textAnchor="middle" fill={K.mute}>=</text>
        <text x={268} y={82} fontSize="38" fontWeight="700" textAnchor="middle" fill={d ? K.acc : K.mute}>{d ? d[0] + d[1] : '?'}</text>
      </g>
    );
  } else if (mode === 'twodice' && grid) {
    const c = 19, gx = cx - 3.5 * c, gy = 6;
    const cells = [];
    for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) {
      const on = a + b - 2 === si;
      cells.push(
        <g key={a + '-' + b} onClick={() => setSel(a + b - 2)} style={{ cursor: 'pointer' }}>
          <rect x={gx + b * c} y={gy + a * c} width={c} height={c} fill={on ? K.soft : '#fff'} stroke={on ? K.acc : K.line} />
          <text x={gx + b * c + c / 2} y={gy + a * c + c / 2 + 4} fontSize="11" textAnchor="middle" fill={on ? K.acc : K.ink} fontWeight={on ? 700 : 400}>{a + b}</text>
        </g>
      );
    }
    device = (
      <g>
        {[1, 2, 3, 4, 5, 6].map(k => <text key={'r' + k} x={gx + c / 2} y={gy + k * c + c / 2 + 4} fontSize="11" textAnchor="middle" fill={K.mute}>{k}</text>)}
        {[1, 2, 3, 4, 5, 6].map(k => <text key={'c' + k} x={gx + k * c + c / 2} y={gy + c / 2 + 4} fontSize="11" textAnchor="middle" fill={K.mute}>{k}</text>)}
        {cells}
        <text x={gx + 7 * c + 8} y={gy + 3.2 * c} fontSize="12" fill={K.mute}>第一个</text>
        <text x={gx + 7 * c + 8} y={gy + 4.2 * c} fontSize="12" fill={K.mute}>骰子在左</text>
        <text x={gx + 7 * c + 8} y={gy + 5.2 * c} fontSize="12" fill={K.mute}>第二个在上</text>
      </g>
    );
  } else if (mode === 'spinner') {
    const scx = 120, scy = 70, r = 62;
    let c = 0;
    const secs = outs.map((o, i) => {
      const a0 = c / sum * 360; c += o.w; const a1 = c / sum * 360, am = (a0 + a1) / 2;
      const on = i === si;
      return (
        <g key={i} onClick={() => setSel(i)} style={{ cursor: 'pointer' }}>
          <path d={arc(scx, scy, r, a0, a1)} fill={o.color} fillOpacity={on ? 0.95 : 0.7} stroke="#fff" strokeWidth="2" />
          {a1 - a0 >= 16 && <text x={scx + r * 0.66 * Math.sin(am * Math.PI / 180)} y={scy - r * 0.66 * Math.cos(am * Math.PI / 180) + 5} fontSize="14" fontWeight="700" textAnchor="middle" fill="#fff">{o.label}</text>}
        </g>
      );
    });
    const res = !rolling && last ? outs[last.o] : null;
    device = (
      <g>
        {secs}
        <circle cx={scx} cy={scy} r={r} fill="none" stroke={K.ink} strokeWidth="1.5" />
        <g style={{ transform: `rotate(${ang}deg)`, transformOrigin: `${scx}px ${scy}px`, transition: 'transform 0.9s cubic-bezier(.2,.75,.25,1)' }}>
          <path d={`M${scx - 5},${scy} L${scx},${scy - r + 8} L${scx + 5},${scy} Z`} fill={K.ink} />
        </g>
        <circle cx={scx} cy={scy} r={7} fill="#fff" stroke={K.ink} strokeWidth="2" />
        <text x={262} y={48} fontSize="14" textAnchor="middle" fill={K.mute}>转到</text>
        <text x={262} y={92} fontSize="38" fontWeight="700" textAnchor="middle" fill={res ? res.color : K.mute}>{res ? res.label : '?'}</text>
      </g>
    );
  } else {
    // bag
    const all = []; outs.forEach((o, i) => { for (let k = 0; k < o.w; k++) all.push(i); });
    const N = all.length;
    const cols = Math.max(2, Math.ceil(Math.sqrt(N * 1.7))), rows = Math.ceil(N / cols);
    const cell = Math.min(110 / cols, 70 / rows), br = Math.min(10, cell * 0.42);
    const bx = 105, top = 66;
    const res = disp ? outs[disp.o] : null;
    device = (
      <g>
        <path d={`M${bx - 42},26 L${bx + 42},26 L${bx + 50},42 Q${bx + 88},62 ${bx + 80},112 Q${bx + 74},138 ${bx},138 Q${bx - 74},138 ${bx - 80},112 Q${bx - 88},62 ${bx - 50},42 Z`} fill={K.soft} stroke={K.acc} strokeWidth="2" />
        <line x1={bx - 46} x2={bx + 46} y1={40} y2={40} stroke={K.acc} strokeWidth="2" />
        {all.map((oi, k) => {
          const rr = Math.floor(k / cols), cc = k % cols;
          const inRow = Math.min(cols, N - rr * cols);
          const x = bx + (cc - (inRow - 1) / 2) * cell, y = top + (rr - (rows - 1) / 2) * cell + 30;
          return <circle key={k} cx={x} cy={y} r={br} fill={outs[oi].color} stroke={outs[oi].color === '#fff' ? K.mute : 'none'} strokeWidth="1.5" />;
        })}
        <text x={262} y={40} fontSize="14" textAnchor="middle" fill={K.mute}>摸到</text>
        <circle cx={262} cy={78} r={24} fill={res ? res.color : '#fff'} stroke={!res || res.color === '#fff' ? K.mute : 'none'} strokeWidth="2" strokeDasharray={res ? '' : '4 3'} />
        <text x={262} y={124} fontSize="15" fontWeight="600" textAnchor="middle" fill={res ? K.ink : K.mute}>{res ? res.nm : '?'}</text>
      </g>
    );
  }

  // ---------- 下半：频率条和概率线 ----------
  const x0 = 36, x1 = W - 6, yT = 188, yB = 298;
  const slot = (x1 - x0) / n;
  const freqs = outs.map((_, i) => (total ? (counts[i] || 0) / total : 0));
  const probs = outs.map(o => o.w / sum);
  const mx = Math.max(...probs) * 1.5, mf = Math.max(...freqs);
  const ymax = clamp(Math.ceil(Math.max(mx, mf, 0.1) * 10 - 1e-9) / 10, 0.1, 1);
  const Y = v => yB - (v / ymax) * (yB - yT);
  const tst = ymax <= 0.5 ? 0.1 : 0.2;
  const ticks = []; for (let t = 0; t <= ymax + 1e-9; t += tst) ticks.push(round(t, 2));
  const lf = n > 8 ? 11 : 13;

  const histText = hist.map(o => outs[o].sh).join(mode === 'bag' || mode === 'coin' ? '' : ' ');

  const o = outs[si];
  const cnt = counts[si] || 0;
  const pt = pText(o.w, sum);
  let ways = null;
  if (mode === 'twodice') ways = `${o.nm}：36 种等可能的结果里有 ${o.w} 种，概率 ${pText(o.w, 36)}`;
  else if (mode === 'bag') ways = `${o.nm} ${o.w} 个，一共 ${sum} 个，概率 ${pt}；每次摸后放回`;
  else if (mode === 'spinner') ways = `${o.nm}占整个转盘的 ${pt}，这就是它的概率`;

  return (
    <Frame>
      <Svg w={W} h={H}>
        {device}
        {hist.length > 0 && <text x={W / 2} y={154} fontSize="13" textAnchor="middle" fill={K.mute}>最近：{histText}</text>}
        {/* 图例 */}
        <rect x={W - 150} y={161} width={12} height={10} fill={K.acc2} />
        <text x={W - 134} y={170} fontSize="12" fill={K.mute}>频率</text>
        <line x1={W - 92} x2={W - 74} y1={166} y2={166} stroke={K.warm} strokeWidth="3" />
        <text x={W - 70} y={170} fontSize="12" fill={K.mute}>理论概率</text>
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={x0} x2={x1} y1={Y(t)} y2={Y(t)} stroke={i === 0 ? K.mute : K.grid} />
            <text x={x0 - 5} y={Y(t) + 4} fontSize="11" textAnchor="end" fill={K.mute}>{round(t, 2)}</text>
          </g>
        ))}
        {outs.map((oo, i) => {
          const xc = x0 + slot * (i + 0.5), bw = Math.min(30, slot * 0.56), on = i === si;
          return (
            <g key={i} onClick={() => setSel(i)} style={{ cursor: 'pointer' }}>
              <rect x={x0 + slot * i + 1} y={yT - 4} width={slot - 2} height={yB - yT + 26} fill={on ? K.soft : 'transparent'} rx="4" />
              <rect x={xc - bw / 2} y={Y(freqs[i])} width={bw} height={Math.max(0, yB - Y(freqs[i]))} fill={on ? K.acc : K.acc2} fillOpacity={on ? 1 : 0.75} />
              <line x1={xc - slot * 0.42} x2={xc + slot * 0.42} y1={Y(probs[i])} y2={Y(probs[i])} stroke={K.warm} strokeWidth="2.5" />
              {total > 0 && slot >= 22 && <text x={xc} y={Math.min(Y(freqs[i]), Y(probs[i])) - 4} fontSize="10" textAnchor="middle" fill={K.mute}>{counts[i] || 0}</text>}
              <text x={xc} y={yB + 16} fontSize={lf} textAnchor="middle" fill={on ? K.acc : K.ink} fontWeight={on ? 700 : 400}>{oo.label.length > 3 && slot < 50 ? oo.label.slice(0, 3) : oo.label}</text>
            </g>
          );
        })}
      </Svg>
      <Readout>{total === 0 ? '先猜一猜，再动手做' : `${o.nm}：频率 ${cnt}/${total} ${Math.abs(round(cnt / total, 2) - cnt / total) < 1e-9 ? '=' : '≈'} ${round(cnt / total, 2)}`}</Readout>
      <Note>{`理论概率 ${pt}${total ? `　共做了 ${total} 次` : ''}`}</Note>
      {ways && <Note>{ways}</Note>}
      {total >= 100 && <Note>做的次数越多，频率越接近概率</Note>}
      <Row>
        <Btn onClick={once}>做 1 次</Btn>
        <Btn onClick={() => batch(10)}>做 10 次</Btn>
        <Btn onClick={() => batch(100)}>做 100 次</Btn>
        <Btn onClick={reset}>清零</Btn>
        {mode === 'twodice' && <Btn on={grid} onClick={() => setGrid(g => !g)}>36 种结果</Btn>}
      </Row>
    </Frame>
  );
}
