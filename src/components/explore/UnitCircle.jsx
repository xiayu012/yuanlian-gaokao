'use client';
// 单位圆（kind: unitcircle）：任意角、三角函数定义、诱导公式
// 参数：deg (30)，show (["sin","cos"]，可加 "tan" "wave")
// 学生可以：拖圆上的点 P（可以转好几圈，也可以顺时针转成负角）；拖滑块；按 ±360°；wave 时在右边曲线上点一点。
import { useCallback, useRef, useState } from 'react';
import { Frame, Svg, Readout, Note, Row, Btn, Slider, Handle, useDrag, K, num, clamp, fmt } from './common';

const SIN_REF = { 0: '0', 30: '1/2', 45: '√2/2', 60: '√3/2', 90: '1' };
const TAN_R = { 0: '0', 30: '√3/3', 45: '1', 60: '√3', 120: '−√3', 135: '−1', 150: '−√3/3' };
const mod360 = d => ((d % 360) + 360) % 360;
const DLIM = 1080;

function exactSin(r) { // r 在 [0,360) 的整数
  if (!Number.isInteger(r)) return null;
  const q = r % 180, ref = q <= 90 ? q : 180 - q;
  const v = SIN_REF[ref];
  if (v === undefined) return null;
  if (v === '0') return '0';
  return (r > 180 ? '−' : '') + v;
}
const exactCos = r => exactSin(mod360(r + 90));
function exactTan(r) {
  if (!Number.isInteger(r)) return null;
  const q = r % 180;
  if (q === 90) return 'none';
  return TAN_R[q] ?? null;
}
const neg0 = v => (Math.abs(v) < 1e-12 ? 0 : v);

export default function UnitCircle({ p }) {
  p = p && typeof p === 'object' ? p : {};
  const d0 = clamp(num(p.deg, 30), -DLIM, DLIM);
  const rawShow = Array.isArray(p.show) ? p.show : typeof p.show === 'string' ? [p.show] : ['sin', 'cos'];
  const show = rawShow.map(String);
  const has = k => show.includes(k);
  const wave = has('wave');

  const [deg, setDeg] = useState(d0);
  const svgRef = useRef(null);

  // 几何：有正弦曲线时圆小一点，放左边
  const W = wave ? 360 : 340, H = wave ? 190 : 300;
  const cx = wave ? 90 : 170, cy = H / 2, R = wave ? 64 : 100;
  const wx0 = 172, ww = W - wx0 - 14; // 正弦曲线：0°..360° 占 ww 像素

  const ctx = useRef(null);
  ctx.current = { cx, cy, wx0, ww };
  const onMove = useCallback((id, pt) => {
    const c = ctx.current;
    if (id === 'W') { // 在正弦曲线上点：0°..360°
      const a = Math.round(clamp((pt.x - c.wx0) / c.ww, 0, 1) * 72) * 5;
      setDeg(a);
      return;
    }
    const a = (Math.atan2(c.cy - pt.y, pt.x - c.cx) * 180) / Math.PI;
    if (!Number.isFinite(a)) return;
    setDeg(prev => {
      let diff = a - mod360(prev);
      diff = ((diff % 360) + 540) % 360 - 180; // 转到 (−180, 180]
      return clamp(Math.round((prev + diff) / 5) * 5, -DLIM, DLIM);
    });
  }, []);
  const drag = useDrag(svgRef, onMove);

  const th = (deg * Math.PI) / 180;
  const c = neg0(Math.cos(th)), s = neg0(Math.sin(th));
  const X = u => cx + u * R, Y = v => cy - v * R;
  const Px = X(c), Py = Y(s);
  const r = mod360(deg);
  const rInt = Math.abs(r - Math.round(r)) < 1e-9 ? Math.round(r) % 360 : r;

  // 角的弧（转几圈就绕几圈，半径慢慢变大）
  const arcPts = [];
  const steps = Math.max(2, Math.ceil(Math.abs(deg) / 4));
  const rArc = phi => (wave ? 14 : 20) + (wave ? 4 : 6) * (Math.abs(phi) / 360);
  for (let i = 0; i <= steps; i++) {
    const phi = (deg * i) / steps, rr = rArc(phi), t = (phi * Math.PI) / 180;
    arcPts.push([cx + rr * Math.cos(t), cy - rr * Math.sin(t)]);
  }
  const arcD = 'M' + arcPts.map(q => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('L');
  let arrow = null;
  if (Math.abs(deg) >= 8) {
    const [ax, ay] = arcPts[arcPts.length - 1], [bx, by] = arcPts[arcPts.length - 2];
    const dx = ax - bx, dy = ay - by, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
    arrow = `M${(ax + ux * 2).toFixed(1)} ${(ay + uy * 2).toFixed(1)}L${(ax - ux * 7 - uy * 4).toFixed(1)} ${(ay - uy * 7 + ux * 4).toFixed(1)}L${(ax - ux * 7 + uy * 4).toFixed(1)} ${(ay - uy * 7 - ux * 4).toFixed(1)}Z`;
  }
  const sg = deg < 0 ? -1 : 1;
  const phiL = Math.abs(deg) < 50 ? deg / 2 : deg - sg * 22;
  const tL = (phiL * Math.PI) / 180, rL = rArc(phiL) + (wave ? 12 : 15);
  const degLabel = { x: cx + rL * Math.cos(tL), y: cy - rL * Math.sin(tL) + 4 };

  // 数值（能写准确值就写准确值）
  const sinS = exactSin(rInt), cosS = exactCos(rInt), tanS = exactTan(rInt);
  const cosZero = Math.abs(c) < 1e-9;
  const val = (exact, v) => (exact != null ? ' = ' + exact : ' ≈ ' + fmt(v));
  const dStr = fmt(deg) + '°';
  const aStr = deg < 0 ? '(' + dStr + ')' : ' ' + dStr;
  const parts = [];
  if (has('sin') || wave) parts.push('sin' + aStr + val(sinS, s));
  if (has('cos')) parts.push('cos' + aStr + val(cosS, c));
  if (has('tan')) parts.push(tanS === 'none' || cosZero ? 'tan' + aStr + ' 不存在' : 'tan' + aStr + val(tanS, s / c));

  const quad = Math.abs(r) < 1e-9 || Math.abs(r - 180) < 1e-9 ? '终边在 x 轴上' : Math.abs(r - 90) < 1e-9 || Math.abs(r - 270) < 1e-9 ? '终边在 y 轴上' : '终边在第' + '一二三四'[Math.floor(r / 90)] + '象限';
  const turns = Math.floor(deg / 360);
  const same = deg >= 360 || deg < 0 ? `${dStr} = ${fmt(r)}° ${turns > 0 ? '+' : '−'} ${Math.abs(turns) === 1 ? '' : Math.abs(turns) + '×'}360°` : null;
  const coord = `P(${cosS ?? '≈' + fmt(c)}, ${sinS ?? '≈' + fmt(s)})`;

  const readout = parts.length ? parts.join('，') : same || 'α = ' + dStr;
  const note = parts.length ? [same, quad, coord].filter(Boolean).join('；') : quad + '；' + coord;

  // tan：在 x = 1 这条切线上
  const tanV = cosZero ? null : s / c;
  const lim = (H / 2 - 8) / R;
  const tanVis = tanV != null && Math.abs(tanV) <= lim;
  const Tx = X(1), Ty = tanV != null ? Y(clamp(tanV, -lim - 1, lim + 1)) : cy;

  // 正弦曲线
  let wavePath = '', waveHi = '';
  if (wave) {
    const pts = [];
    for (let a = 0; a <= 360; a += 5) pts.push(`${(wx0 + (a / 360) * ww).toFixed(1)} ${(cy - Math.sin((a * Math.PI) / 180) * R).toFixed(1)}`);
    wavePath = 'M' + pts.join('L');
    const hp = [];
    for (let a = 0; a < r; a += 5) hp.push(`${(wx0 + (a / 360) * ww).toFixed(1)} ${(cy - Math.sin((a * Math.PI) / 180) * R).toFixed(1)}`);
    hp.push(`${(wx0 + (r / 360) * ww).toFixed(1)} ${(cy - s * R).toFixed(1)}`);
    waveHi = 'M' + hp.join('L');
  }
  const Qx = wx0 + (r / 360) * ww, Qy = Py;

  const ext = wave ? 1.25 : 1.45;
  return (
    <Frame>
      <Svg w={W} h={H} svgRef={svgRef}>
        {/* 点圆附近任意处都能转到那里 */}
        <rect x={0} y={0} width={wave ? wx0 - 6 : W} height={H} fill="transparent" style={{ touchAction: 'none' }} onPointerDown={drag('P')} />
        {wave && <rect x={wx0 - 6} y={0} width={W - wx0 + 6} height={H} fill="transparent" style={{ touchAction: 'none', cursor: 'pointer' }} onPointerDown={drag('W')} />}
        <g pointerEvents="none">
          {/* 坐标轴 */}
          <line x1={cx - ext * R} x2={wave ? W - 6 : cx + ext * R} y1={cy} y2={cy} stroke={K.mute} strokeWidth="1.5" />
          <line x1={cx} x2={cx} y1={cy + ext * R} y2={cy - ext * R} stroke={K.mute} strokeWidth="1.5" />
          {!wave && <path d={`M${cx + ext * R + 6} ${cy}l-8 -4v8z`} fill={K.mute} />}
          <path d={`M${cx} ${cy - ext * R - 6}l-4 8h8z`} fill={K.mute} />
          {!wave && <text x={cx + ext * R + 2} y={cy - 8} fontSize="13" fill={K.mute} fontStyle="italic" textAnchor="end">x</text>}
          <text x={cx + 8} y={cy - ext * R + 2} fontSize="13" fill={K.mute} fontStyle="italic">y</text>
          <circle cx={cx} cy={cy} r={R} fill="none" stroke={K.mute} strokeWidth="1.5" />
          <text x={X(1) + 4} y={cy + 15} fontSize="12" fill={K.mute}>1</text>
          <text x={X(-1) - 4} y={cy + 15} fontSize="12" fill={K.mute} textAnchor="end">−1</text>
          <text x={cx - 6} y={Y(1) - 4} fontSize="12" fill={K.mute} textAnchor="end">1</text>
          <text x={cx - 6} y={Y(-1) + 14} fontSize="12" fill={K.mute} textAnchor="end">−1</text>
          <text x={cx - 6} y={cy + 15} fontSize="12" fill={K.mute} textAnchor="end">O</text>
          {!wave && ['Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ'].map((q, i) => (
            <text key={q} x={cx + (i === 0 || i === 3 ? 1 : -1) * R * 1.12} y={cy + (i < 2 ? -1 : 1) * R * 1.12 + 5} fontSize="13" fill={K.line} textAnchor="middle">{q}</text>
          ))}

          {/* 角 */}
          <path d={arcD} fill="none" stroke={K.acc2} strokeWidth="2" />
          {arrow && <path d={arrow} fill={K.acc2} />}
          {!wave && <text x={degLabel.x} y={degLabel.y} fontSize={wave ? 12 : 13} fill={K.acc} textAnchor="middle" fontWeight="600" stroke="#fff" strokeWidth="3" paintOrder="stroke">{dStr}</text>}

          {/* tan：切线 x = 1 */}
          {has('tan') && (
            <g>
              <line x1={Tx} x2={Tx} y1={cy - lim * R} y2={cy + lim * R} stroke={K.line} strokeWidth="1.5" strokeDasharray="4 4" />
              {tanV != null && <line x1={cx} y1={cy} x2={Tx} y2={Ty} stroke={K.acc} strokeWidth="1.3" strokeDasharray="5 4" />}
              {tanV != null && <line x1={Tx} y1={cy} x2={Tx} y2={Ty} stroke={K.acc} strokeWidth="4" strokeLinecap="round" />}
              {tanVis && <circle cx={Tx} cy={Ty} r={4} fill={K.acc} />}
              {tanVis && <text x={Tx + 7} y={(cy + Ty) / 2 + 4} fontSize="13" fill={K.acc} fontWeight="600">tan</text>}
            </g>
          )}

          {/* 终边 */}
          <line x1={cx} y1={cy} x2={Px} y2={Py} stroke={K.ink} strokeWidth="2.5" />
          {/* 直角三角形 */}
          {(has('sin') || has('cos')) && <line x1={Px} y1={Py} x2={Px} y2={cy} stroke={K.mute} strokeWidth="1" strokeDasharray="3 3" />}
          {has('cos') && Math.abs(c) > 1e-9 && <line x1={cx} y1={cy} x2={Px} y2={cy} stroke={K.blue} strokeWidth="4.5" strokeLinecap="round" />}
          {(has('sin') || wave) && Math.abs(s) > 1e-9 && <line x1={Px} y1={cy} x2={Px} y2={Py} stroke={K.warm} strokeWidth="4.5" strokeLinecap="round" />}
          {has('sin') && has('cos') && Math.abs(s) > 0.12 && Math.abs(c) > 0.12 && (
            <path d={`M${Px - Math.sign(c) * 8} ${cy}V${cy - Math.sign(s) * 8}H${Px}`} fill="none" stroke={K.mute} strokeWidth="1" />
          )}
          {has('cos') && Math.abs(c) > 0.15 && <text x={(cx + Px) / 2} y={s >= 0 ? cy + 17 : cy - 8} fontSize="13" fill={K.blue} textAnchor="middle" fontWeight="600" stroke="#fff" strokeWidth="3" paintOrder="stroke">cos</text>}
          {(has('sin') || wave) && Math.abs(s) > 0.15 && <text x={Px + (c >= 0 ? 7 : -7)} y={(cy + Py) / 2 + 4} fontSize="13" fill={K.warm} textAnchor={c >= 0 ? 'start' : 'end'} fontWeight="600" stroke="#fff" strokeWidth="3" paintOrder="stroke">sin</text>}

          {/* 正弦曲线 */}
          {wave && (
            <g>
              {[90, 180, 270, 360].map(a => (
                <g key={a}>
                  <line x1={wx0 + (a / 360) * ww} x2={wx0 + (a / 360) * ww} y1={cy - 3} y2={cy + 3} stroke={K.mute} />
                  <text x={wx0 + (a / 360) * ww} y={cy + 16} fontSize="11" fill={K.mute} textAnchor="middle">{a}°</text>
                </g>
              ))}
              <line x1={wx0} x2={wx0} y1={cy - R - 6} y2={cy + R + 6} stroke={K.line} />
              <line x1={wx0} x2={W - 10} y1={Y(1)} y2={Y(1)} stroke={K.grid} />
              <line x1={wx0} x2={W - 10} y1={Y(-1)} y2={Y(-1)} stroke={K.grid} />
              <path d={wavePath} fill="none" stroke={K.warmSoft} strokeWidth="2.5" />
              <path d={waveHi} fill="none" stroke={K.warm} strokeWidth="2.5" />
              <line x1={Px} y1={Py} x2={Qx} y2={Qy} stroke={K.warm} strokeWidth="1" strokeDasharray="3 4" />
              {Math.abs(s) > 1e-9 && <line x1={Qx} y1={cy} x2={Qx} y2={Qy} stroke={K.warm} strokeWidth="3" />}
              <circle cx={Qx} cy={Qy} r={5} fill={K.warm} stroke="#fff" strokeWidth="1.5" />
            </g>
          )}
        </g>
        <Handle x={Px} y={Py} onPointerDown={drag('P')} label="P" />
      </Svg>
      <Readout>{readout}</Readout>
      <Note>{note}</Note>
      <Slider label="α" value={deg} min={Math.min(-360, Math.floor(d0 / 5) * 5)} max={Math.max(720, Math.ceil(d0 / 5) * 5)} step={5} onChange={setDeg} show={v => fmt(v) + '°'} />
      <Row>
        <Btn onClick={() => setDeg(d => clamp(d - 360, -DLIM, DLIM))}>−360°</Btn>
        <Btn onClick={() => setDeg(d => clamp(d + 360, -DLIM, DLIM))}>+360°</Btn>
        <Btn onClick={() => setDeg(d => clamp(-d, -DLIM, DLIM))}>变成 −α</Btn>
      </Row>
    </Frame>
  );
}
