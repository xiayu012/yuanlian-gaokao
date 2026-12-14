'use client';
// 互动图 transform：图形的平移、旋转、轴对称（翻折）、位似（放大缩小）。
// 参数：shape（顶点 [[x,y],...]，默认 [[0,0],[3,0],[1,2]]），op "translate"/"rotate"/"reflect"/"scale"（默认 translate），grid（默认 true）。
// 原图的顶点都能拖；平移拖箭头，旋转/位似拖中心 O，翻折拖对称轴。按钮播放动画，可以重放。
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Frame, Svg, Readout, Note, Row, Btn, Slider, Handle, useDrag, K, num, clamp, fmt } from './common';

const OPS = ['translate', 'rotate', 'reflect', 'scale'];
const DEF = [[0, 0], [3, 0], [1, 2]];
const LET = 'ABCDEFGH';
const DEG = Math.PI / 180;
const W = 340;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const addv = (a, b) => [a[0] + b[0], a[1] + b[1]];
const mul = (a, k) => [a[0] * k, a[1] * k];
const len = a => Math.hypot(a[0], a[1]);
const rotP = (p, o, deg) => { const c = Math.cos(deg * DEG), s = Math.sin(deg * DEG), d = sub(p, o); return [o[0] + d[0] * c - d[1] * s, o[1] + d[0] * s + d[1] * c]; };
const area = ps => { let s = 0; for (let i = 0; i < ps.length; i++) s += ps[i][0] * ps[(i + 1) % ps.length][1] - ps[(i + 1) % ps.length][0] * ps[i][1]; return Math.abs(s) / 2; };
const ease = u => (u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2);

function cleanShape(s) {
  if (!Array.isArray(s)) return DEF;
  const pts = s.filter(v => Array.isArray(v) && v.length >= 2 && isFinite(+v[0]) && isFinite(+v[1]) && v[0] !== null && v[1] !== null)
    .map(v => [clamp(Math.round(+v[0] * 2) / 2, -10, 10), clamp(Math.round(+v[1] * 2) / 2, -10, 10)]).slice(0, 8);
  const uniq = [];
  pts.forEach(p => { if (!uniq.some(q => q[0] === p[0] && q[1] === p[1])) uniq.push(p); });
  return uniq.length >= 3 && area(uniq) > 0.1 ? uniq : DEF;
}

// 对称轴：v 竖直 x=c，h 水平 y=c，d 斜线 x−y=c
function axisInfo(ax) {
  if (ax.kind === 'h') return { n: [0, 1], s: p => p[1] - ax.c };
  if (ax.kind === 'd') return { n: [Math.SQRT1_2, -Math.SQRT1_2], s: p => (p[0] - p[1] - ax.c) * Math.SQRT1_2 };
  return { n: [1, 0], s: p => p[0] - ax.c };
}
function fold(p, ax, t) { // t=0 原位，t=1 对称点；中间像纸翻过去
  const { n, s } = axisInfo(ax); const d = s(p), foot = sub(p, mul(n, d));
  return addv(foot, mul(n, d * Math.cos(Math.PI * t)));
}
function defaultAxis(kind, pts) {
  if (kind === 'h') return { kind, c: Math.max(...pts.map(p => p[1])) + 1 };
  if (kind === 'd') return { kind, c: Math.max(...pts.map(p => p[0] - p[1])) + 1 };
  return { kind: 'v', c: Math.max(...pts.map(p => p[0])) + 1 };
}

// 等比例的坐标平面：把一组点框进来，宽 W，高在 [hMin, hMax] 之间
function fitPlane(ps, margin, hMin = 220, hMax = 360, pad = 18) {
  let x0 = Math.min(...ps.map(p => p[0])) - margin, x1 = Math.max(...ps.map(p => p[0])) + margin;
  let y0 = Math.min(...ps.map(p => p[1])) - margin, y1 = Math.max(...ps.map(p => p[1])) + margin;
  x0 = Math.floor(x0); x1 = Math.ceil(x1); y0 = Math.floor(y0); y1 = Math.ceil(y1);
  let s = (W - 2 * pad) / (x1 - x0), H = (y1 - y0) * s + 2 * pad;
  if (H > hMax) { s = (hMax - 2 * pad) / (y1 - y0); H = hMax; const need = (W - 2 * pad) / s, ex = (need - (x1 - x0)) / 2; x0 -= ex; x1 += ex; }
  else if (H < hMin) { H = hMin; const need = (H - 2 * pad) / s, ey = (need - (y1 - y0)) / 2; y0 -= ey; y1 += ey; }
  return { x0, x1, y0, y1, H, s, X: x => pad + (x - x0) * s, Y: y => H - pad - (y - y0) * s, ix: px => x0 + (px - pad) / s, iy: py => y0 + (H - pad - py) / s };
}

function useTween() {
  const raf = useRef(0);
  useEffect(() => () => { if (typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(raf.current); }, []);
  return useCallback((from, to, ms, set) => {
    cancelAnimationFrame(raf.current);
    const t0 = performance.now();
    const step = now => {
      const u = Math.min(1, (now - t0) / ms);
      set(from + (to - from) * ease(u));
      if (u < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  }, []);
}

const dirWords = (dx, dy) => {
  const a = [];
  if (dx) a.push(`向${dx > 0 ? '右' : '左'} ${Math.abs(dx)} 格`);
  if (dy) a.push(`向${dy > 0 ? '上' : '下'} ${Math.abs(dy)} 格`);
  return a.join('、') || '没有移动';
};

export default function Transform({ p = {} }) {
  p = p && typeof p === 'object' ? p : {};
  const op = OPS.includes(p.op) ? p.op : 'translate';
  const shape0 = useMemo(() => cleanShape(p.shape), [p.shape]);
  const grid = p.grid !== false && p.grid !== 'false' && p.grid !== 0;

  const [pts, setPts] = useState(shape0);
  const bx = shape0.map(q => q[0]), by = shape0.map(q => q[1]);
  const wid = Math.max(...bx) - Math.min(...bx);
  const vec0 = [Math.max(3, Math.ceil(wid) + 2), 0];
  const [vec, setVec] = useState(vec0);
  const [O, setO] = useState([0, 0]);
  const [axis, setAxis] = useState(() => defaultAxis('v', shape0));
  const [prog, setProg] = useState(0); // 平移、翻折的动画进度
  const [ang, setAng] = useState(0);
  const [k, setK] = useState(1);
  const tween = useTween();
  const clipId = 'tfc' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const st = useRef({}); st.current = { prog, ang, k };

  // 平面范围只在开始时算一次，拖动时坐标格不跳
  const PL = useMemo(() => {
    const all = [...shape0];
    let margin = 1.5;
    if (op === 'translate') { shape0.forEach(q => all.push(addv(q, vec0))); margin = 2; }
    if (op === 'rotate') { const R = Math.max(...shape0.map(q => len(q))) + 1; all.push([-R, -R], [R, R]); margin = 0.5; }
    if (op === 'reflect') { const ax = defaultAxis(axis.kind, shape0); shape0.forEach(q => all.push(fold(q, ax, 1))); margin = 1.5; }
    if (op === 'scale') { [-2, 3].forEach(kk => shape0.forEach(q => all.push(mul(q, kk)))); all.push([0, 0]); margin = 1; }
    return fitPlane(all, margin);
  }, [shape0, op, axis.kind]); // eslint-disable-line react-hooks/exhaustive-deps
  const H = PL.H;
  const inside = q => [clamp(q[0], Math.ceil(PL.x0), Math.floor(PL.x1)), clamp(q[1], Math.ceil(PL.y0), Math.floor(PL.y1))];

  const svgRef = useRef(null);
  const ptsRef = useRef(pts); ptsRef.current = pts;
  const axRef = useRef(axis); axRef.current = axis;
  const onMove = useCallback((id, pt) => {
    const q = inside([Math.round(PL.ix(pt.x)), Math.round(PL.iy(pt.y))]);
    if (typeof id === 'number') {
      setPts(prev => {
        if (prev.some((v, j) => j !== id && v[0] === q[0] && v[1] === q[1])) return prev;
        const next = prev.map((v, j) => (j === id ? q : v));
        return area(next) > 0.1 ? next : prev;
      });
    } else if (id === 'vec') { const a = ptsRef.current[0]; setVec([q[0] - a[0], q[1] - a[1]]); setProg(1); }
    else if (id === 'O') setO(q);
    else if (id === 'axis') {
      const ax = axRef.current;
      const c = ax.kind === 'v' ? q[0] : ax.kind === 'h' ? q[1] : Math.round(PL.ix(pt.x) - PL.iy(pt.y));
      setAxis({ kind: ax.kind, c }); setProg(1);
    }
  }, [PL]); // eslint-disable-line react-hooks/exhaustive-deps
  const drag = useDrag(svgRef, onMove);

  // ---------- 像 ----------
  let img;
  if (op === 'translate') img = pts.map(q => addv(q, mul(vec, prog)));
  else if (op === 'rotate') img = pts.map(q => rotP(q, O, ang));
  else if (op === 'reflect') img = pts.map(q => fold(q, axis, prog));
  else img = pts.map(q => addv(O, mul(sub(q, O), k)));

  const X = PL.X, Y = PL.Y, S = q => [X(q[0]), Y(q[1])];
  const polyStr = ps => ps.map(q => S(q).join(',')).join(' ');
  const cen = ps => mul(ps.reduce((s, q) => addv(s, q), [0, 0]), 1 / ps.length);
  const labels = (ps, prime, color) => {
    const c = cen(ps);
    return ps.map((q, i) => {
      let d = sub(q, c); const l = len(d) || 1; d = mul(d, 1 / l);
      const s = S(q);
      return <text key={(prime ? 'lp' : 'l') + i} x={s[0] + d[0] * 15} y={s[1] - d[1] * 15 + 5} fontSize="13.5" fontWeight="600" fill={color} textAnchor="middle">{LET[i] + (prime ? '′' : '')}</text>;
    });
  };

  // 网格
  const gridEls = [];
  if (grid) {
    for (let x = Math.ceil(PL.x0); x <= PL.x1; x++) gridEls.push(<line key={'gx' + x} x1={X(x)} x2={X(x)} y1={Y(PL.y0)} y2={Y(PL.y1)} stroke={K.grid} />);
    for (let y = Math.ceil(PL.y0); y <= PL.y1; y++) gridEls.push(<line key={'gy' + y} y1={Y(y)} y2={Y(y)} x1={X(PL.x0)} x2={X(PL.x1)} stroke={K.grid} />);
    if (op === 'scale') {
      gridEls.push(<line key="ax" x1={X(PL.x0)} x2={X(PL.x1)} y1={Y(0)} y2={Y(0)} stroke={K.mute} strokeWidth="1.2" />);
      gridEls.push(<line key="ay" x1={X(0)} x2={X(0)} y1={Y(PL.y0)} y2={Y(PL.y1)} stroke={K.mute} strokeWidth="1.2" />);
    }
  }

  const extra = []; // 辅助线
  const A = pts[0], A2 = img[0];
  let main = '', note = '', note2 = '';

  if (op === 'translate') {
    const tip = addv(A, vec), sa = S(A), sb = S(tip);
    if (prog > 0.001) img.forEach((q, i) => { const s1 = S(pts[i]), s2 = S(q); extra.push(<line key={'tr' + i} x1={s1[0]} y1={s1[1]} x2={s2[0]} y2={s2[1]} stroke={K.warm} strokeWidth="1.4" strokeDasharray="4 4" />); });
    // 箭头（平移的方向和距离）
    const d = sub(sb, sa), l = len(d);
    if (l > 1) {
      const u = mul(d, 1 / l), nn = [-u[1], u[0]], h = sub(sb, mul(u, 11));
      extra.push(<line key="arr" x1={sa[0]} y1={sa[1]} x2={h[0]} y2={h[1]} stroke={K.blue} strokeWidth="2.5" />);
      extra.push(<polygon key="arrh" points={`${sb[0]},${sb[1]} ${h[0] + nn[0] * 6},${h[1] + nn[1] * 6} ${h[0] - nn[0] * 6},${h[1] - nn[1] * 6}`} fill={K.blue} />);
    }
    const [dx, dy] = vec;
    const dl = len(vec);
    main = prog > 0.999 ? `${dirWords(dx, dy)}` : '点“平移”，或拖蓝色箭头';
    if (prog > 0.999) {
      note = dx && dy ? `每个点都走了 ${fmt(dl, 1)} 格（同方向、同距离）` : `每个顶点都走了 ${Math.abs(dx || dy)} 格`;
      const gapX = Math.abs(dx) - wid, hgt = Math.max(...by) - Math.min(...by);
      if (!dy && gapX > 0) note2 = `两个图形中间空 ${fmt(gapX)} 格，平移的却是 ${Math.abs(dx)} 格`;
      else if (!dx && Math.abs(dy) - hgt > 0) note2 = `两个图形中间空 ${fmt(Math.abs(dy) - hgt)} 格，平移的却是 ${Math.abs(dy)} 格`;
      else note2 = '形状、大小、方向都没变，只是位置变了';
    }
  } else if (op === 'rotate') {
    const ref = pts.findIndex(q => len(sub(q, O)) > 0.1);
    const so = S(O);
    // 每个顶点走过的弧
    if (ang > 0.5) pts.forEach((q, i) => {
      const r = len(sub(q, O)); if (r < 0.1) return;
      const a0 = Math.atan2(q[1] - O[1], q[0] - O[0]);
      const arc = []; const m = Math.max(6, Math.round(ang / 6));
      for (let j = 0; j <= m; j++) { const t = a0 + ang * DEG * j / m; arc.push([X(O[0] + r * Math.cos(t)), Y(O[1] + r * Math.sin(t))].join(',')); }
      extra.push(<polyline key={'arc' + i} points={arc.join(' ')} fill="none" stroke={i === ref ? K.warm : K.mute} strokeWidth={i === ref ? 1.8 : 1.2} strokeDasharray="4 4" />);
    });
    if (ref >= 0) {
      const s1 = S(pts[ref]), s2 = S(img[ref]);
      extra.push(<line key="oa" x1={so[0]} y1={so[1]} x2={s1[0]} y2={s1[1]} stroke={K.warm} strokeWidth="2" />);
      if (ang > 0.5) extra.push(<line key="oa2" x1={so[0]} y1={so[1]} x2={s2[0]} y2={s2[1]} stroke={K.warm} strokeWidth="2" />);
      if (ang > 0.5 && ang < 359.5) {
        const a0 = Math.atan2(pts[ref][1] - O[1], pts[ref][0] - O[0]), arc = [], rr = 20;
        for (let j = 0; j <= 16; j++) { const t = a0 + ang * DEG * j / 16; arc.push([so[0] + rr * Math.cos(t), so[1] - rr * Math.sin(t)].join(',')); }
        extra.push(<polyline key="angarc" points={arc.join(' ')} fill="none" stroke={K.warm} strokeWidth="1.8" />);
        const tm = a0 + ang * DEG / 2;
        extra.push(<text key="angt" x={so[0] + 36 * Math.cos(tm)} y={so[1] - 36 * Math.sin(tm) + 4} fontSize="12" fill={K.warm} fontWeight="600" textAnchor="middle">{Math.round(ang)}°</text>);
      }
    }
    const L = ref >= 0 ? LET[ref] : 'A', dd = ref >= 0 ? len(sub(pts[ref], O)) : 0;
    const a = Math.round(ang);
    main = a === 0 ? '点“转 90°”，或拖动滑块' : a >= 360 ? '转了 360°，回到原位' : `绕 O 逆时针转 ${a}°`;
    if (a > 0 && a < 360 && ref >= 0) note = `O${L} = O${L}′ = ${fmt(dd, 1)}，∠${L}O${L}′ = ${a}°`;
    if (a > 0) note2 = '形状、大小不变，方向变了；O 一直不动';
  } else if (op === 'reflect') {
    // 对称轴
    const { n } = axisInfo(axis);
    const span = (PL.x1 - PL.x0) + (PL.y1 - PL.y0);
    let p1, p2, hp;
    if (axis.kind === 'v') { p1 = [axis.c, PL.y0]; p2 = [axis.c, PL.y1]; hp = [axis.c, PL.y1 - 0.8]; }
    else if (axis.kind === 'h') { p1 = [PL.x0, axis.c]; p2 = [PL.x1, axis.c]; hp = [PL.x1 - 0.8, axis.c]; }
    else { p1 = [axis.c - span, -span]; p2 = [axis.c + span, span]; const yy = PL.y1 - 1; hp = [axis.c + yy, yy]; if (hp[0] > PL.x1 - 0.5) hp = [PL.x1 - 1, PL.x1 - 1 - axis.c]; }
    const s1 = S(p1), s2 = S(p2);
    extra.push(<line key="axis" x1={s1[0]} y1={s1[1]} x2={s2[0]} y2={s2[1]} stroke={K.blue} strokeWidth="2" strokeDasharray="8 5" />);
    extra.push({ handle: hp });
    // 对应点连线
    const { s } = axisInfo(axis);
    const ref = pts.reduce((b, q, i) => (Math.abs(s(q)) > Math.abs(s(pts[b])) ? i : b), 0);
    if (prog > 0.999) {
      img.forEach((q, i) => {
        const a1 = S(pts[i]), a2 = S(q);
        extra.push(<line key={'rl' + i} x1={a1[0]} y1={a1[1]} x2={a2[0]} y2={a2[1]} stroke={i === ref ? K.warm : K.mute} strokeWidth={i === ref ? 1.8 : 1.1} strokeDasharray="4 4" />);
      });
      const d = s(pts[ref]);
      if (Math.abs(d) > 0.05) {
        const foot = sub(pts[ref], mul(n, d)), u = mul(n, Math.sign(d)), t = [-n[1], n[0]], e = 9 / PL.s;
        const c1 = addv(foot, mul(u, e)), c2 = addv(c1, mul(t, e)), c3 = addv(foot, mul(t, e));
        extra.push(<polyline key="perp" points={[c1, c2, c3].map(q => S(q).join(',')).join(' ')} fill="none" stroke={K.warm} strokeWidth="1.5" />);
      }
    }
    const L = LET[ref], d = Math.abs(s(pts[ref]));
    const unit = axis.kind === 'd' ? '' : ' 格';
    main = prog < 0.001 ? '点“翻折”，看图形翻过去' : prog > 0.999 ? `${L} 到对称轴 ${fmt(d, 1)}${unit}，${L}′ 也是 ${fmt(d, 1)}${unit}` : '翻……';
    if (prog > 0.999) { note = `${L}${L}′ ⊥ 对称轴，并且被对称轴平分`; note2 = axis.kind === 'v' ? '形状、大小不变，左右反过来了' : axis.kind === 'h' ? '形状、大小不变，上下反过来了' : '形状、大小不变，翻到了对称轴另一边'; }
  } else {
    // 位似：从中心 O 出发的射线
    const so = S(O);
    pts.forEach((q, i) => {
      const far = Math.abs(k) >= 1 ? img[i] : q, f = S(far);
      extra.push(<line key={'ray' + i} x1={so[0]} y1={so[1]} x2={f[0]} y2={f[1]} stroke={K.mute} strokeWidth="1.1" strokeDasharray="4 4" />);
      if (k < 0) { const s1 = S(q); extra.push(<line key={'ray2' + i} x1={so[0]} y1={so[1]} x2={s1[0]} y2={s1[1]} stroke={K.mute} strokeWidth="1.1" strokeDasharray="4 4" />); }
    });
    const kk = Math.round(k * 100) / 100, ak = Math.abs(kk);
    const a0 = area(pts), a1 = area(img);
    const kt = fmt(kk);
    if (Math.abs(kk) < 0.01) main = 'k = 0 时缩成了一个点';
    else if (kk === 1) main = 'k = 1：和原来一样大';
    else main = `k = ${kt}：${kk < 0 ? '在 O 的另一侧，' : ''}边长 × ${fmt(ak)}，面积 × ${fmt(ak * ak)}`;
    if (Math.abs(kk) >= 0.01 && kk !== 1) {
      note = `面积 ${fmt(a0)} → ${fmt(a1)}`;
      const fmtP = q => `(${fmt(q[0])}, ${fmt(q[1])})`;
      note2 = O[0] === 0 && O[1] === 0 ? `A${fmtP(A)} → A′${fmtP(A2)}：坐标都乘 ${kt}` : `OA′ = ${fmt(ak)} × OA，对应边平行`;
    }
  }

  const play = () => {
    if (op === 'translate' || op === 'reflect') { setProg(0); tween(0, 1, op === 'reflect' ? 1100 : 900, setProg); }
    else if (op === 'rotate') { const from = st.current.ang >= 359.5 ? 0 : st.current.ang; const to = Math.min(360, Math.floor(from / 90 + 1e-6) * 90 + 90); tween(from, to, 800, setAng); }
  };
  const scaleTo = t => tween(st.current.k, t, 700, v => setK(Math.round(v * 100) / 100));
  const reset = () => {
    setPts(shape0); setO([0, 0]); setVec(vec0); setAxis(defaultAxis('v', shape0)); setProg(0); setAng(0); setK(1);
  };
  const setAxisKind = kind => { setAxis(defaultAxis(kind, pts)); setProg(0); tween(0, 1, 1100, setProg); };

  const axisHandle = extra.find(e => e && e.handle);
  const extraEls = extra.filter(e => !(e && e.handle));
  const showImg = op === 'rotate' ? ang > 0.5 : op === 'scale' ? Math.abs(k - 1) > 0.001 : prog > 0.001;
  const imgPoly = Math.abs(k) < 0.01 && op === 'scale' ? null : polyStr(img);

  return (
    <Frame>
      <Svg w={W} h={H} svgRef={svgRef}>
        <defs><clipPath id={clipId}><rect x={X(PL.x0)} y={Y(PL.y1)} width={X(PL.x1) - X(PL.x0)} height={Y(PL.y0) - Y(PL.y1)} /></clipPath></defs>
        <g clipPath={`url(#${clipId})`}>
          {gridEls}
          <polygon points={polyStr(pts)} fill={K.soft} stroke={K.acc} strokeWidth="2.5" strokeLinejoin="round" opacity={showImg ? 0.95 : 1} />
          {extraEls}
          {showImg && imgPoly && <polygon points={imgPoly} fill={K.warmSoft} fillOpacity="0.85" stroke={K.warm} strokeWidth="2.5" strokeLinejoin="round" />}
          {showImg && op === 'scale' && Math.abs(k) < 0.01 && <circle cx={X(O[0])} cy={Y(O[1])} r="4" fill={K.warm} />}
          {labels(pts, false, K.acc)}
          {showImg && (op !== 'scale' || Math.abs(k) >= 0.01) && labels(img, true, K.warm)}
        </g>
        {pts.map((q, i) => <Handle key={'h' + i} x={X(q[0])} y={Y(q[1])} r={5} onPointerDown={drag(i)} />)}
        {op === 'translate' && <Handle x={X(A[0] + vec[0])} y={Y(A[1] + vec[1])} color={K.blue} r={6} onPointerDown={drag('vec')} />}
        {(op === 'rotate' || op === 'scale') && <Handle x={X(O[0])} y={Y(O[1])} color={K.ink} r={5} label="O" onPointerDown={drag('O')} />}
        {op === 'reflect' && axisHandle && <Handle x={X(axisHandle.handle[0])} y={Y(axisHandle.handle[1])} color={K.blue} r={6} onPointerDown={drag('axis')} />}
      </Svg>
      <Readout>{main}</Readout>
      {note && <Note>{note}</Note>}
      {note2 && <Note>{note2}</Note>}
      {op === 'rotate' && <Slider label="角度" value={Math.round(ang)} min={0} max={360} step={5} onChange={v => setAng(v)} show={v => v + '°'} />}
      {op === 'scale' && <Slider label="k" value={k} min={-2} max={3} step={0.5} onChange={v => setK(v)} />}
      <Row>
        {op === 'translate' && <Btn onClick={play}>平移</Btn>}
        {op === 'rotate' && <Btn onClick={play}>转 90°</Btn>}
        {op === 'reflect' && <Btn onClick={play}>翻折</Btn>}
        {op === 'reflect' && <Btn on={axis.kind === 'v'} onClick={() => setAxisKind('v')}>竖轴</Btn>}
        {op === 'reflect' && <Btn on={axis.kind === 'h'} onClick={() => setAxisKind('h')}>横轴</Btn>}
        {op === 'reflect' && <Btn on={axis.kind === 'd'} onClick={() => setAxisKind('d')}>斜轴</Btn>}
        {op === 'scale' && <Btn on={k === 2} onClick={() => scaleTo(2)}>放大 2:1</Btn>}
        {op === 'scale' && <Btn on={k === 0.5} onClick={() => scaleTo(0.5)}>缩小 1:2</Btn>}
        <Btn onClick={reset}>还原</Btn>
      </Row>
    </Frame>
  );
}
