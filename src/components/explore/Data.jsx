'use client';
// 平均数、中位数、众数、极差、方差、箱线图：拖动点状图上的数据点，看各个统计量怎么变。
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Frame, Svg, Readout, Note, Row, Btn, Handle, useDrag, K, SERIES, num, clamp, round, fmt } from './common';

const W = 340;
const DEF = [3, 5, 5, 7, 9];
const SHOWS = ['mean', 'median', 'mode', 'range', 'var', 'box'];
const C_MEAN = K.warm, C_MED = K.blue, C_MODE = SERIES[3];

function niceStep(x) {
  if (!(x > 0)) return 1;
  const e = Math.floor(Math.log10(x)), f = x / 10 ** e;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * 10 ** e;
}
function parseValues(v) {
  let a = v;
  if (typeof a === 'string') a = a.split(/[\s,，、;；]+/);
  if (!Array.isArray(a)) return DEF;
  a = a.map(x => num(x, NaN)).filter(x => Number.isFinite(x) && Math.abs(x) < 1e6).slice(0, 30);
  return a.length ? a : DEF;
}
function parseShow(v) {
  const a = Array.isArray(v) ? v : typeof v === 'string' ? [v] : null;
  if (!a) return ['mean', 'median', 'mode'];
  return SHOWS.filter(k => a.includes(k));
}
// 显示：精确就写 =，否则写 ≈
const eq = v => (Math.abs(round(v, 2) - v) < 1e-9 ? '= ' : '≈ ') + fmt(v);
const f6 = v => fmt(v, 6);
// 百分位数（教材做法）：i = n·p，整数取第 i 和 i+1 项平均，否则取第 ⌈i⌉ 项
function pct(sorted, q) {
  const n = sorted.length, i = n * q;
  if (Math.abs(i - Math.round(i)) < 1e-9) { const k = Math.round(i); return k >= n ? sorted[n - 1] : k <= 0 ? sorted[0] : (sorted[k - 1] + sorted[k]) / 2; }
  return sorted[Math.min(n - 1, Math.ceil(i) - 1)];
}

export default function Data({ p }) {
  const P = p && typeof p === 'object' ? p : {};
  const init = useMemo(() => parseValues(P.values), [JSON.stringify(P.values)]); // eslint-disable-line react-hooks/exhaustive-deps
  const show = parseShow(P.show);
  const has = k => show.includes(k);

  // 数轴范围、拖动步长：按初始数据定下来，拖动时不变
  const ax = useMemo(() => {
    const mn = Math.min(...init), mx = Math.max(...init);
    const allInt = init.every(v => Number.isInteger(v));
    const span = Math.max(mx - mn, allInt ? 4 : 1e-9 + Math.max(Math.abs(mx), 1) * 0.5);
    let lo = mn >= 0 && mn <= span * 1.2 ? 0 : mn - span * 0.35;
    let hi = mx + span * 0.35;
    const st = allInt ? Math.max(1, niceStep((hi - lo) / 6)) : niceStep((hi - lo) / 6);
    lo = Math.floor(lo / st - 1e-9) * st; hi = Math.ceil(hi / st + 1e-9) * st;
    if (mn >= 0 && lo < 0) lo = 0;
    const unit = allInt ? 1 : Math.min(0.1, niceStep(st / 10));
    return { lo, hi, st, unit };
  }, [init]);

  const [vals, setVals] = useState(init);
  const [act, setAct] = useState(-1);
  useEffect(() => { setVals(init); setAct(-1); }, [init]);

  const x0 = 26, x1 = W - 16;
  const X = v => x0 + (v - ax.lo) / (ax.hi - ax.lo) * (x1 - x0);
  const snap = v => clamp(round(Math.round(v / ax.unit) * ax.unit, 6), ax.lo, ax.hi);

  // 拖动：记住按下时的位置和原值，只按位移改，轻点不会改数
  const svgRef = useRef(null);
  const valsRef = useRef(vals); valsRef.current = vals;
  const start = useRef(null);
  const onMove = useCallback((id, pt) => {
    if (!start.current || start.current.id !== id) { start.current = { id, x: pt.x, v: valsRef.current[id] }; setAct(id); return; }
    const s = start.current;
    const nv = snap(s.v + (pt.x - s.x) / (x1 - x0) * (ax.hi - ax.lo));
    setVals(a => (a[id] === nv ? a : a.map((v, i) => (i === id ? nv : v))));
  }, [ax]); // eslint-disable-line react-hooks/exhaustive-deps
  const drag = useDrag(svgRef, onMove);
  const down = i => e => { start.current = null; drag(i)(e); };

  // ---------- 统计量 ----------
  const n = vals.length;
  const sorted = [...vals].sort((a, b) => a - b);
  const sum = vals.reduce((s, v) => s + v, 0);
  const mean = sum / n;
  const median = n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
  const cnt = new Map(); vals.forEach(v => cnt.set(v, (cnt.get(v) || 0) + 1));
  const top = Math.max(...cnt.values());
  const modes = [...cnt.entries()].filter(([, c]) => c === top).map(([v]) => v).sort((a, b) => a - b);
  const noMode = cnt.size > 1 && modes.length === cnt.size;
  const mn = sorted[0], mx = sorted[n - 1];
  const vr = vals.reduce((s, v) => s + (v - mean) ** 2, 0) / n;
  const q1 = pct(sorted, 0.25), q3 = pct(sorted, 0.75);

  // ---------- 布局 ----------
  const cardsY = 6, cardH = 28;
  const showTopBand = has('range') || has('mean') || has('median');
  const plotTop = showTopBand ? 72 : 46;
  // 叠点：同一个值的点往上摞
  const lvl = []; const seen = new Map();
  vals.forEach((v, i) => { const k = round(v, 6); const c = seen.get(k) || 0; lvl[i] = c; seen.set(k, c + 1); });
  const maxL = Math.max(...lvl);
  const yA = Math.max(plotTop + 40, 150) + (maxL > 4 ? Math.min(60, (maxL - 4) * 12) : 0);
  const sp = Math.min(19, (yA - 16 - plotTop) / Math.max(1, maxL));
  const dotY = i => yA - 15 - lvl[i] * sp;
  const boxY = yA + 34;
  const H = has('box') ? boxY + 50 : yA + 28;

  const ticks = []; for (let t = ax.lo; t <= ax.hi + ax.st * 1e-6; t += ax.st) ticks.push(round(t, 6));
  const cw = Math.min(36, (W - 12) / n), cfs = Math.min(15, cw * 0.48);
  const cx0 = W / 2 - cw * n / 2;
  const medIdx = n % 2 ? [(n - 1) / 2] : [n / 2 - 1, n / 2];
  const isMode = v => has('mode') && !noMode && modes.includes(v);

  // 平均数、中位数标签：一个靠左一个靠右，避免重叠
  const meanRight = mean >= median;
  const lab = (x, right, y, text, color) => {
    const goRight = right ? x + 84 <= W : x - 84 < 0;
    return <text x={goRight ? x + 5 : x - 5} y={y} fontSize="12" fontWeight="600" textAnchor={goRight ? 'start' : 'end'} fill={color}>{text}</text>;
  };

  // ---------- 读数 ----------
  const parts = [];
  if (has('mean')) parts.push(`平均数 ${eq(mean).replace('= ', '')}`);
  if (has('median')) parts.push(`中位数 ${fmt(median)}`);
  if (has('mode')) parts.push(noMode ? '众数：无' : `众数 ${modes.map(v => fmt(v)).join('、')}`);
  if (has('range')) parts.push(`极差 ${f6(mx - mn)}`);
  if (has('var')) parts.push(`方差 ${eq(vr).replace('= ', '')}`);
  if (!parts.length && has('box')) parts.push(`中位数 ${fmt(median)}`);
  if (!parts.length) parts.push(`共 ${n} 个数，和 ${f6(sum)}`);

  const notes = [];
  const list = vals.map(v => fmt(v, 6));
  const shortList = n <= 8 ? list.join(' + ') : `${list.slice(0, 3).join(' + ')} + … + ${list[n - 1]}`;
  if (has('mean')) notes.push(`(${shortList}) ÷ ${n} ${eq(mean)}`);
  if (has('median')) notes.push(n % 2 ? `从小到大排好，正中间的是 ${fmt(median)}` : `从小到大排好，中间两个 ${fmt(sorted[n / 2 - 1])} 和 ${fmt(sorted[n / 2])} 的平均数 ${eq(median)}`);
  if (has('mode')) notes.push(noMode ? '每个数出现的次数一样多，没有众数' : `${modes.map(v => fmt(v)).join('、')} 出现得最多（${top} 次）`);
  if (has('range')) notes.push(`最大 ${f6(mx)} − 最小 ${f6(mn)} = ${f6(mx - mn)}`);
  if (has('var')) {
    const ts = vals.map(v => `(${fmt(v, 6)}−${fmt(mean)})²`);
    const t = n <= 4 ? ts.join('+') : `${ts.slice(0, 2).join('+')}+…`;
    notes.push(`方差 = [${t}] ÷ ${n} ${eq(vr)}，标准差 ${eq(Math.sqrt(vr))}`);
  }
  if (has('box')) notes.push(`最小 ${f6(mn)}，下四分位 ${fmt(q1)}，中位数 ${fmt(median)}，上四分位 ${fmt(q3)}，最大 ${f6(mx)}`);
  if (has('mean') && has('median') && n >= 4 && Math.abs(mean - median) >= 0.08 * (mx - mn) && (mx > q3 + 1.5 * (q3 - q1) || mn < q1 - 1.5 * (q3 - q1))) notes.push('极端的数把平均数拉过去了，中位数几乎不动');

  const addOne = () => setVals(a => (a.length >= 30 ? a : [...a, snap(a.reduce((s, v) => s + v, 0) / a.length)]));
  const delOne = () => { setAct(-1); setVals(a => (a.length <= 1 ? a : a.slice(0, -1))); };
  const changed = vals.length !== init.length || vals.some((v, i) => v !== init[i]);

  return (
    <Frame>
      <Svg w={W} h={H} svgRef={svgRef}>
        {/* 排好序的数 */}
        {sorted.map((v, i) => {
          const med = has('median') && medIdx.includes(i), md = isMode(v);
          return (
            <g key={'c' + i}>
              <rect x={cx0 + i * cw + 1.5} y={cardsY} width={cw - 3} height={cardH} rx="6" fill={md ? '#f1e7f5' : med ? K.blueSoft : '#fff'} stroke={med ? C_MED : md ? C_MODE : K.line} strokeWidth={med ? 2 : 1.2} />
              <text x={cx0 + (i + 0.5) * cw} y={cardsY + cardH / 2 + cfs * 0.36} fontSize={cfs} textAnchor="middle" fill={K.ink} fontWeight={med || md ? 700 : 400}>{fmt(v)}</text>
            </g>
          );
        })}
        {/* 极差 */}
        {has('range') && (
          <g>
            <line x1={X(mn)} x2={X(mx)} y1={58} y2={58} stroke={K.ink} strokeWidth="1.5" />
            <line x1={X(mn)} x2={X(mn)} y1={53} y2={64} stroke={K.ink} strokeWidth="1.5" />
            <line x1={X(mx)} x2={X(mx)} y1={53} y2={64} stroke={K.ink} strokeWidth="1.5" />
            <text x={(X(mn) + X(mx)) / 2} y={52} fontSize="12" textAnchor="middle" fill={K.ink}>极差 {f6(mx - mn)}</text>
          </g>
        )}
        {/* 方差：每个数到平均数的距离 */}
        {has('var') && vals.map((v, i) => <line key={'d' + i} x1={X(mean)} x2={X(v)} y1={dotY(i)} y2={dotY(i)} stroke={C_MEAN} strokeWidth="2" strokeOpacity="0.55" />)}
        {/* 平均数、中位数竖线 */}
        {has('median') && (
          <g>
            <line x1={X(median)} x2={X(median)} y1={plotTop - 4} y2={yA} stroke={C_MED} strokeWidth="2" strokeDasharray="5 4" />
            {lab(X(median), !meanRight, plotTop + 8, `中位数 ${fmt(median)}`, C_MED)}
          </g>
        )}
        {has('mean') && (
          <g>
            <line x1={X(mean)} x2={X(mean)} y1={plotTop - 4} y2={yA} stroke={C_MEAN} strokeWidth="2.5" />
            {lab(X(mean), meanRight || !has('median'), plotTop + 8, `平均数 ${fmt(mean)}`, C_MEAN)}
          </g>
        )}
        {/* 数轴 */}
        <line x1={x0 - 8} x2={x1 + 8} y1={yA} y2={yA} stroke={K.mute} strokeWidth="1.5" />
        {ticks.map(t => (
          <g key={'t' + t}>
            <line x1={X(t)} x2={X(t)} y1={yA} y2={yA + 5} stroke={K.mute} />
            <text x={X(t)} y={yA + 18} fontSize="11" textAnchor="middle" fill={K.mute}>{fmt(t, 6)}</text>
          </g>
        ))}
        {/* 箱线图 */}
        {has('box') && (
          <g>
            <line x1={X(mn)} x2={X(q1)} y1={boxY + 12} y2={boxY + 12} stroke={K.ink} strokeWidth="1.5" />
            <line x1={X(q3)} x2={X(mx)} y1={boxY + 12} y2={boxY + 12} stroke={K.ink} strokeWidth="1.5" />
            <line x1={X(mn)} x2={X(mn)} y1={boxY + 4} y2={boxY + 20} stroke={K.ink} strokeWidth="1.5" />
            <line x1={X(mx)} x2={X(mx)} y1={boxY + 4} y2={boxY + 20} stroke={K.ink} strokeWidth="1.5" />
            <rect x={X(q1)} y={boxY} width={Math.max(1, X(q3) - X(q1))} height={24} fill={K.blueSoft} stroke={K.ink} strokeWidth="1.5" />
            <line x1={X(median)} x2={X(median)} y1={boxY} y2={boxY + 24} stroke={C_MED} strokeWidth="3" />
            {(() => { let px = -99; return [[mn, '最小'], [q1, 'Q1'], [median, '中'], [q3, 'Q3'], [mx, '最大']].map(([v, t], i) => {
              if (X(v) - px < 24) return null; px = X(v);
              return <text key={i} x={X(v)} y={boxY + 40} fontSize="11" textAnchor="middle" fill={i === 2 ? C_MED : K.mute}>{t}</text>;
            }); })()}
          </g>
        )}
        {/* 数据点（最后画，在最上层） */}
        {vals.map((v, i) => (
          <Handle key={'h' + i} x={X(v)} y={dotY(i)} r={7} color={isMode(v) ? C_MODE : i === act ? K.acc : K.acc2} onPointerDown={down(i)} />
        ))}
      </Svg>
      <Readout>{parts.join('　')}</Readout>
      {notes.map((t, i) => <Note key={i}>{t}</Note>)}
      <Row>
        <Btn onClick={addOne}>加一个数</Btn>
        <Btn onClick={delOne}>去掉一个</Btn>
        {changed && <Btn onClick={() => { setAct(-1); setVals(init); }}>还原</Btn>}
      </Row>
    </Frame>
  );
}
