'use client';
// balance：天平上的 ax + b = c。按钮“两边减 b”“两边除以 a”，一步一步解出 x。
// 参数：a(3) b(5) c(20)，hide(false：true 时 x 的值先不显示，解出来才显示)
// 演示时先只动左边（天平歪了），再动右边（又平了）——看出“两边同时做”才保持平衡。
import { useEffect, useRef, useState } from 'react';
import { K, num, clamp, fmt, Frame, Svg, Readout, Note, Row, Btn } from './common';

const W = 340;
const PX = 170, HALF = 106; // 支点、半根横梁（支点高度按要堆的东西算）
const BOX = 26, BG = 4, UNIT = 13, UG = 3, PER = 8, MAXU = 40;

const gcd = (x, y) => { x = Math.abs(x); y = Math.abs(y); while (y) [x, y] = [y, x % y]; return x || 1; };
const isInt = v => Math.abs(v - Math.round(v)) < 1e-9;
// x 的值：能写成分数就写分数
function frac(n, d) {
  if (isInt(n) && isInt(d) && d !== 0) {
    let g = gcd(n, d), p = n / g, q = d / g; if (q < 0) { p = -p; q = -q; }
    return q === 1 ? fmt(p) : `${p < 0 ? '−' : ''}${Math.abs(p)}/${q}`;
  }
  return fmt(n / d);
}
const xs = a => (a === 1 ? 'x' : `${fmt(a)}x`);
const lhs = (a, b) => (b === 0 ? xs(a) : `${xs(a)} ${b > 0 ? '+' : '−'} ${fmt(Math.abs(b))}`);

// 一个盘子上的东西：nx 个 x（xLab 为空时一个一个画，否则画一个写着 xLab 的大盒子），n 个 1（正数是砝码，负数是气球）
// fadeX/fadeU：0..1，把除第一组外的东西（或全部）淡出；groups：把砝码分成几组上色
function Pan({ cx, y, nx, xLab, n, nLab, fadeX = 0, fadeXAll = false, fadeU = 0, groups = 1, keepGroup = false, tint, cols = PER }) {
  const items = [];
  let top = y; // 往上堆
  // x 盒子
  if (nx > 0) {
    if (xLab) {
      const w = Math.max(BOX, 14 + xLab.length * 10);
      items.push(<g key="xb" opacity={fadeXAll ? 1 - fadeX : 1}><rect x={cx - w / 2} y={top - BOX} width={w} height={BOX} rx={4} fill={K.soft} stroke={K.acc} strokeWidth={1.6} /><text x={cx} y={top - 8} fontSize="15" fontWeight="700" fontStyle="italic" fill={K.acc} textAnchor="middle">{xLab}</text></g>);
      top -= BOX + BG;
    } else {
      const perRow = 4, rows = Math.ceil(nx / perRow);
      for (let i = 0; i < nx; i++) {
        const r = Math.floor(i / perRow), cnt = Math.min(perRow, nx - r * perRow), c = i - r * perRow;
        const x = cx - (cnt * BOX + (cnt - 1) * BG) / 2 + c * (BOX + BG), yy = top - (r + 1) * BOX - r * BG;
        const op = fadeXAll ? 1 - fadeX : i === 0 ? 1 : 1 - fadeX;
        items.push(<g key={'x' + i} opacity={op}><rect x={x} y={yy} width={BOX} height={BOX} rx={4} fill={K.soft} stroke={K.acc} strokeWidth={1.6} /><text x={x + BOX / 2} y={yy + BOX - 8} fontSize="15" fontWeight="700" fontStyle="italic" fill={K.acc} textAnchor="middle">x</text></g>);
      }
      top -= rows * BOX + rows * BG;
    }
  }
  // 1 的砝码
  if (n > 0) {
    if (nLab) {
      const w = Math.max(34, 16 + nLab.length * 9);
      items.push(<g key="nb" opacity={1 - fadeU}><path d={`M ${cx - w / 2} ${top} L ${cx - w / 2 + 4} ${top - 26} L ${cx + w / 2 - 4} ${top - 26} L ${cx + w / 2} ${top} Z`} fill={tint || K.warmSoft} stroke={K.warm} strokeWidth={1.6} /><text x={cx} y={top - 8} fontSize="14" fontWeight="700" fill={K.warm} textAnchor="middle">{nLab}</text></g>);
    } else {
      // 分组：每组 per 个，每组另起一行
      const g = clamp(groups, 1, n), per = Math.ceil(n / g);
      const rowsOf = [];
      for (let k = 0; k < g; k++) { const m = Math.min(per, n - k * per); for (let r = 0; r * PER < m; r++) rowsOf.push({ k, start: k * per + r * PER, cnt: Math.min(PER, m - r * PER) }); }
      rowsOf.forEach((row, ri) => {
        for (let c = 0; c < row.cnt; c++) {
          const cc = clamp(cols, row.cnt, PER), x = cx - (cc * UNIT + (cc - 1) * UG) / 2 + c * (UNIT + UG), yy = top - (ri + 1) * UNIT - ri * UG;
          const keep = keepGroup && row.k === 0;
          const op = keepGroup ? (keep ? 1 : 1 - fadeU) : 1 - fadeU;
          const alt = g > 1 && row.k % 2 === 1;
          items.push(<rect key={'u' + row.start + '_' + c} x={x} y={yy} width={UNIT} height={UNIT} rx={2.5} fill={alt ? K.blueSoft : K.warmSoft} stroke={alt ? K.blue : K.warm} strokeWidth={1.3} opacity={op} />);
        }
      });
    }
  }
  // 负数：往上拉的气球
  if (n < 0) {
    const m = -n, lab = nLab;
    const cnt = lab ? 1 : m;
    for (let i = 0; i < cnt; i++) {
      const bx = cx - (cnt - 1) * 9 + i * 18 + (lab ? 0 : 0), by = 34 + (i % 2) * 8;
      items.push(<g key={'bl' + i} opacity={1 - fadeU}>
        <line x1={cx} y1={y - 2} x2={bx} y2={by + 11} stroke={K.mute} strokeWidth={1} />
        <ellipse cx={bx} cy={by} rx={lab ? 22 : 8} ry={lab ? 13 : 10} fill="#fff" stroke={K.warm} strokeWidth={1.5} />
        <text x={bx} y={by + 4} fontSize={lab ? 12 : 10} fontWeight="700" fill={K.warm} textAnchor="middle">{lab ? `−${lab}` : '−1'}</text>
      </g>);
    }
  }
  return <g>{items}</g>;
}

export default function Balance({ p = {} }) {
  let a = num(p.a, 3), b = num(p.b, 5), c = num(p.c, 20);
  a = Math.abs(clamp(a, -1e6, 1e6)) || 1; b = clamp(b, -1e6, 1e6); c = clamp(c, -1e6, 1e6);
  const hide = p.hide === true || p.hide === 'true' || p.hide === 1;
  const xv = (c - b) / a;

  // step：0 = ax+b=c，1 = ax=c−b，2 = x=…；anim：{ kind:'sub'|'div', t:0..1 }
  const first = b === 0 ? (a === 1 ? 2 : 1) : 0;
  const [step, setStep] = useState(first);
  const [anim, setAnim] = useState(null);
  const [peek, setPeek] = useState(false);
  const raf = useRef(0);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const run = (kind, to) => {
    cancelAnimationFrame(raf.current);
    const t0 = performance.now(), dur = 2200;
    const tick = now => {
      const t = Math.min(1, (now - t0) / dur);
      if (t < 1) { setAnim({ kind, t }); raf.current = requestAnimationFrame(tick); }
      else { setAnim(null); setStep(to); }
    };
    raf.current = requestAnimationFrame(tick);
  };
  const reset = () => { cancelAnimationFrame(raf.current); setAnim(null); setStep(first); setPeek(false); };

  // 动画分两段：0~0.45 只动左边，0.55~1 动右边
  const ph = t => [clamp(t / 0.45, 0, 1), clamp((t - 0.55) / 0.45, 0, 1)];
  const [fl, fr] = anim ? ph(anim.t) : [0, 0];

  // 两边的东西（rem = 两边减 b 之后右边的数）
  const rem = c - b;
  const smallA = isInt(a) && a <= 8; // x 能一个一个画
  const unitsOK = v => isInt(v) && Math.abs(v) <= MAXU; // 1 能一个一个画
  const nLab = v => (unitsOK(v) ? '' : fmt(Math.abs(v)));
  const xLab = nx => (nx === 1 || smallA ? '' : xs(nx));
  const xRes = isInt(xv) && unitsOK(xv) ? '' : frac(c - b, a).replace('−', ''); // 结果砝码上的字
  const divGroups = smallA && unitsOK(rem) && rem > 0 && isInt(rem / a); // 右边能平均分成 a 组

  // 堆起来最高要多少像素，据此定支点高度和图的高度
  const uH = (n, g = 1) => {
    if (!(n > 0)) return 0;
    if (!unitsOK(n)) return 30;
    const gg = clamp(g, 1, n), per = Math.ceil(n / gg); let rows = 0;
    for (let k = 0; k < gg; k++) rows += Math.ceil(Math.max(0, Math.min(per, n - k * per)) / PER);
    return rows * (UNIT + UG);
  };
  const xH = smallA ? Math.ceil(a / 4) * (BOX + BG) : BOX + BG;
  const stackH = Math.max(xH + uH(b), uH(c), divGroups ? uH(rem, a) : uH(rem), uH(xv), 40);
  const balloons = b < 0 || c < 0 || rem < 0 || xv < 0 ? 46 : 0;
  const PY = 30 + balloons + stackH + 21 + 22, H = PY + 48;

  // 两边的“重量”，用来算倾斜（x 用真实值）
  const wx = [a * xv + b, a * xv, xv][step], wc = [c, rem, xv][step];
  let wl = wx, wr = wc;
  if (anim?.kind === 'sub') { wl -= b * fl; wr -= b * fr; }
  if (anim?.kind === 'div') { wl -= (a - 1) * xv * fl; wr -= rem * (1 - 1 / a) * fr; }
  const scale = Math.max(Math.abs(c), Math.abs(b), Math.abs(a * xv), 1);
  const diff = wl - wr;
  const tilt = Math.abs(diff) < 1e-9 * scale ? 0 : Math.sign(diff) * clamp(4 + Math.abs(diff / scale) * 40, 4, 11); // 正：左边下沉
  const th = (tilt * Math.PI) / 180;
  const lx = PX - HALF * Math.cos(th), ly = PY + HALF * Math.sin(th);
  const rx = PX + HALF * Math.cos(th), ry = PY - HALF * Math.sin(th);

  // 砝码按同一套格子摆（左对齐），淡入淡出时前后对得上
  const colsOf = (...vs) => clamp(Math.max(1, ...vs.filter(v => unitsOK(v) && v > 0)), 1, PER);
  const cl = colsOf(b), cr = colsOf(c, rem, xv, divGroups ? rem / a : 0);
  // 每边若干层，每层 = [Pan 的参数, 不透明度]
  let left, right;
  if (anim?.kind === 'sub') {
    left = [[{ nx: a, xLab: xLab(a), n: b, nLab: nLab(b), fadeU: fl }, 1]];
    right = [[{ n: c, nLab: nLab(c) }, 1 - fr], [{ n: rem, nLab: nLab(rem) }, fr]];
  } else if (anim?.kind === 'div') {
    left = smallA ? [[{ nx: a, fadeX: fl }, 1]] : [[{ nx: a, xLab: xLab(a) }, 1 - fl], [{ nx: 1 }, fl]];
    right = divGroups ? [[{ n: rem, groups: a, keepGroup: true, fadeU: fr }, 1]] : [[{ n: rem, nLab: nLab(rem) }, 1 - fr], [{ n: xv, nLab: xRes }, fr]];
  } else if (step === 0) {
    left = [[{ nx: a, xLab: xLab(a), n: b, nLab: nLab(b) }, 1]];
    right = [[{ n: c, nLab: nLab(c) }, 1]];
  } else if (step === 1) {
    left = [[{ nx: a, xLab: xLab(a) }, 1]];
    right = [[divGroups ? { n: rem, groups: a } : { n: rem, nLab: nLab(rem) }, 1]];
  } else {
    left = [[{ nx: 1 }, 1]];
    right = [[{ n: xv, nLab: xRes }, 1]];
  }

  // —— 式子 ——
  const eq = [`${lhs(a, b)} = ${fmt(c)}`, `${xs(a)} = ${fmt(rem)}`, `x = ${frac(c - b, a)}`];
  let read = eq[step];
  let note = '';
  if (anim?.kind === 'sub') { read = eq[0]; note = fl < 1 ? `左边${b > 0 ? '拿走' : '加上'} ${fmt(Math.abs(b))}……天平歪了` : `右边也${b > 0 ? '拿走' : '加上'} ${fmt(Math.abs(b))}，又平了`; }
  else if (anim?.kind === 'div') { read = eq[1]; note = fl < 1 ? `左边只留 1/${fmt(a)}……天平歪了` : `右边也只留 1/${fmt(a)}，又平了`; }
  else if (step === 1 && b !== 0) note = `两边同时${b > 0 ? '减去' : '加上'} ${fmt(Math.abs(b))}，天平仍然平衡`;
  else if (step === 2) note = a !== 1 ? `两边同时除以 ${fmt(a)}，得到 x = ${frac(c - b, a)}` : `x = ${frac(c - b, a)}`;
  else note = '左右一样重，天平平衡';
  const showX = !hide || step === 2 || peek;

  const subLab = b >= 0 ? `两边减 ${fmt(b)}` : `两边加 ${fmt(-b)}`;
  const busy = !!anim;

  return (
    <Frame>
      <Svg w={W} h={H}>
        {/* 底座和支柱 */}
        <path d={`M ${PX} ${PY} L ${PX - 26} ${H - 6} L ${PX + 26} ${H - 6} Z`} fill={K.line} stroke={K.mute} strokeWidth={1.5} />
        <line x1={PX - 60} y1={H - 5} x2={PX + 60} y2={H - 5} stroke={K.mute} strokeWidth={3} strokeLinecap="round" />
        {/* 指针 */}
        <line x1={PX} y1={PY} x2={PX + 40 * Math.sin(th)} y2={PY - 40 * Math.cos(th)} stroke={Math.abs(tilt) > 0.5 ? K.warm : K.acc} strokeWidth={2.5} strokeLinecap="round" />
        <line x1={PX} y1={PY - 44} x2={PX} y2={PY - 50} stroke={K.mute} strokeWidth={2} />
        {/* 横梁 */}
        <line x1={lx} y1={ly} x2={rx} y2={ry} stroke={K.ink} strokeWidth={4} strokeLinecap="round" />
        <circle cx={PX} cy={PY} r={5} fill="#fff" stroke={K.ink} strokeWidth={2} />
        {[[lx, ly, left, 'L'], [rx, ry, right, 'R']].map(([cx, cy, layers, key]) => (
          <g key={key}>
            <line x1={cx} y1={cy} x2={cx} y2={cy - 8} stroke={K.ink} strokeWidth={2.5} />
            <path d={`M ${cx - 62} ${cy - 10} L ${cx + 62} ${cy - 10} L ${cx + 54} ${cy - 4} L ${cx - 54} ${cy - 4} Z`} fill={K.mute} />
            {layers.map(([pp, op], i) => op > 0.001 && <g key={i} opacity={op}><Pan cx={cx} y={cy - 11} cols={key === 'L' ? cl : cr} {...pp} /></g>)}
          </g>
        ))}
        {showX && <text x={W - 6} y={18} fontSize="14" fill={K.acc} fontWeight="600" textAnchor="end">x = {frac(c - b, a)}</text>}
        {!showX && <text x={W - 6} y={18} fontSize="14" fill={K.mute} fontWeight="600" textAnchor="end">x = ?</text>}
      </Svg>
      <Readout>{read}</Readout>
      <Note>{note}</Note>
      <Row>
        {step === 0 && b !== 0 && <Btn onClick={() => !busy && run('sub', 1)}>{subLab}</Btn>}
        {step === 1 && a !== 1 && <Btn onClick={() => !busy && run('div', 2)}>两边除以 {fmt(a)}</Btn>}
        {step === 1 && a === 1 && <Btn onClick={() => !busy && setStep(2)}>得出 x</Btn>}
        {hide && step < 2 && <Btn on={peek} onClick={() => setPeek(v => !v)}>{peek ? '藏起 x' : '看 x 的值'}</Btn>}
        {(step > first || busy) && <Btn onClick={reset}>重来</Btn>}
      </Row>
    </Frame>
  );
}
