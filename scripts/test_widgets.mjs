// 交互题型判题测试：node scripts/test_widgets.mjs
import { checkWidget, checkParts, solutionValue, validateWidget, verticalLayout, markVertical, parseSet, setsEqual, numberlineSet, WIDGET_TYPES } from '../src/lib/widgets.mjs';
import { SAMPLES } from '../src/components/widgets/samples.mjs';

let pass = 0, fail = 0;
function t(name, got, want) {
  if (got === want) pass++;
  else { fail++; console.log(`✗ ${name}: 得到 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}`); }
}
const ok = (name, q, v) => t(name, checkWidget(q, v), true);
const no = (name, q, v) => t(name, checkWidget(q, v), false);

// ---- 每道样题：标准答案判对，给出的错答判错，自检无误
const seen = new Set();
for (const { title, q, wrong } of SAMPLES) {
  seen.add(q.type);
  t(`${title} 自检`, validateWidget(q).join('；'), '');
  ok(`${title} 标准答案`, q, solutionValue(q));
  no(`${title} 错答`, q, wrong);
  no(`${title} 空答`, q, undefined);
}
for (const ty of WIDGET_TYPES) t(`样题覆盖 ${ty}`, seen.has(ty), true);
const S = Object.fromEntries(SAMPLES.map(s => [s.q.id, s.q]));

// ---- grid：描点
const plot = S['w-plot'];
ok('描点 5 点', plot, { points: [[1, -4], [-1, 0], [3, 0], [0, -3], [2, -3]] });
ok('描点 顺序打乱、多描', plot, { points: [[4, 5], [3, 0], [-2, 5], [1, -4], [-1, 0], [0, -3]] });
no('描点 少一个必描点（顶点）', plot, { points: [[-1, 0], [3, 0], [0, -3], [2, -3], [4, 5]] });
no('描点 点数不够', plot, { points: [[1, -4], [-1, 0], [3, 0], [0, -3]] });
no('描点 同一 x 两个点', plot, { points: [[1, -4], [-1, 0], [3, 0], [0, -3], [0, -3]] });
no('描点 多画了线段', plot, { points: [[1, -4], [-1, 0], [3, 0], [0, -3], [2, -3]], segments: [[[0, 0], [1, 1]]] });
const half = { type: 'grid', grid: { x: [-2, 2], y: [-1, 4], step: '1/2', axes: true }, answer: { kind: 'plot', f: 'x^2', min: 3, mustX: [0] } };
ok('描点 分数坐标', half, { points: [[0, 0], ['1/2', '1/4'], ['-3/2', '9/4']] });
ok('描点 分数坐标（小数写法）', half, { points: [[0, 0], [0.5, 0.25], [-1.5, 2.25]] });
no('描点 分数坐标不在图像上', half, { points: [[0, 0], ['1/2', '1/2'], ['-3/2', '9/4']] });
t('分数坐标 自检', validateWidget(half).join(), '');
const inv = { type: 'grid', grid: { x: [-6, 6], y: [-6, 6], axes: true }, answer: { kind: 'plot', f: '6/x', min: 4 } };
ok('描点 反比例', inv, { points: [[1, 6], [2, 3], [-3, -2], [-6, -1]] });
no('描点 反比例 错点', inv, { points: [[1, 6], [2, 3], [-3, 2], [-6, -1]] });
const root = { type: 'grid', grid: { x: [0, 9], y: [0, 4], axes: true }, answer: { kind: 'plot', f: 'sqrt(x)', min: 3 } };
ok('描点 根号（浮点兜底）', root, { points: [[0, 0], [1, 1], [4, 2], [9, 3]] });

// ---- grid：图形（顶点顺序、方向任意）
const tr = S['w-translate'];
ok('平移 换起点', tr, { polygons: [[[7, 1], [5, 4], [4, 1]]] });
ok('平移 反方向', tr, { polygons: [[[5, 4], [7, 1], [4, 1]]] });
ok('平移 边上多点了一个点', tr, { polygons: [[[4, 1], [5, 1], [7, 1], [5, 4]]] });
no('平移 只平移了 2 格', tr, { polygons: [[[3, 1], [6, 1], [4, 4]]] });
no('平移 画了两个三角形', tr, { polygons: [[[4, 1], [7, 1], [5, 4]], [[3, 1], [6, 1], [4, 4]]] });
const quad = { type: 'grid', grid: { x: [0, 6], y: [0, 6] }, answer: { kind: 'shape', vertices: [[1, 1], [4, 1], [4, 3], [1, 3]] } };
ok('四边形 换起点反方向', quad, { polygons: [[[4, 3], [4, 1], [1, 1], [1, 3]]] });
no('四边形 顶点对但连成交叉形', quad, { polygons: [[[1, 1], [4, 3], [4, 1], [1, 3]]] });

// ---- grid：线段（两端可颠倒，可用点名）
const aux = S['w-aux'];
ok('连接 BD', aux, { segments: [[[6, 1], [3, 4]]] });
ok('连接 DB（反向）', aux, { segments: [[[3, 4], [6, 1]]] });
no('连接 BD 又多连了 AC', aux, { segments: [[[6, 1], [3, 4]], [[1, 1], [8, 4]]] });
no('BD 画成直线', aux, { lines: [[[6, 1], [3, 4]]] });
const mid = { type: 'grid', grid: { x: [0, 6], y: [0, 4] }, given: { points: [{ name: 'A', at: [0, 0] }, { name: 'B', at: [3, 0] }, { name: 'C', at: [0, 3] }] },
  snap: [{ name: 'M', at: ['3/2', '3/2'] }], answer: { kind: 'segment', segments: [['A', 'M']] } };
ok('中线（非格点吸附点）', mid, { segments: [[['3/2', '3/2'], [0, 0]]] });
ok('中线（小数写法）', mid, { segments: [[[1.5, 1.5], [0, 0]]] });
no('中线 连到格点', mid, { segments: [[[1, 1], [0, 0]]] });

// ---- grid：直线（共线即可）、射线
const ln = S['w-line'];
ok('直线 取别的两点', ln, { lines: [[[2, 3], [-1, -3]]] });
ok('直线 两点顺序反', ln, { lines: [[[1, 1], [0, -1]]] });
no('直线 斜率错', ln, { lines: [[[0, -1], [2, 2]]] });
no('直线 两点重合', ln, { lines: [[[1, 1], [1, 1]]] });
const ray = { type: 'grid', grid: { x: [0, 6], y: [0, 6] }, answer: { kind: 'ray', rays: [[[1, 1], [2, 2]]] } };
ok('射线 同向另一点', ray, { rays: [[[1, 1], [4, 4]]] });
no('射线 反向', ray, { rays: [[[1, 1], [0, 0]]] });
no('射线 起点错', ray, { rays: [[[2, 2], [4, 4]]] });
const pts = { type: 'grid', grid: { x: [-3, 3], y: [-3, 3], axes: true }, answer: { kind: 'points', points: [[1, 2], [-2, -1]] } };
ok('描点 集合', pts, { points: [[-2, -1], [1, 2]] });
no('描点 多一个', pts, { points: [[-2, -1], [1, 2], [0, 0]] });

// ---- numberline
const nl = S['w-nl'];
ok('数轴 (-1,2]', nl, { dots: [{ x: 2, open: false }, { x: -1, open: true }], shade: [[-1, 2]] });
no('数轴 -1 画成实心', nl, { dots: [{ x: -1, open: false }, { x: 2, open: false }], shade: [[-1, 2]] });
no('数轴 2 画成空心', nl, { dots: [{ x: -1, open: true }, { x: 2, open: true }], shade: [[-1, 2]] });
no('数轴 涂错方向', nl, { dots: [{ x: -1, open: true }, { x: 2, open: false }], shade: [[2, null]] });
no('数轴 区间里多一个点', nl, { dots: [{ x: -1, open: true }, { x: 0, open: false }, { x: 2, open: false }], shade: [[-1, 0], [0, 2]] });
const ray2 = { type: 'numberline', range: [-3, 3], answer: '(-inf,1)∪[2,+inf)' };
ok('数轴 两条射线', ray2, { dots: [{ x: 1, open: true }, { x: 2, open: false }], shade: [[null, 1], [2, null]] });
no('数轴 两条射线 端点虚实反了', ray2, { dots: [{ x: 1, open: false }, { x: 2, open: true }], shade: [[null, 1], [2, null]] });
const neq = { type: 'numberline', range: [-3, 3], answer: '(-inf,1)U(1,+inf)' };
ok('数轴 x≠1', neq, { dots: [{ x: 1, open: true }], shade: [[null, 1], [1, null]] });
const pt3 = { type: 'numberline', range: [-3, 3], step: '1/2', answer: '{-2,1/2,3}' };
ok('数轴 描点（含分数）', pt3, { dots: [{ x: 3, open: false }, { x: '1/2', open: false }, { x: -2, open: false }], shade: [] });
no('数轴 描点 空心', pt3, { dots: [{ x: 3, open: false }, { x: '1/2', open: true }, { x: -2, open: false }], shade: [] });
t('集合相等 [1,2]∪(2,3) = [1,3)', setsEqual(parseSet('[1,2]∪(2,3)'), parseSet('[1,3)')), true);
t('集合相等 (1,3) ≠ [1,3)', setsEqual(parseSet('(1,3)'), parseSet('[1,3)')), false);
t('学生集合 → [1,3)', setsEqual(numberlineSet({ dots: [{ x: 1 }, { x: 2 }, { x: 3, open: true }], shade: [[1, 2], [2, 3]] }), parseSet('[1,3)')), true);

// ---- vertical
const mul = S['w-mul'];
const ml = verticalLayout(mul);
t('306×24 行', ml.rows.map(r => r.id).join(','), 'a,b,l1,p1,p2,l2,r');
t('306×24 第一部分积', ml.rows.find(r => r.id === 'p1').expect.join(''), '1224');
t('306×24 第二部分积（左移一位）', ml.rows.find(r => r.id === 'p2').expect.join(''), '612');
t('306×24 积', ml.rows.find(r => r.id === 'r').expect.join(''), '7344');
ok('306×24 全对', mul, { p1: ['', '1', '2', '2', '4'], p2: ['', '6', '1', '2'], r: ['', '7', '3', '4', '4'] });
no('306×24 积对但部分积没写', mul, { r: ['', '7', '3', '4', '4'] });
no('306×24 部分积错位', mul, { p1: ['', '1', '2', '2', '4'], p2: ['6', '1', '2', ''], r: ['', '7', '3', '4', '4'] });
no('306×24 积前面多写 0', mul, { p1: ['', '1', '2', '2', '4'], p2: ['', '6', '1', '2'], r: ['0', '7', '3', '4', '4'] });
ok('306×24 只要求积', { ...mul, require: ['result'] }, { r: ['', '7', '3', '4', '4'] });
t('306×24 逐格标记', JSON.stringify(markVertical(mul, { p1: ['', '1', '2', '2', '4'], p2: ['', '6', '1', '3'], r: ['', '7', '3', '4', '4'] }).p2), '[true,true,true,false]');
const div = S['w-div'];
const dl = verticalLayout(div);
t('157÷6 行', dl.rows.map(r => r.id).join(','), 'q,d,p1,l1,m1,p2,l2,rem');
t('157÷6 商', dl.rows[0].expect.join('|'), '|2|6');
t('157÷6 余数', dl.rows.find(r => r.id === 'rem').expect.join(''), '1');
ok('157÷6 全对', div, { q: ['', '2', '6'], p1: ['1', '2'], m1: ['', '3', '7'], p2: ['', '3', '6'], rem: ['', '', '1'] });
no('157÷6 中间一步写错', div, { q: ['', '2', '6'], p1: ['1', '2'], m1: ['', '4', '7'], p2: ['', '3', '6'], rem: ['', '', '1'] });
const d618 = verticalLayout({ op: '/', a: '618', b: '6' });
t('618÷6 商中间有 0', d618.rows[0].expect.join(''), '103');
t('618÷6 行', d618.rows.map(r => r.id).join(','), 'q,d,p1,l1,m1,p2,l2,rem');
t('618÷6 落下 18', d618.rows.find(r => r.id === 'm1').expect.join(''), '18');
const d1206 = verticalLayout({ op: '/', a: '1206', b: '6' });
t('1206÷6 中间余 0 后落 6', d1206.rows.find(r => r.id === 'm1').expect.join(''), '6');
const sub = { type: 'vertical', op: '-', a: '1000', b: '999' };
ok('1000-999', sub, { r: ['', '', '', '1'] });
no('1000-999 写成 0001', sub, { r: ['0', '0', '0', '1'] });
const add = S['w-add'];
ok('3.6+12.45', add, { r: ['', '1', '6', '0', '5'] });
const add2 = { type: 'vertical', op: '+', a: '2.5', b: '1.5' };
ok('2.5+1.5 末尾 0 可省', add2, { r: ['', '4', ''] });
ok('2.5+1.5 末尾 0 可写', add2, { r: ['', '4', '0'] });
no('2.5+1.5 错', add2, { r: ['', '3', '0'] });
const mul2 = verticalLayout({ op: '*', a: '305', b: '204' });
t('305×204 跳过 0 的部分积', mul2.rows.filter(r => r.role === 'partial').map(r => r.expect.join('')).join(','), '1220,610');
t('305×204 第二部分积右端左移两位', mul2.rows.find(r => r.id === 'p2').cols.at(-1), mul2.W - 3);
t('306×20 只有积', verticalLayout({ op: '*', a: '306', b: '20' }).rows.filter(r => r.kind === 'input').length, 1);

// ---- bars
const bars = S['w-bars'];
ok('条形图', bars, [12, 15, 8, 4]);
ok('条形图 已知值不管', bars, [0, 15, 0, 4]);
no('条形图 漏填', bars, [12, 15, 8, null]);
ok('条形图 分数刻度', { ...bars, values: [1, null], categories: ['a', 'b'], answer: [1, '5/2'] }, [1, 2.5]);

// ---- judge
ok('判断 单条', { type: 'judge', answer: false }, false);
no('判断 单条错', { type: 'judge', answer: false }, true);
no('判断 漏答', S['w-judge'], [true, false, null, true]);

// ---- match
const mt = S['w-match'];
no('连线 漏连', mt, [1, 3, 0, null]);
ok('连线 多对一', { type: 'match', multi: true, left: ['a', 'b', 'c'], right: ['x', 'y'], answer: [0, 0, 1] }, [0, 0, 1]);

// ---- order
const od = S['w-order'];
no('排序 顺序错', od, { seq: [1, 0, 2, 3, 4, 5], reasons: [0, 2, 0, 0, 1, 4] });
no('排序 少一步', od, { seq: [0, 1, 2, 3, 4], reasons: [0, 2, 0, 0, 1, 4] });
ok('排序 理由可多选一', { ...od, reasons: { ...od.reasons, answer: [0, 2, 0, 0, [1, 2], 4] } }, { seq: [0, 1, 2, 3, 4, 5], reasons: [0, 2, 0, 0, 2, 4] });
const po = { type: 'order', steps: ['a', 'b', 'c', 'd'], answer: [0, 1, 2, 3], constraints: [[0, 3], [1, 3], [2, 3]] };
ok('排序 偏序 1', po, { seq: [2, 0, 1, 3] });
ok('排序 偏序 2', po, { seq: [1, 2, 0, 3] });
no('排序 偏序 违反', po, { seq: [0, 1, 3, 2] });
no('排序 偏序 重复', po, { seq: [0, 0, 1, 3] });
ok('排序 备选顺序', { type: 'order', steps: ['a', 'b', 'c'], answer: [0, 1, 2], alternatives: [[1, 0, 2]] }, { seq: [1, 0, 2] });

// ---- steps
const st = S['w-steps'];
t('解答题 逐问', JSON.stringify(checkParts(st, ['3', '3n+3', 1])), '[true,false,true]');
t('解答题 逐问 等价式', JSON.stringify(checkParts(st, ['3', 'n*3', 1])), '[true,true,true]');
no('解答题 未答完', st, ['3', '3n']);
const mixed = { type: 'steps', parts: [{ type: 'judge', answer: true }, S['w-nl'], { type: 'fill', answer: '1,2', answerKind: 'set' }] };
t('解答题 含交互小问', JSON.stringify(checkParts(mixed, [true, { dots: [{ x: -1, open: true }, { x: 2 }], shade: [[-1, 2]] }, '2,1'])), '[true,true,true]');
t('解答题 含交互小问 自检', validateWidget(mixed).join(), '');
ok('解答题 含交互小问 标准答案', mixed, solutionValue(mixed));

// ---- 坏数据不崩
no('未知题型', { type: 'nope' }, 1);
no('grid 垃圾输入', plot, { points: [['x', 1]] });
t('自检能发现错答案', validateWidget({ type: 'grid', grid: { x: [0, 4], y: [0, 4] }, answer: { kind: 'plot', f: 'x^2', min: 6 } }).length > 0, true);

console.log(`${pass} 通过，${fail} 失败`);
process.exit(fail ? 1 : 0);
