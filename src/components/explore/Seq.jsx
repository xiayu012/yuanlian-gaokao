'use client';
// 数列（kind: seq）：等差、等比数列，求和（倒序相加、错位相减）
// 参数：type "arith"/"geo"，a1 (2)，d (3)，q (2)，n (8)，show：可含 "sum" "pair"(首尾配对)
// 学生可以：拖滑块改首项、公差/公比、项数；点某一项看它的通项算式；
// sum 时按“倒序相加”（等差）或“错位相减”（等比）看求和公式怎么来的。
import { useState } from 'react';
import { Frame, Svg, Readout, Note, Row, Btn, Slider, K, num, clamp, fmt } from './common';

const W = 360;
const SUB = '₀₁₂₃₄₅₆₇₈₉', SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const sub = k => String(k).split('').map(c => SUB[+c] ?? c).join('');
const sup = k => String(k).split('').map(c => (c === '-' ? '⁻' : SUP[+c] ?? c)).join('');
const r6 = v => Math.round(v * 1e6) / 1e6;
// 数值显示：很小的数保留两位有效数字
const fv = v => { v = r6(v); if (v !== 0 && Math.abs(v) < 0.01) return (v < 0 ? '−' : '') + String(+Math.abs(v).toPrecision(2)); return fmt(v); };
const par = v => (v < 0 ? '(' + fv(v) + ')' : fv(v)); // 负数加括号
function niceStep(span, target) {
  const raw = Math.abs(span) / target;
  if (!(raw > 0) || !Number.isFinite(raw)) return 1;
  const p = 10 ** Math.floor(Math.log10(raw)), m = raw / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
}
const stepOf = v => (Number.isInteger(v) ? 1 : Number.isInteger(v * 2) ? 0.5 : 0.1);

export default function Seq({ p }) {
  p = p && typeof p === 'object' ? p : {};
  const geo = p.type === 'geo';
  const show = (Array.isArray(p.show) ? p.show : typeof p.show === 'string' ? [p.show] : []).map(String);
  const hasSum = show.includes('sum'), hasPair = show.includes('pair');
  const nMax = geo ? 15 : 20;
  const a10 = clamp(num(p.a1, 2), -1000, 1000), d0 = clamp(num(p.d, 3), -1000, 1000);
  let q0 = clamp(num(p.q, 2), -10, 10); if (q0 === 0) q0 = 2;
  const n0 = clamp(Math.round(num(p.n, 8)), 1, nMax);

  const [a1, setA1] = useState(a10);
  const [d, setD] = useState(d0);
  const [q, setQ] = useState(q0);
  const [n, setN] = useState(n0);
  const [sel, setSel] = useState(null); // 点选的第几项（null = 最后一项）
  const [rev, setRev] = useState(false); // 倒序相加 / 错位相减 是否展开

  const term = k => (geo ? a1 * q ** (k - 1) : a1 + (k - 1) * d);
  const ks = Array.from({ length: n }, (_, i) => i + 1);
  const vals = ks.map(term);
  const S = vals.reduce((s, v) => s + v, 0);
  const kSel = clamp(sel ?? n, 1, n);

  // y 范围：包含 0、各项；等差求和时也包含倒序叠上去的高度，免得一按按钮就缩放
  const ext = [0, ...vals];
  if (hasSum && !geo) vals.forEach((v, i) => ext.push(v + vals[n - 1 - i]));
  let yLo = Math.min(...ext), yHi = Math.max(...ext);
  if (yHi - yLo < 1e-9) { yHi += 1; yLo -= yLo < 0 ? 1 : 0; }
  const yst = niceStep(yHi - yLo, 5);
  yLo = Math.floor(yLo / yst + 1e-9) * yst; yHi = Math.ceil(yHi / yst - 1e-9) * yst;
  if (yHi === yLo) yHi += yst;
  // 给最高、最低那一项的数字留出地方
  if ((yHi - Math.max(...ext)) / (yHi - yLo) < 0.1) yHi += yst;
  if (Math.min(...ext) < 0 && (Math.min(...ext) - yLo) / (yHi - yLo) < 0.1) yLo -= yst;
  const yTicks = [];
  for (let v = yLo; v <= yHi + yst * 1e-6; v += yst) yTicks.push(r6(v));
  const labLen = Math.max(...yTicks.map(v => fv(v).length));

  const L = Math.round(12 + 6.3 * labLen), R = W - 10, T = 22;
  const chartH = 220, B = T + chartH;
  const arcH = hasPair && n >= 2 ? Math.min(70, 14 + n * 5) : 0;
  const H = B + 24 + arcH;
  const colW = (R - L) / n;
  const X = k => L + (k - 0.5) * colW;
  const Y = v => T + ((yHi - v) / (yHi - yLo)) * chartH;
  const Y0 = Y(0);
  const bars = hasSum; // 求和时画成柱子
  const bw = Math.min(colW * 0.62, 34);

  const lab = v => fv(v);
  const labFits = Math.max(...vals.map(v => lab(v).length)) * 6.6 + 2 <= colW;
  const showLab = k => labFits || k === kSel || k === 1 || k === n;
  const stepLabel = geo ? '×' + par(q) : (d >= 0 ? '+' : '−') + fv(Math.abs(d));

  // ---------- 读数 ----------
  const formula = k => {
    const v = term(k);
    if (geo) return k === 1 ? `a${sub(1)} = ${fv(v)}` : `a${sub(k)} = ${par(a1)} × ${par(q)}${sup(k - 1)} = ${fv(v)}`;
    return k === 1 ? `a${sub(1)} = ${fv(v)}` : `a${sub(k)} = ${par(a1)} + (${k} − 1) × ${par(d)} = ${fv(v)}`;
  };
  const listText = (n <= 8 ? vals.map(fv) : [...vals.slice(0, 6).map(fv), '…', fv(vals[n - 1])]).join(', ');
  const an = vals[n - 1];
  let sumText = '';
  if (geo) {
    const qn = a1 * q ** n;
    if (rev && n >= 1) sumText = Math.abs(q - 1) < 1e-12 ? `q = 1：S${sub(n)} = ${n} × ${par(a1)} = ${fv(S)}` : `qS − S = ${par(qn)} − ${par(a1)}，S${sub(n)} = ${fv(qn - a1)} ÷ ${par(q - 1)} = ${fv(S)}`;
    else sumText = Math.abs(q - 1) < 1e-12 ? `S${sub(n)} = ${n} × ${par(a1)} = ${fv(S)}` : `S${sub(n)} = ${par(a1)} × (1 − ${par(q)}${sup(n)}) ÷ (1 − ${par(q)}) = ${fv(S)}`;
  } else {
    if (rev) sumText = `2S${sub(n)} = ${n} × (${fv(a1)} + ${par(an)}) = ${fv(2 * S)}，S${sub(n)} = ${fv(S)}`;
    else sumText = n === 1 ? `S${sub(1)} = ${fv(S)}` : `S${sub(n)} = ${n <= 4 ? vals.map(par).join(' + ') : `${par(vals[0])} + ${par(vals[1])} + … + ${par(an)}`} = ${fv(S)}`;
  }
  let pairText = '';
  if (hasPair) {
    if (n < 2) pairText = '至少要两项才能配对';
    else {
      const op = geo ? '·' : ' + ', v = geo ? vals[0] * an : vals[0] + an;
      const pairs = [`a${sub(1)}${op}a${sub(n)}`];
      if (n >= 4) pairs.push(`a${sub(2)}${op}a${sub(n - 1)}`);
      if (n >= 6) pairs.push('…');
      pairText = pairs.join(' = ') + ' = ' + fv(v);
      if (n % 2 === 1 && n >= 3) { const m = (n + 1) / 2; pairText += geo ? `（= a${sub(m)}²）` : `（= 2a${sub(m)}）`; }
    }
  }
  let main, note;
  if (hasPair) { main = pairText; note = hasSum ? sumText : formula(kSel); }
  else if (hasSum) { main = sumText; note = formula(kSel); }
  else { main = formula(kSel); note = listText; }

  // 点一项：配对模式下同时亮出它的“搭档”
  const partner = hasPair ? n + 1 - kSel : null;
  const hi = k => k === kSel || k === partner;

  // 错位相减的两行
  const shiftPanel = geo && hasSum && rev;
  const cells = n + 1, cw = (W - 46) / cells;
  const cellText = v => fv(v);
  const cellFs = Math.max(8, Math.min(13, (cw - 3) / (Math.max(...[...vals, a1 * q ** n].map(v => cellText(v).length)) * 0.6)));

  return (
    <Frame>
      <Svg w={W} h={H}>
        {/* 网格和坐标轴 */}
        {yTicks.map(v => (
          <g key={'y' + v}>
            <line x1={L} x2={R} y1={Y(v)} y2={Y(v)} stroke={v === 0 ? K.mute : K.grid} strokeWidth={v === 0 ? 1.5 : 1} />
            <text x={L - 6} y={Y(v) + 4} fontSize="11" fill={K.mute} textAnchor="end">{fv(v)}</text>
          </g>
        ))}
        <line x1={L} x2={L} y1={T - 8} y2={B} stroke={K.mute} strokeWidth="1.5" />
        <text x={L + 6} y={T - 8} fontSize="12" fill={K.mute} fontStyle="italic">a<tspan fontSize="9" dy="3">n</tspan></text>
        {ks.map(k => (colW >= 16 || k === 1 || k === n || k % 5 === 0) && (
          <text key={'k' + k} x={X(k)} y={B + 16} fontSize="11" fill={hi(k) ? K.ink : K.mute} fontWeight={hi(k) ? 700 : 400} textAnchor="middle">{k}</text>
        ))}

        {/* 首尾配对的弧 */}
        {hasPair && n >= 2 && ks.filter(k => k < n + 1 - k).map((k, i) => {
          const j = n + 1 - k, x1 = X(k), x2 = X(j), y = B + 22;
          const depth = 10 + ((x2 - x1) / (R - L)) * (arcH - 16);
          const col = i % 2 ? K.blue : K.warm;
          return (
            <g key={'arc' + k} opacity={hi(k) || sel == null ? 1 : 0.35}>
              <path d={`M${x1} ${y}Q${(x1 + x2) / 2} ${y + depth * 2} ${x2} ${y}`} fill="none" stroke={col} strokeWidth="1.8" />
              {i === 0 && <text x={(x1 + x2) / 2} y={y + depth + 12} fontSize="12" fill={col} textAnchor="middle" fontWeight="600">{geo ? `${par(vals[0])} × ${par(an)} = ${fv(vals[0] * an)}` : `${par(vals[0])} + ${par(an)} = ${fv(vals[0] + an)}`}</text>}
            </g>
          );
        })}

        {/* 柱子（求和） */}
        {bars && ks.map(k => {
          const v = vals[k - 1], y1 = Y(Math.max(v, 0)), y2 = Y(Math.min(v, 0));
          return <rect key={'b' + k} x={X(k) - bw / 2} y={y1} width={bw} height={Math.max(1, y2 - y1)} fill={hi(k) ? K.blue : K.blueSoft} stroke={K.blue} strokeWidth="1.2" rx="2" />;
        })}
        {/* 倒序叠上去的那一份 */}
        {bars && !geo && (
          <g style={{ transform: rev ? 'translateY(0px)' : 'translateY(-30px)', opacity: rev ? 1 : 0, transition: 'transform .7s ease, opacity .7s ease' }} pointerEvents="none">
            {ks.map(k => {
              const base = vals[k - 1], w = vals[n - k], top = base + w;
              const y1 = Y(Math.max(base, top)), y2 = Y(Math.min(base, top));
              return <rect key={'r' + k} x={X(k) - bw / 2} y={y1} width={bw} height={Math.max(1, y2 - y1)} fill={K.warmSoft} stroke={K.warm} strokeWidth="1.2" rx="2" />;
            })}
            <line x1={L} x2={R} y1={Y(vals[0] + an)} y2={Y(vals[0] + an)} stroke={K.warm} strokeWidth="1.3" strokeDasharray="5 4" />
            <text x={R - 2} y={Y(vals[0] + an) - 5} fontSize="12" fill={K.warm} textAnchor="end" fontWeight="600" stroke="#fff" strokeWidth="3" paintOrder="stroke">每一列都是 {fv(vals[0] + an)}</text>
          </g>
        )}

        {/* 点和“每次多几”的台阶 */}
        {!bars && (() => { // 台阶：标出一次“+d”或“×q”（第一个够高的台阶）
          const kL = ks.slice(0, -1).find(k => Math.abs(Y(vals[k]) - Y(vals[k - 1])) > 14);
          return kL ? <text x={X(kL + 1) + 5} y={(Y(vals[kL - 1]) + Y(vals[kL])) / 2 + 4} fontSize="12" fill={K.warm} fontWeight="600" stroke="#fff" strokeWidth="3" paintOrder="stroke">{stepLabel}</text> : null;
        })()}
        {!bars && ks.slice(0, -1).map(k => {
          const v1 = vals[k - 1], v2 = vals[k];
          return (
            <g key={'st' + k}>
              <line x1={X(k)} x2={X(k + 1)} y1={Y(v1)} y2={Y(v1)} stroke={K.line} strokeWidth="1.3" strokeDasharray="3 3" />
              <line x1={X(k + 1)} x2={X(k + 1)} y1={Y(v1)} y2={Y(v2)} stroke={K.warm} strokeWidth="2" />
              {colW >= 40 && k > 1 && Math.abs(Y(v2) - Y(v1)) > 14 && (
                <text x={X(k + 1) + 4} y={(Y(v1) + Y(v2)) / 2 + 4} fontSize="11" fill={K.warm} fontWeight="600" stroke="#fff" strokeWidth="3" paintOrder="stroke">{stepLabel}</text>
              )}
            </g>
          );
        })}
        {!bars && ks.map(k => (
          <circle key={'c' + k} cx={X(k)} cy={Y(vals[k - 1])} r={hi(k) ? 7 : 5.5} fill={hi(k) ? K.acc : '#fff'} stroke={K.acc} strokeWidth="2.5" />
        ))}
        {ks.map(k => showLab(k) && (
          <text key={'l' + k} x={X(k)} y={vals[k - 1] >= 0 ? Y(vals[k - 1] + (bars && !geo && rev ? vals[n - k] : 0)) - 10 : Y(vals[k - 1]) + 19} fontSize="11" fill={hi(k) ? K.ink : K.mute} fontWeight={hi(k) ? 700 : 400} textAnchor="middle" stroke="#fff" strokeWidth="3" paintOrder="stroke">
            {bars && !geo && rev ? '' : lab(vals[k - 1])}
          </text>
        ))}
        {/* 点哪一项都行：整列都是触控区 */}
        {ks.map(k => (
          <rect key={'hit' + k} x={X(k) - colW / 2} y={T - 10} width={colW} height={B - T + 30} fill="transparent" style={{ cursor: 'pointer' }} onPointerDown={() => setSel(k)} />
        ))}
      </Svg>

      {shiftPanel && (
        <Svg w={W} h={96}>
          {[0, 1].map(row => (
            <g key={row}>
              <text x={8} y={30 + row * 36} fontSize="14" fill={K.ink} fontWeight="600">{row ? 'qS' : 'S'}</text>
              {Array.from({ length: n }, (_, i) => {
                const col = i + row, v = a1 * q ** (i + row), cancel = col >= 1 && col <= n - 1;
                const x = 38 + col * cw, y = 12 + row * 36;
                return (
                  <g key={i} opacity={cancel ? 0.45 : 1}>
                    <rect x={x + 1} y={y} width={cw - 2} height={28} rx="4" fill={cancel ? K.grid : row ? K.warmSoft : K.blueSoft} stroke={cancel ? K.line : row ? K.warm : K.blue} />
                    <text x={x + cw / 2} y={y + 18} fontSize={cellFs} fill={K.ink} textAnchor="middle">{cellText(v)}</text>
                    {cancel && <line x1={x + 4} x2={x + cw - 4} y1={y + 14} y2={y + 14} stroke={K.mute} strokeWidth="1.2" />}
                  </g>
                );
              })}
            </g>
          ))}
          <text x={W / 2} y={92} fontSize="12" fill={K.mute} textAnchor="middle">上下对齐的项相同，相减后只剩两头</text>
        </Svg>
      )}

      <Readout>{main}</Readout>
      <Note>{note}</Note>
      {hasSum && (
        <Row>
          <Btn on={rev} onClick={() => setRev(r => !r)}>{geo ? '错位相减' : '倒序相加'}</Btn>
        </Row>
      )}
      <Slider label={<>a<sub>1</sub></>} value={a1} min={Math.min(-10, Math.floor(a10))} max={Math.max(20, Math.ceil(a10))} step={stepOf(a10)} onChange={setA1} />
      {geo
        ? <Slider label="q" value={q} min={Math.min(-3, Math.floor(q0))} max={Math.max(3, Math.ceil(q0))} step={stepOf(q0) === 1 ? 0.5 : stepOf(q0)}
            onChange={v => setQ(old => (Math.abs(v) < 1e-9 ? (old > 0 ? -1 : 1) * (stepOf(q0) === 1 ? 0.5 : stepOf(q0)) : v))} />
        : <Slider label="d" value={d} min={Math.min(-5, Math.floor(d0))} max={Math.max(10, Math.ceil(d0))} step={stepOf(d0)} onChange={setD} />}
      <Slider label="n" value={n} min={1} max={Math.max(12, n0) > nMax ? nMax : Math.max(12, n0)} step={1} onChange={v => { setN(v); setSel(s => (s != null && s > v ? null : s)); }} />
    </Frame>
  );
}
