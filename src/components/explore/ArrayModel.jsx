'use client';
// 点阵与面积模型：乘法意义、乘法分配律、两位数乘法、(a+b)(c+d)。
// 参数 r(3) c(4) max(10) mode("dots"/"area") a(23) b(14) algebra(false)
import { useCallback, useRef, useState } from 'react';
import { K, num, clamp, fmt, Frame, Svg, Readout, Note, Row, Btn, Slider, Handle, useDrag } from './common';

const W = 360;
const int = (v, d, lo, hi) => { const x = Math.round(num(v, d)); return Number.isFinite(x) ? clamp(x, lo, hi) : d; };
const fill3 = [K.soft, K.warmSoft, K.blueSoft, '#efe6f4'];
const ink3 = [K.acc, K.warm, K.blue, '#8e44ad'];

// 按位拆开：145 → [100, 40, 5]，305 → [300, 5]
function places(n) {
  const out = []; let pw = 1, x = Math.abs(Math.round(n));
  while (x > 0) { const d = x % 10; if (d) out.unshift(d * pw); x = Math.floor(x / 10); pw *= 10; }
  return out.length ? out : [0];
}
// 把总长 L 像素按各段的数值分配，每段至少 minPx
function sizes(parts, L, minPx) {
  const tot = parts.reduce((s, v) => s + v, 0) || 1;
  let px = parts.map(v => (v / tot) * L);
  const small = px.map(v => v < minPx);
  const nSmall = small.filter(Boolean).length;
  if (nSmall && nSmall < parts.length) {
    const rest = L - nSmall * minPx, bigTot = parts.reduce((s, v, i) => s + (small[i] ? 0 : v), 0) || 1;
    px = parts.map((v, i) => (small[i] ? minPx : (v / bigTot) * rest));
  }
  return px;
}

// —— 点阵 ——
function Dots({ q }) {
  const max = int(q.max, 10, 1, 20);
  const [r, setR] = useState(int(q.r, 3, 1, max));
  const [c, setC] = useState(int(q.c, 4, 1, max));
  const [cut, setCut] = useState(null); // 切一刀：上面几行
  const svgRef = useRef(null);
  const sp = Math.min(32, 276 / max), dr = Math.min(9, sp * 0.3);
  const X0 = 46 + sp / 2, Y0 = 22 + sp / 2;
  const H = Y0 + (max - 0.5) * sp + 14;
  const k = cut == null ? null : clamp(cut, 1, Math.max(1, r - 1));

  const st = useRef({}); st.current = { r };
  const onMove = useCallback((id, pt) => {
    if (id === 'corner') {
      const nc = clamp(Math.round((pt.x - X0 + sp / 2) / sp), 1, max), nr = clamp(Math.round((pt.y - Y0 + sp / 2) / sp), 1, max);
      setC(nc); setR(nr);
    } else if (id === 'cut') {
      const rr = st.current.r;
      setCut(clamp(Math.round((pt.y - Y0 + sp / 2) / sp), 1, Math.max(1, rr - 1)));
    }
  }, [X0, sp, max]);
  const drag = useDrag(svgRef, onMove);

  const dots = [];
  for (let i = 0; i < max; i++) for (let j = 0; j < max; j++) {
    const on = i < r && j < c;
    const color = !on ? null : k != null && r > 1 && i >= k ? K.warm : K.acc;
    dots.push(<circle key={i + '_' + j} cx={X0 + j * sp} cy={Y0 + i * sp} r={on ? dr : Math.max(1.5, dr * 0.35)} fill={on ? color : K.line} />);
  }
  const bx = X0 - sp / 2, by = Y0 - sp / 2;
  const canCut = r > 1;
  const cy = k != null && canCut ? Y0 + (k - 0.5) * sp : null;

  let main = `${r} × ${c} = ${r * c}`, note = `${r} 行，每行 ${c} 个，一共 ${r * c} 个`;
  if (k != null && canCut) {
    const r2 = r - k;
    main = `(${k} + ${r2}) × ${c} = ${k * c} + ${r2 * c} = ${r * c}`;
    note = `上面 ${k} 行是 ${k}×${c}，下面 ${r2} 行是 ${r2}×${c}，合起来还是 ${r}×${c}`;
  }

  return (
    <Frame>
      <Svg w={W} h={H} svgRef={svgRef} style={{ touchAction: 'none' }}>
        <rect x={bx} y={by} width={c * sp} height={r * sp} rx="6" fill={K.soft} opacity="0.55" stroke={K.acc} strokeWidth="1.5" />
        {dots}
        <text x={bx + (c * sp) / 2} y={by - 4} fontSize="13" fill={K.ink} textAnchor="middle" fontWeight="600">每行 {c} 个</text>
        <text x={bx - 6} y={by + (r * sp) / 2 + 4} fontSize="13" fill={K.ink} textAnchor="end" fontWeight="600">{r} 行</text>
        {cy != null && (
          <g>
            <line x1={bx - 4} x2={bx + c * sp + 4} y1={cy} y2={cy} stroke={K.warm} strokeWidth="2.5" strokeDasharray="6 4" />
            <text x={bx + c * sp + 10} y={Y0 + ((k - 1) * sp) / 2 + 4} fontSize="12" fill={K.acc} fontWeight="600">{k}×{c}</text>
            <text x={bx + c * sp + 10} y={Y0 + ((k + r - 1) * sp) / 2 + 4} fontSize="12" fill={K.warm} fontWeight="600">{r - k}×{c}</text>
            <Handle x={bx + c * sp + 4} y={cy} color={K.warm} r={6} onPointerDown={drag('cut')} />
          </g>
        )}
        <Handle x={bx + c * sp} y={by + r * sp} onPointerDown={drag('corner')} />
      </Svg>
      <Readout>{main}</Readout>
      <Note>{note}</Note>
      <Slider label="行" value={r} min={1} max={max} onChange={setR} />
      <Slider label="列" value={c} min={1} max={max} onChange={setC} />
      <Row>
        <Btn on={k != null} onClick={() => setCut(v => (v == null ? Math.ceil(r / 2) : null))}>切一刀</Btn>
        <Btn onClick={() => { setR(c); setC(r); }}>转过来</Btn>
      </Row>
    </Frame>
  );
}

// —— 面积模型 ——
function Area({ q }) {
  const algebra = q.algebra === true || q.algebra === 'true' || q.algebra === 1;
  const a0 = int(q.a, 23, 1, 9999), b0 = int(q.b, 14, 1, 9999);
  // 代数：长 = a + b，宽 = c + d，四个数各自可拖
  const two = n => { const pl = places(n); return pl.length >= 2 ? [pl[0], n - pl[0]] : [Math.max(1, Math.round(n / 2)), Math.max(1, n - Math.round(n / 2))]; };
  const [A, setA] = useState(a0);
  const [B, setB] = useState(b0);
  const [alg, setAlg] = useState(() => { const [x, y] = two(a0), [z, w] = two(b0); return { a: x, b: y, c: z, d: w }; });
  const [sq, setSq] = useState(false); // c = a, d = b
  const pa0 = places(a0).length > 1, pb0 = places(b0).length > 1;
  const [splitA, setSplitA] = useState(pa0 && !pb0);
  const [splitB, setSplitB] = useState(pb0 && !pa0);

  const lim = n => Math.max(99, 10 ** String(n).length - 1);
  const aMax = lim(a0), bMax = lim(b0);

  let cols, rows, colLab, rowLab;
  if (algebra) {
    const g = sq ? { ...alg, c: alg.a, d: alg.b } : alg;
    cols = [g.a, g.b]; rows = [g.c, g.d]; colLab = ['a', 'b']; rowLab = sq ? ['a', 'b'] : ['c', 'd'];
  } else {
    cols = splitA ? places(A) : [A]; rows = splitB ? places(B) : [B];
    colLab = cols.map(String); rowLab = rows.map(String);
  }
  const T0 = 30, BW = algebra && sq ? 220 : W - 62 - 14, L0 = algebra && sq ? (W - 220) / 2 + 10 : 62;
  const totC = cols.reduce((s, v) => s + v, 0), totR = rows.reduce((s, v) => s + v, 0);
  // 高度：按比例，但限制在 110~220 之间（太扁的长方形看不清）
  const BH = algebra && sq ? 220 : algebra ? clamp((BW * totR) / totC, 120, 230) : clamp((BW * totR) / totC, 110, 220);
  const cw = sizes(cols, BW, 34), rh = sizes(rows, BH, 30);
  const xs = cw.reduce((acc, w) => [...acc, acc[acc.length - 1] + w], [L0]);
  const ys = rh.reduce((acc, h) => [...acc, acc[acc.length - 1] + h], [T0]);
  const H = T0 + BH + 12;

  const pieces = [];
  rows.forEach((rv, i) => cols.forEach((cv, j) => {
    const x = xs[j], y = ys[i], w = cw[j], h = rh[i];
    const val = rv * cv;
    const sym = algebra ? (colLab[j] === rowLab[i] ? colLab[j] + '²' : colLab[j] + rowLab[i]) : null;
    const big = w >= 46 && h >= 34;
    pieces.push(
      <g key={i + '_' + j}>
        <rect x={x} y={y} width={w} height={h} fill={fill3[(i + j) % 4]} stroke={K.ink} strokeWidth="1.5" />
        {algebra ? (
          <>
            <text x={x + w / 2} y={y + h / 2 + (w >= 30 && h >= 34 ? -2 : 5)} fontSize="16" fontWeight="700" fill={K.ink} textAnchor="middle">{sym}</text>
            {w >= 30 && h >= 34 && <text x={x + w / 2} y={y + h / 2 + 16} fontSize="12" fill={K.mute} textAnchor="middle">{fmt(val)}</text>}
          </>
        ) : big ? (
          <>
            <text x={x + w / 2} y={y + h / 2 - 3} fontSize="12" fill={K.mute} textAnchor="middle">{cv}×{rv}</text>
            <text x={x + w / 2} y={y + h / 2 + 14} fontSize="15" fontWeight="700" fill={K.ink} textAnchor="middle">{fmt(val)}</text>
          </>
        ) : (
          <text x={x + w / 2} y={y + h / 2 + 5} fontSize={w >= 30 ? 12 : 10} fontWeight="700" fill={K.ink} textAnchor="middle">{fmt(val)}</text>
        )}
      </g>
    );
  }));

  let main, note;
  const total = totC * totR;
  if (algebra) {
    const g = sq ? { ...alg, c: alg.a, d: alg.b } : alg;
    main = sq ? '(a+b)² = a² + 2ab + b²' : '(a+b)(c+d) = ac + ad + bc + bd';
    const t = [g.a * g.c, g.b * g.c, g.a * g.d, g.b * g.d];
    note = sq
      ? `(${g.a}+${g.b})² = ${t[0]} + 2×${t[1]} + ${t[3]} = ${total}`
      : `(${g.a}+${g.b})(${g.c}+${g.d}) = ${t[0]} + ${t[2]} + ${t[1]} + ${t[3]} = ${total}`;
  } else {
    const terms = [];
    rows.forEach(rv => cols.forEach(cv => terms.push(rv * cv)));
    const pa = cols.length > 1, pb = rows.length > 1;
    if (!pa && !pb) {
      main = `${A} × ${B} = ${total}`;
      note = places(A).length > 1 || places(B).length > 1 ? '点下面的按钮，按位拆开' : `长 ${A}，宽 ${B}`;
    } else if (pa && !pb) {
      main = `${terms.join(' + ')} = ${total}`;
      note = `(${cols.join(' + ')}) × ${B}，每块的宽都是 ${B}`;
    } else if (!pa && pb) {
      main = `${terms.join(' + ')} = ${total}`;
      note = `${A} × (${rows.join(' + ')})，每块的长都是 ${A}`;
    } else {
      main = terms.length <= 4 ? `${terms.join(' + ')} = ${total}` : `${rows.map(rv => rv * A).join(' + ')} = ${total}`;
      note = terms.length <= 4
        ? `(${cols.join(' + ')}) × (${rows.join(' + ')})，每一项乘每一项`
        : `${rows.map(rv => `${A}×${rv}`).join('，')}（每一条）`;
    }
  }

  const algMax = useRef(null);
  if (!algMax.current) algMax.current = { a: Math.max(20, 2 * alg.a), b: Math.max(20, 2 * alg.b), c: Math.max(20, 2 * alg.c), d: Math.max(20, 2 * alg.d) };

  return (
    <Frame>
      <Svg w={W} h={H}>
        {pieces}
        {/* 上边：长的各段 */}
        {cols.map((v, j) => (
          <g key={'c' + j}>
            <line x1={xs[j] + 2} x2={xs[j + 1] - 2} y1={T0 - 12} y2={T0 - 12} stroke={ink3[j % 4]} strokeWidth="2" />
            <text x={(xs[j] + xs[j + 1]) / 2} y={T0 - 17} fontSize="13" fontWeight="700" fill={ink3[j % 4]} textAnchor="middle">{algebra ? colLab[j] : v}</text>
          </g>
        ))}
        {/* 左边：宽的各段 */}
        {rows.map((v, i) => (
          <g key={'r' + i}>
            <line x1={L0 - 10} x2={L0 - 10} y1={ys[i] + 2} y2={ys[i + 1] - 2} stroke={ink3[(i + 2) % 4]} strokeWidth="2" />
            <text x={L0 - 15} y={(ys[i] + ys[i + 1]) / 2 + 5} fontSize="13" fontWeight="700" fill={ink3[(i + 2) % 4]} textAnchor="end">{algebra ? rowLab[i] : v}</text>
          </g>
        ))}
      </Svg>
      <Readout>{main}</Readout>
      <Note>{note}</Note>
      {algebra ? (
        <>
          {['a', 'b', ...(sq ? [] : ['c', 'd'])].map(key => (
            <Slider key={key} label={key} value={alg[key]} min={1} max={algMax.current[key]} onChange={v => setAlg(o => ({ ...o, [key]: v }))} />
          ))}
          <Row>
            <Btn on={!sq} onClick={() => setSq(false)}>(a+b)(c+d)</Btn>
            <Btn on={sq} onClick={() => setSq(true)}>c = a，d = b</Btn>
          </Row>
        </>
      ) : (
        <>
          <Slider label="长" value={A} min={1} max={aMax} onChange={setA} />
          <Slider label="宽" value={B} min={1} max={bMax} onChange={setB} />
          <Row>
            {places(A).length > 1 && <Btn on={splitA} onClick={() => setSplitA(v => !v)}>拆开 {A}</Btn>}
            {places(B).length > 1 && <Btn on={splitB} onClick={() => setSplitB(v => !v)}>拆开 {B}</Btn>}
          </Row>
        </>
      )}
    </Frame>
  );
}

export default function ArrayModel({ p }) {
  const q = p && typeof p === 'object' ? p : {};
  const mode = q.mode === 'area' || (q.mode == null && (q.algebra === true || q.a != null || q.b != null) && q.r == null && q.c == null) ? 'area' : 'dots';
  return mode === 'area' ? <Area q={q} /> : <Dots q={q} />;
}
