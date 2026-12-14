'use client';
// 数轴：加减跳一跳、相反数、绝对值。参数 a b op min max step show(["hop"]，可加 "abs" "opposite")
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { K, num, clamp, fmt, Frame, Svg, Readout, Note, Row, Btn, Slider, Handle, useDrag } from './common';

const W = 360, PAD = 26;

// 一个数有几位小数（参数里的 0.05、1.25 等）
function decs(v) {
  if (!Number.isFinite(v)) return 0;
  const s = String(Math.abs(v));
  if (s.includes('e-')) return 6;
  const i = s.indexOf('.');
  return i < 0 ? 0 : s.length - i - 1;
}

// 把一次跳拆成几小跳：格数少就一格一格跳，多就先整十格跳再一格一格跳，再多就一大跳
function makeHops(a, delta, step, px, r) {
  const n = Math.abs(delta) / step, dir = Math.sign(delta);
  if (n < 1e-9) return [];
  const ni = Math.round(n), isInt = Math.abs(n - ni) < 1e-6;
  const unitPx = step * px;
  if (isInt && ni <= 12 && unitPx >= 9) return Array.from({ length: ni }, (_, i) => [r(a + dir * i * step), r(a + dir * (i + 1) * step)]);
  if (isInt && ni > 10 && ni <= 200 && unitPx * 10 >= 14) {
    const big = Math.floor(ni / 10), rem = ni % 10, out = [];
    let x = a;
    for (let i = 0; i < big; i++) { out.push([r(x), r(x + dir * 10 * step)]); x += dir * 10 * step; }
    if (rem) {
      if (unitPx >= 9 && rem <= 9) for (let i = 0; i < rem; i++) { out.push([r(x), r(x + dir * step)]); x += dir * step; }
      else out.push([r(x), r(a + delta)]);
    }
    if (out.length <= 20) return out;
  }
  return [[a, r(a + delta)]];
}

export default function Numline({ p }) {
  const q = p && typeof p === 'object' ? p : {};
  const cfg = useMemo(() => {
    let step = num(q.step, 1); if (!(step > 0) || !Number.isFinite(step)) step = 1;
    let mn = num(q.min, -10), mx = num(q.max, 10);
    if (!Number.isFinite(mn)) mn = -10; if (!Number.isFinite(mx)) mx = 10;
    if (mn > mx) [mn, mx] = [mx, mn];
    if (mx - mn < step) mx = mn + step * 10;
    let a0 = num(q.a, 3), b0 = num(q.b, -5);
    if (!Number.isFinite(a0)) a0 = 3; if (!Number.isFinite(b0)) b0 = -5;
    const op0 = q.op === '-' || q.op === '−' || q.op === 'sub' ? '-' : '+';
    const dec = clamp(Math.max(decs(step), decs(a0), decs(b0), decs(mn)), 0, 4);
    const r = v => { const f = 10 ** dec; const x = Math.round(v * f) / f; return x === 0 ? 0 : x; };
    const res0 = r(a0 + (op0 === '+' ? b0 : -b0));
    const lo = Math.min(mn, a0, res0), hi = Math.max(mx, a0, res0);
    const show = Array.isArray(q.show) ? q.show.map(String) : typeof q.show === 'string' ? [q.show] : ['hop'];
    const negB = lo < 0 || b0 < 0; // 数轴上有负数时，b 才可以是负的
    return { step, mn, lo, hi, a0, b0, op0, dec, r, hop: show.includes('hop'), opp: show.includes('opposite'), abs: show.includes('abs'), negB };
  }, [q.step, q.min, q.max, q.a, q.b, q.op, JSON.stringify(q.show)]); // eslint-disable-line react-hooks/exhaustive-deps

  const { step, mn, lo, hi, dec, r, hop, opp, negB } = cfg;
  const [a, setA] = useState(cfg.a0);
  const [b, setB] = useState(cfg.b0);
  const [op, setOp] = useState(cfg.op0);
  const [absOn, setAbsOn] = useState(cfg.abs);
  const [t, setT] = useState(null); // 跳一跳动画进度 0..1，null 表示静止
  const raf = useRef(0);
  const svgRef = useRef(null);

  const F = v => fmt(v, dec);
  const Fp = v => (v < 0 ? `(${F(v)})` : F(v));
  const px = (W - 2 * PAD) / (hi - lo);
  const X = v => PAD + (v - lo) * px;
  const ix = x => lo + (x - PAD) / px;
  const snap = v => r(clamp(mn + Math.round((v - mn) / step) * step, lo, hi));

  const delta = hop ? r(op === '+' ? b : -b) : 0;
  const res = r(a + delta);

  // b 的可取范围：结果不出数轴；没有负数的数轴上 b 不取负
  const bRange = (aa, o) => {
    let bl = o === '+' ? lo - aa : aa - hi, bh = o === '+' ? hi - aa : aa - lo;
    if (!negB) bl = Math.max(bl, 0);
    if (bh < bl) bh = bl;
    return [r(bl), r(bh)];
  };
  const [bMin, bMax] = bRange(a, op);

  const st = useRef({}); st.current = { a, b, op, delta };
  const stop = () => { cancelAnimationFrame(raf.current); raf.current = 0; setT(null); };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const setAKeep = useCallback(v => {
    const { b: bb, op: o } = st.current;
    const d = hop ? (o === '+' ? bb : -bb) : 0;
    let lo2 = lo - Math.min(0, d), hi2 = hi - Math.max(0, d);
    if (lo2 > hi2) { lo2 = lo; hi2 = hi; }
    setA(r(clamp(v, lo2, hi2)));
  }, [lo, hi, hop, r]);

  const onMove = useCallback((id, pt) => {
    const v = snap(ix(pt.x));
    if (id === 'a') setAKeep(v);
    else if (id === 'e') {
      const { a: aa, op: o } = st.current;
      let d = v - aa;
      let nb = o === '+' ? d : -d;
      if (!negB) nb = Math.max(0, nb);
      setB(r(nb));
    }
  }, [lo, hi, step, mn, negB, setAKeep]); // eslint-disable-line react-hooks/exhaustive-deps
  const drag0 = useDrag(svgRef, onMove);
  const drag = id => e => { if (raf.current) stop(); drag0(id)(e); };

  const changeOp = o => {
    stop(); setOp(o);
    const [l, h] = bRange(a, o); setB(r(clamp(b, l, h)));
  };

  const hops = hop ? makeHops(a, delta, step, px, r) : [];
  const play = () => {
    cancelAnimationFrame(raf.current);
    if (!hops.length) return;
    const dur = Math.min(3200, hops.length * 420);
    const t0 = performance.now();
    const tick = now => {
      const u = (now - t0) / dur;
      if (u >= 1) { raf.current = 0; setT(null); return; }
      setT(u); raf.current = requestAnimationFrame(tick);
    };
    setT(0); raf.current = requestAnimationFrame(tick);
  };

  // —— 刻度 ——
  const kS = Math.ceil((lo - mn) / step - 1e-9), kE = Math.floor((hi - mn) / step + 1e-9);
  const nT = Math.max(0, kE - kS + 1);
  const labLen = Math.max(F(lo).length, F(hi).length, 1);
  const maxLab = Math.max(2, Math.floor((W - 2 * PAD) / (labLen * 7 + 10)));
  const mults = [1, 2, 4, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000, 10000];
  let m = mults.find(k => nT / k <= maxLab) || Math.ceil(nT / maxLab);
  const aligned = Math.abs(mn / step - Math.round(mn / step)) < 1e-6;
  const isLab = (k, v) => {
    if (Math.abs(v) < 1e-9) return true;
    if (aligned) { const z = v / (m * step); return Math.abs(z - Math.round(z)) < 1e-6; }
    return (k - kS) % m === 0;
  };
  const ticks = [];
  // 小刻度太密（不到 5 像素一格）就只画一部分
  const mm = mults.find(k => px * step * k >= 5 && m % k === 0) || m;
  if (nT <= 400) for (let k = kS; k <= kE; k++) { const v = r(mn + k * step); const lab = isLab(k, v); if (lab || mm === 1 || Math.abs(Math.round(v / (mm * step)) * mm * step - v) < step * 1e-6 || (!aligned && (k - kS) % mm === 0)) ticks.push({ v, lab }); }
  else { for (let k = kS; k <= kE; k += m) { const v = r(mn + k * step); ticks.push({ v, lab: true }); } }
  // 标签太挤就隔一个去掉
  let lastX = -99; for (const tk of ticks) { if (tk.lab) { const x = X(tk.v); if (x - lastX < labLen * 7 + 4) tk.lab = false; else lastX = x; } }

  // —— 跳的弧线 ——（数轴的高度按最高的弧来定）
  const hOf = (s, e) => clamp(Math.abs(X(e) - X(s)) * 0.45, 8, 46);
  const maxH = hops.reduce((mx, [s, e]) => Math.max(mx, hOf(s, e)), 0);
  const LY = Math.max(opp ? 52 : 40, maxH + 34);
  const arcs = hops.map(([s, e]) => {
    const x1 = X(s), x2 = X(e), h = hOf(s, e);
    return { x1, x2, cx: (x1 + x2) / 2, cy: LY - 2 * h, h };
  });
  const qpt = (A, u) => ({ x: (1 - u) * (1 - u) * A.x1 + 2 * u * (1 - u) * A.cx + u * u * A.x2, y: (1 - u) * (1 - u) * LY + 2 * u * (1 - u) * A.cy + u * u * LY });
  let jumper = null, doneArcs = arcs.length;
  if (t != null && arcs.length) {
    const z = t * arcs.length, i = Math.min(arcs.length - 1, Math.floor(z));
    doneArcs = i; jumper = qpt(arcs[i], z - i);
  }
  const topY = arcs.length ? Math.min(...arcs.map(A => (LY + A.cy) / 2)) : LY;

  const has0 = lo <= 0 && hi >= 0;
  const showAbsBar = cfg.abs && absOn;
  const rowsBelow = showAbsBar ? (hop ? 2 : 1) : 0;
  const H = LY + 50 + rowsBelow * 32;
  const col = delta >= 0 ? K.warm : K.blue;

  // 一个“到 0 的距离”括线
  const brace = (v, y, c, key) => {
    if (!has0 || Math.abs(v) < 1e-12) return <text key={key} x={X(clamp(v, lo, hi))} y={y + 12} fontSize="12" fill={c} textAnchor="middle">|{F(v)}| = 0</text>;
    const x1 = X(0), x2 = X(v), xl = Math.min(x1, x2), xr = Math.max(x1, x2);
    return (
      <g key={key}>
        <path d={`M${xl} ${y - 5} V${y} H${xr} V${y - 5}`} fill="none" stroke={c} strokeWidth="2" />
        <text x={(xl + xr) / 2} y={y + 15} fontSize="12" fill={c} textAnchor="middle" fontWeight="600">|{F(v)}| = {F(Math.abs(v))}</text>
      </g>
    );
  };

  const oppV = r(-a);
  const oppIn = oppV >= lo - 1e-9 && oppV <= hi + 1e-9;
  const tagsClose = hop && Math.abs(X(a) - X(res)) < labLen * 7 + 8;

  // 读数
  let main, note;
  if (hop) {
    main = `${F(a)} ${op === '+' ? '+' : '−'} ${Fp(b)} = ${F(res)}`;
    const dist = F(Math.abs(delta));
    if (Math.abs(delta) < 1e-12) note = '跳 0：不动';
    else if (op === '-' && b < 0) note = `减去负数，掉头向右跳 ${dist}`;
    else if (op === '+' && b < 0) note = `加上负数，向左跳 ${dist}`;
    else note = `${delta > 0 ? '向右' : '向左'}跳 ${dist}`;
    const extra = [];
    if (opp) extra.push(`${F(a)} 的相反数是 ${F(oppV)}`);
    if (showAbsBar) extra.push(`|${F(a)}| = ${F(Math.abs(a))}，|${F(res)}| = ${F(Math.abs(res))}`);
    if (extra.length) note += '；' + extra.join('；');
  } else {
    const parts = [];
    if (opp) parts.push(`${F(a)} 的相反数是 ${F(oppV)}`);
    if (cfg.abs) parts.push(`|${F(a)}| = ${F(Math.abs(a))}`);
    main = parts.length ? parts.join('，') : `a = ${F(a)}`;
    note = a > 0 ? `${F(a)} 在 0 的右边，是正数` : a < 0 ? `${F(a)} 在 0 的左边，是负数` : '0 既不是正数，也不是负数';
    if (opp && a !== 0) note += `；${F(a)} 和 ${F(oppV)} 离 0 一样远`;
  }

  return (
    <Frame>
      <Svg w={W} h={H} svgRef={svgRef} style={{ touchAction: 'none' }}>
        {/* 数轴 */}
        <line x1={PAD - 12} x2={W - PAD + 12} y1={LY} y2={LY} stroke={K.ink} strokeWidth="1.6" />
        <path d={`M${W - PAD + 14} ${LY} l-8 -4.5 v9 z`} fill={K.ink} />
        {ticks.map(tk => (
          <g key={'t' + tk.v}>
            <line x1={X(tk.v)} x2={X(tk.v)} y1={LY - (tk.lab ? 7 : 4)} y2={LY + (tk.lab ? 7 : 4)} stroke={tk.lab ? K.ink : K.mute} strokeWidth={tk.lab ? 1.4 : 1} />
            {tk.lab && <text x={X(tk.v)} y={LY + 22} fontSize="12" fill={Math.abs(tk.v) < 1e-9 ? K.ink : K.mute} fontWeight={Math.abs(tk.v) < 1e-9 ? 700 : 400} textAnchor="middle">{F(tk.v)}</text>}
          </g>
        ))}

        {/* 相反数：原点像镜子 */}
        {opp && oppIn && Math.abs(a) > 1e-12 && (
          <g>
            {has0 && <path d={`M${X(Math.min(a, oppV))} ${LY - 12} H${X(Math.max(a, oppV))}`} stroke={K.blue} strokeWidth="1.5" strokeDasharray="4 4" fill="none" />}
            {has0 && <line x1={X(0)} x2={X(0)} y1={LY - 18} y2={LY - 6} stroke={K.blue} strokeWidth="1.5" />}
            <circle cx={X(oppV)} cy={LY} r={7} fill="#fff" stroke={K.blue} strokeWidth="2.5" />
            <text x={X(oppV)} y={LY - 20} fontSize="12" fill={K.blue} textAnchor="middle" fontWeight="600">相反数 {F(oppV)}</text>
          </g>
        )}

        {/* 跳的弧线 */}
        {arcs.map((A, i) => {
          const faint = t != null && i >= doneArcs;
          const dx = A.x2 - A.cx, dy = LY - A.cy, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
          const ah = `M${A.x2} ${LY} L${A.x2 - 8 * ux - 4 * uy} ${LY - 8 * uy + 4 * ux} L${A.x2 - 8 * ux + 4 * uy} ${LY - 8 * uy - 4 * ux} Z`;
          return (
            <g key={'h' + i} opacity={faint ? 0.25 : 1}>
              <path d={`M${A.x1} ${LY} Q${A.cx} ${A.cy} ${A.x2} ${LY}`} fill="none" stroke={col} strokeWidth="2" />
              <path d={ah} fill={col} />
            </g>
          );
        })}
        {arcs.length > 0 && (
          <text x={(X(a) + X(res)) / 2} y={Math.max(12, topY - 8)} fontSize="13" fill={col} textAnchor="middle" fontWeight="700">
            {delta > 0 ? '+' : '−'}{F(Math.abs(delta))}
          </text>
        )}

        {/* 起点、终点的数 */}
        <text x={X(a) + (tagsClose ? (a <= res ? -4 : 4) : 0)} y={LY + 40} fontSize="13" fill={K.acc} fontWeight="700" textAnchor={tagsClose ? (a <= res ? 'end' : 'start') : 'middle'}>{F(a)}</text>
        {hop && Math.abs(delta) > 1e-12 && <text x={X(res) + (tagsClose ? (res < a ? -4 : 4) : 0)} y={LY + 40} fontSize="13" fill={col} fontWeight="700" textAnchor={tagsClose ? (res < a ? 'end' : 'start') : 'middle'}>{F(res)}</text>}

        {/* 到 0 的距离 */}
        {showAbsBar && brace(a, LY + 58, K.acc, 'ba')}
        {showAbsBar && hop && brace(res, LY + 90, col, 'br')}

        {/* 可拖的点：终点在下，起点在上 */}
        {hop && Math.abs(delta) > 1e-12 && t == null && <Handle x={X(res)} y={LY} color={col} onPointerDown={drag('e')} />}
        <Handle x={X(a)} y={LY} color={K.acc} onPointerDown={drag('a')} />
        {jumper && <circle cx={jumper.x} cy={jumper.y} r={7} fill={col} stroke="#fff" strokeWidth="2" />}
      </Svg>

      <Readout>{main}</Readout>
      <Note>{note}</Note>

      <Slider label="a" value={a} min={r(lo)} max={r(hi)} step={step} onChange={v => { stop(); setAKeep(v); }} show={F} />
      {hop && <Slider label="b" value={clamp(b, bMin, bMax)} min={bMin} max={bMax} step={step} onChange={v => { stop(); setB(r(clamp(v, bMin, bMax))); }} show={F} />}
      <Row>
        {hop && <Btn on={op === '+'} onClick={() => changeOp('+')}>加 +</Btn>}
        {hop && <Btn on={op === '-'} onClick={() => changeOp('-')}>减 −</Btn>}
        {hop && <Btn onClick={play}>跳一跳</Btn>}
        {cfg.abs && <Btn on={absOn} onClick={() => setAbsOn(v => !v)}>到 0 的距离</Btn>}
      </Row>
    </Frame>
  );
}
