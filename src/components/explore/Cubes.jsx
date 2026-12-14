'use client';
// 互动图 cubes：观察物体、三视图。
// 参数：cubes：[[x,y,z],...] 小正方体位置（x 向右，y 向后，z 向上），默认一个 L 形。
// 拖动转一转；按钮“正面/左面/上面”先把立体转到那个方向，再画出看到的平面图（一格一格的正方形）。
// “拿走一块/添上一块”后点方块，可以改搭法，看视图变不变。
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Frame, Svg, Readout, Note, Row, Btn, K, clamp, toSvg } from './common';

const W = 340, H = 280;
const DEF = [[0, 0, 0], [1, 0, 0], [2, 0, 0], [0, 0, 1], [0, 0, 2]];
const MAXN = 40, MAXD = 6;
const HOME = { yaw: -32, pitch: 26 };
const VIEWS = { front: { yaw: 0, pitch: 0, name: '正面' }, left: { yaw: 90, pitch: 0, name: '左面' }, top: { yaw: 0, pitch: 90, name: '上面' } };
const DEG = Math.PI / 180;
const ease = u => (u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2);
const key = c => c.join(',');

function normalize(list) {
  if (!list.length) return list;
  const m = [0, 1, 2].map(k => Math.min(...list.map(c => c[k])));
  return list.map(c => [c[0] - m[0], c[1] - m[1], c[2] - m[2]]);
}
function clean(raw) {
  if (!Array.isArray(raw)) return DEF;
  const out = [], seen = new Set();
  for (const c of raw) {
    if (!Array.isArray(c) || c.length < 3) continue;
    const v = c.slice(0, 3).map(x => Math.round(+x));
    if (v.some(x => !isFinite(x))) continue;
    const q = v.map(x => clamp(x, -20, 20));
    if (seen.has(key(q))) continue;
    seen.add(key(q)); out.push(q);
    if (out.length >= MAXN) break;
  }
  if (!out.length) return DEF;
  const n = normalize(out);
  return n.every(c => c.every(x => x < 10)) ? n : DEF;
}

// 6 个面：法向量和 4 个角（相对小方块的 (x,y,z)）
const FACES = [
  { n: [1, 0, 0], q: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], fill: K.line },
  { n: [-1, 0, 0], q: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], fill: K.line },
  { n: [0, 1, 0], q: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], fill: '#fff' },
  { n: [0, -1, 0], q: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], fill: '#fff' },
  { n: [0, 0, 1], q: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], fill: K.soft },
  { n: [0, 0, -1], q: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]], fill: K.soft },
];

function camera(yaw, pitch) {
  const t = yaw * DEG, f = pitch * DEG, ct = Math.cos(t), st = Math.sin(t), cf = Math.cos(f), sf = Math.sin(f);
  return {
    P: p => { const x = p[0] * ct - p[1] * st, y = p[0] * st + p[1] * ct; return [x, y * sf + p[2] * cf, y * cf - p[2] * sf]; },
    d: [st * cf, ct * cf, -sf],
  };
}

// 平面视图：每格是否有方块
function flatView(cubes, view) {
  const mx = Math.max(...cubes.map(c => c[0])), my = Math.max(...cubes.map(c => c[1])), mz = Math.max(...cubes.map(c => c[2]));
  let cols, rows, cell;
  if (view === 'front') { cols = mx + 1; rows = mz + 1; cell = c => [c[0], c[2]]; }
  else if (view === 'left') { cols = my + 1; rows = mz + 1; cell = c => [my - c[1], c[2]]; }
  else { cols = mx + 1; rows = my + 1; cell = c => [c[0], c[1]]; }
  const on = new Set(cubes.map(c => key(cell(c))));
  return { cols, rows, on };
}

export default function Cubes({ p = {} }) {
  p = p && typeof p === 'object' ? p : {};
  const start = useMemo(() => clean(p.cubes), [p.cubes]);
  const [cubes, setCubes] = useState(start);
  const [cam, setCam] = useState(HOME);
  const [view, setView] = useState('3d'); // 3d / front / left / top
  const [flat, setFlat] = useState(false);
  const [edit, setEdit] = useState(null); // null / add / remove
  const [msg, setMsg] = useState('');
  const svgRef = useRef(null);
  const camRef = useRef(cam); camRef.current = cam;
  const raf = useRef(0);
  const gesture = useRef(null);
  useEffect(() => () => { if (typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(raf.current); }, []);

  const turnTo = useCallback((target, done) => {
    cancelAnimationFrame(raf.current);
    const from = camRef.current;
    let dy = ((target.yaw - from.yaw) % 360 + 540) % 360 - 180;
    const t0 = performance.now(), ms = 550;
    const step = now => {
      const u = Math.min(1, (now - t0) / ms), e = ease(u);
      setCam({ yaw: from.yaw + dy * e, pitch: from.pitch + (target.pitch - from.pitch) * e });
      if (u < 1) raf.current = requestAnimationFrame(step); else done && done();
    };
    raf.current = requestAnimationFrame(step);
  }, []);

  const pick = v => {
    setMsg('');
    if (v === '3d') { setView('3d'); setFlat(false); turnTo(HOME); return; }
    setView(v); setFlat(false); setEdit(null);
    turnTo(VIEWS[v], () => setFlat(true));
  };

  // ---------- 改搭法 ----------
  const has = (list, c) => list.some(d => d[0] === c[0] && d[1] === c[1] && d[2] === c[2]);
  const act = (ci, fi) => {
    const c = cubes[ci]; if (!c) return;
    if (edit === 'remove') {
      if (cubes.length <= 1) { setMsg('至少留一块'); return; }
      if (has(cubes, [c[0], c[1], c[2] + 1])) { setMsg('上面还压着方块，先拿上面的'); return; }
      setCubes(normalize(cubes.filter((_, i) => i !== ci))); setMsg('拿走了一块');
    } else if (edit === 'add') {
      const n = FACES[fi].n, q = [c[0] + n[0], c[1] + n[1], c[2] + n[2]];
      if (q[2] < 0) { setMsg('不能放到桌子下面'); return; }
      if (q[2] > 0 && !has(cubes, [q[0], q[1], q[2] - 1])) { setMsg('下面是空的，放不稳'); return; }
      if (cubes.length >= MAXN) { setMsg('方块太多了'); return; }
      const next = normalize([...cubes, q]);
      if (next.some(d => d.some(x => x >= MAXD))) { setMsg('太大了，放不下'); return; }
      setCubes(next); setMsg('添上了一块');
    }
  };

  // ---------- 手势：拖动转，轻点改搭法 ----------
  const onDown = e => {
    if (!svgRef.current) return;
    const t = e.target;
    const ci = t && t.getAttribute ? t.getAttribute('data-c') : null, fi = t && t.getAttribute ? t.getAttribute('data-f') : null;
    gesture.current = { id: e.pointerId, start: toSvg(svgRef.current, e), last: toSvg(svgRef.current, e), moved: false, ci: ci == null ? null : +ci, fi: fi == null ? null : +fi };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
  };
  const onMoveP = e => {
    const g = gesture.current; if (!g || g.id !== e.pointerId || !svgRef.current) return;
    const pt = toSvg(svgRef.current, e);
    if (!g.moved && Math.hypot(pt.x - g.start.x, pt.y - g.start.y) < 5) return;
    if (!g.moved) {
      g.moved = true; cancelAnimationFrame(raf.current);
      if (view !== '3d') { setView('3d'); setFlat(false); }
    }
    const dx = pt.x - g.last.x, dy = pt.y - g.last.y; g.last = pt;
    setCam(c => ({ yaw: c.yaw + dx * 0.55, pitch: clamp(c.pitch + dy * 0.45, 0, 90) }));
  };
  const onUp = e => {
    const g = gesture.current; if (!g || g.id !== e.pointerId) return;
    gesture.current = null;
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
    if (!g.moved && edit && view === '3d' && g.ci != null) act(g.ci, g.fi);
  };

  // ---------- 画立体 ----------
  const N = cubes.length;
  const mx = Math.max(...cubes.map(c => c[0])) + 1, my = Math.max(...cubes.map(c => c[1])) + 1, mz = Math.max(...cubes.map(c => c[2])) + 1;
  // 按外接球定大小：转到哪个角度都不出框
  const center = [mx / 2, my / 2, mz / 2];
  const R = 0.5 * Math.hypot(mx + 0.9, my + 0.9, mz);
  const unit = Math.min(56, (Math.min(W, H) / 2 - 16) / R);
  const C = camera(cam.yaw, cam.pitch);
  const S = q => { const r = C.P([q[0] - center[0], q[1] - center[1], q[2] - center[2]]); return [W / 2 + r[0] * unit, H / 2 + 6 - r[1] * unit, r[2]]; };
  const occ = new Set(cubes.map(key));

  let drawing;
  if (!flat || view === '3d') {
    const order = cubes.map((c, i) => ({ c, i, d: S([c[0] + 0.5, c[1] + 0.5, c[2] + 0.5])[2] })).sort((a, b) => b.d - a.d);
    const polys = [];
    order.forEach(({ c, i }) => {
      FACES.forEach((f, fi) => {
        const dd = f.n[0] * C.d[0] + f.n[1] * C.d[1] + f.n[2] * C.d[2];
        if (dd > -0.02) return; // 背面或几乎侧着
        if (occ.has(key([c[0] + f.n[0], c[1] + f.n[1], c[2] + f.n[2]]))) return; // 和别的方块贴着
        const pts = f.q.map(q => S([c[0] + q[0], c[1] + q[1], c[2] + q[2]]));
        polys.push(<polygon key={`${i}-${fi}`} data-c={i} data-f={fi} points={pts.map(s => s[0].toFixed(1) + ',' + s[1].toFixed(1)).join(' ')}
          fill={f.fill} stroke={K.acc} strokeWidth="1.6" strokeLinejoin="round" style={{ cursor: edit ? 'pointer' : 'grab' }} />);
      });
    });
    // 地面和方向提示
    const ground = [];
    if (cam.pitch > 3) {
      const g0 = -0.4, gx = mx + 0.4, gy = my + 0.4;
      const gp = [[g0, g0, 0], [gx, g0, 0], [gx, gy, 0], [g0, gy, 0]].map(S);
      ground.push(<polygon key="gnd" points={gp.map(s => s[0] + ',' + s[1]).join(' ')} fill={K.grid} stroke="none" />);
    }
    const arrow = (from, to, label, k) => {
      const a = S(from), b = S(to), d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(d[0], d[1]);
      if (l < 8) return null;
      const tx = a[0] - d[0] / l * 14, ty = a[1] - d[1] / l * 14;
      if (tx < 16 || tx > W - 16 || ty < 10 || ty > H - 4) return null; // 出框就不画
      const u = [d[0] / l, d[1] / l], nn = [-u[1], u[0]], h = [b[0] - u[0] * 8, b[1] - u[1] * 8];
      return (
        <g key={k}>
          <line x1={a[0]} y1={a[1]} x2={h[0]} y2={h[1]} stroke={K.warm} strokeWidth="2" />
          <polygon points={`${b[0]},${b[1]} ${h[0] + nn[0] * 5},${h[1] + nn[1] * 5} ${h[0] - nn[0] * 5},${h[1] - nn[1] * 5}`} fill={K.warm} />
          <text x={a[0] - u[0] * 14} y={a[1] - u[1] * 14 + 5} fontSize="13" fill={K.warm} textAnchor="middle" fontWeight="600">{label}</text>
        </g>
      );
    };
    const hints = view === '3d' && cam.pitch < 80 ? [
      arrow([mx / 2, -1.45, 0], [mx / 2, -0.6, 0], '正面', 'af'),
      arrow([-1.45, my / 2, 0], [-0.6, my / 2, 0], '左面', 'al'),
    ] : [];
    drawing = <g>{ground}{hints}{polys}</g>;
  } else {
    const fv = flatView(cubes, view);
    const cell = Math.min(54, (W - 60) / fv.cols, (H - 70) / fv.rows);
    const x0 = (W - cell * fv.cols) / 2, y0 = 40 + (H - 50 - cell * fv.rows) / 2;
    const sq = [];
    for (let r = 0; r < fv.rows; r++) for (let c = 0; c < fv.cols; c++) {
      const on = fv.on.has(key([c, r]));
      sq.push(<rect key={`${c}-${r}`} x={x0 + c * cell} y={y0 + (fv.rows - 1 - r) * cell} width={cell} height={cell}
        fill={on ? K.soft : 'none'} stroke={on ? K.acc : K.line} strokeWidth={on ? 2 : 1} strokeDasharray={on ? '0' : '4 4'} />);
    }
    const lab = view === 'left' ? [['后', x0 - 14], ['前', x0 + cell * fv.cols + 14]] : view === 'top' ? [] : [['左', x0 - 14], ['右', x0 + cell * fv.cols + 14]];
    drawing = (
      <g>
        <text x={W / 2} y={24} fontSize="15" fill={K.ink} textAnchor="middle" fontWeight="600">从{VIEWS[view].name}看</text>
        {sq}
        {lab.map(([t, x]) => <text key={t} x={x} y={y0 + cell * fv.rows / 2 + 5} fontSize="13" fill={K.mute} textAnchor="middle">{t}</text>)}
        {view === 'top' && <text x={W / 2} y={y0 + cell * fv.rows + 20} fontSize="13" fill={K.mute} textAnchor="middle">前</text>}
        {view === 'top' && <text x={W / 2} y={y0 - 8} fontSize="13" fill={K.mute} textAnchor="middle">后</text>}
      </g>
    );
  }

  // ---------- 读数 ----------
  let main = `共 ${N} 个小正方体`, note = '', note2 = '';
  if (view !== '3d') {
    const fv = flatView(cubes, view);
    main = `从${VIEWS[view].name}看：${fv.on.size} 个正方形`;
    note = `一共 ${N} 个小正方体${fv.on.size < N ? `，有 ${N - fv.on.size} 个被挡住或叠住了` : ''}`;
    const hs = [];
    if (view === 'front') { for (let x = 0; x < mx; x++) hs.push(Math.max(0, ...cubes.filter(c => c[0] === x).map(c => c[2] + 1))); note2 = `从左到右，每列最高：${hs.join('、')} 层`; }
    else if (view === 'left') { for (let y = 0; y < my; y++) hs.push(Math.max(0, ...cubes.filter(c => c[1] === y).map(c => c[2] + 1))); note2 = `从前到后，每排最高：${hs.join('、')} 层`; }
    else note2 = `从上面只看到位置，看不出几层`;
  } else {
    const layers = [];
    for (let z = 0; z < mz; z++) layers.push(cubes.filter(c => c[2] === z).length);
    note = mz > 1 ? `从下往上数：${layers.join(' + ')} = ${N}` : '拖动转一转，看看有没有被挡住的';
    if (edit) note2 = msg || (edit === 'add' ? '点一个面，就在那一面贴上一块' : '点一个方块，把它拿走');
    else if (msg) note2 = msg;
  }

  const changed = cubes.length !== start.length || cubes.some((c, i) => key(c) !== key(start[i]));

  return (
    <Frame>
      <Svg w={W} h={H} svgRef={svgRef} onPointerDown={onDown} onPointerMove={onMoveP} onPointerUp={onUp} onPointerCancel={onUp} style={{ touchAction: 'none', cursor: 'grab' }}>
        <rect x="0" y="0" width={W} height={H} fill="transparent" />
        {drawing}
      </Svg>
      <Readout>{main}</Readout>
      {note && <Note>{note}</Note>}
      {note2 && <Note>{note2}</Note>}
      <Row>
        <Btn on={view === '3d'} onClick={() => pick('3d')}>立体</Btn>
        <Btn on={view === 'front'} onClick={() => pick('front')}>正面</Btn>
        <Btn on={view === 'left'} onClick={() => pick('left')}>左面</Btn>
        <Btn on={view === 'top'} onClick={() => pick('top')}>上面</Btn>
      </Row>
      <Row>
        <Btn on={edit === 'remove'} onClick={() => { setMsg(''); if (view !== '3d') pick('3d'); setEdit(e => (e === 'remove' ? null : 'remove')); }}>拿走一块</Btn>
        <Btn on={edit === 'add'} onClick={() => { setMsg(''); if (view !== '3d') pick('3d'); setEdit(e => (e === 'add' ? null : 'add')); }}>添上一块</Btn>
        {changed && <Btn onClick={() => { setCubes(start); setMsg('恢复原样'); }}>复原</Btn>}
      </Row>
    </Frame>
  );
}
