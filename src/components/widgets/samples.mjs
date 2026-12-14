// 每种交互题型一道样题（开发演示页 /dev/widgets 和 scripts/test_widgets.mjs 共用）
const proofSvg = `<svg viewBox="0 0 320 150" xmlns="http://www.w3.org/2000/svg" font-size="14" fill="none" stroke="#1d2320" stroke-width="1.6">
<path d="M20 120 L300 120"/><path d="M20 120 L60 30 L210 120"/><path d="M110 120 L150 30 L300 120"/>
<g fill="#1d2320" stroke="none"><text x="8" y="138">B</text><text x="54" y="22">A</text><text x="104" y="138">E</text><text x="204" y="138">C</text><text x="144" y="22">D</text><text x="298" y="138">F</text></g></svg>`;

export const SAMPLES = [
  {
    title: '描点画二次函数图像',
    q: {
      id: 'w-plot', type: 'grid',
      stem: '用描点法画 $y=x^2-2x-3$ 的图像：描出顶点和它与 $x$ 轴的两个交点，再多描两个点。',
      grid: { x: [-3, 5], y: [-5, 6], axes: true },
      answer: { kind: 'plot', f: 'x^2-2x-3', min: 5, mustX: [1, -1, 3] },
    },
    wrong: { points: [[1, -4], [-1, 0], [3, 0], [0, -3], [2, -2]] },
  },
  {
    title: '网格平移',
    q: {
      id: 'w-translate', type: 'grid',
      stem: '将三角形 $ABC$ 向右平移 $3$ 格，画出平移后的三角形。',
      grid: { x: [0, 10], y: [0, 6] },
      given: { points: [{ name: 'A', at: [1, 1] }, { name: 'B', at: [4, 1] }, { name: 'C', at: [2, 4] }], polygons: [['A', 'B', 'C']] },
      answer: { kind: 'shape', vertices: [[4, 1], [7, 1], [5, 4]] },
    },
    wrong: { polygons: [[[4, 1], [7, 1], [5, 5]]] },
  },
  {
    title: '网格旋转',
    q: {
      id: 'w-rotate', type: 'grid',
      stem: '将三角形 $OAB$ 绕点 $O$ 顺时针旋转 $90^\\circ$，画出旋转后的三角形。',
      grid: { x: [0, 8], y: [0, 7] },
      given: { points: [{ name: 'O', at: [3, 3] }, { name: 'A', at: [6, 3] }, { name: 'B', at: [3, 5] }], polygons: [['O', 'A', 'B']] },
      answer: { kind: 'shape', vertices: [[3, 3], [3, 0], [5, 3]] },
    },
    wrong: { polygons: [[[3, 3], [3, 6], [1, 3]]] },
  },
  {
    title: '作辅助线',
    q: {
      id: 'w-aux', type: 'grid',
      stem: '在平行四边形 $ABCD$ 中，连接 $BD$。',
      grid: { x: [0, 9], y: [0, 5] },
      given: {
        points: [{ name: 'A', at: [1, 1] }, { name: 'B', at: [6, 1] }, { name: 'C', at: [8, 4] }, { name: 'D', at: [3, 4] }],
        polygons: [['A', 'B', 'C', 'D']],
      },
      answer: { kind: 'segment', segments: [['B', 'D']] },
    },
    wrong: { segments: [[[1, 1], [8, 4]]] },
  },
  {
    title: '画一次函数图像',
    q: {
      id: 'w-line', type: 'grid',
      stem: '画出一次函数 $y=2x-1$ 的图像（在图像上取两个点，过这两点画直线）。',
      grid: { x: [-3, 4], y: [-4, 5], axes: true },
      answer: { kind: 'line', lines: [[[0, -1], [1, 1]]] },
    },
    wrong: { lines: [[[0, -1], [1, 2]]] },
  },
  {
    title: '数轴表示解集',
    q: {
      id: 'w-nl', type: 'numberline',
      stem: '在数轴上表示 $x>-1$ 且 $x\\le 2$ 的解集。',
      range: [-4, 4], step: 1,
      answer: '(-1,2]',
    },
    wrong: { dots: [{ x: -1, open: false }, { x: 2, open: false }], shade: [[-1, 2]] },
  },
  {
    title: '竖式乘法',
    q: { id: 'w-mul', type: 'vertical', stem: '用竖式计算 $306\\times 24$。', op: '*', a: '306', b: '24' },
    wrong: { p1: ['', '1', '2', '2', '4'], p2: ['', '6', '1', '2'], r: ['', '7', '3', '3', '4'] },
  },
  {
    title: '竖式除法（有余数）',
    q: { id: 'w-div', type: 'vertical', stem: '用竖式计算 $157\\div 6$。', op: '/', a: '157', b: '6' },
    wrong: { q: ['', '2', '6'], p1: ['1', '2'], m1: ['', '3', '7'], p2: ['', '3', '6'], rem: ['', '', '2'] },
  },
  {
    title: '竖式小数加法',
    q: { id: 'w-add', type: 'vertical', stem: '用竖式计算 $3.6+12.45$。', op: '+', a: '3.6', b: '12.45' },
    wrong: { r: ['', '1', '5', '0', '5'] },
  },
  {
    title: '补全条形统计图',
    q: {
      id: 'w-bars', type: 'bars',
      stem: '某班同学最喜欢的运动：跳绳 $12$ 人，足球比跳绳多 $3$ 人，篮球 $8$ 人，跑步的人数是篮球的一半。补全条形统计图。',
      chart: 'bar', categories: ['跳绳', '足球', '篮球', '跑步'], values: [12, null, 8, null], answer: [12, 15, 8, 4],
      max: 20, step: 2, snap: 1, unit: '人',
    },
    wrong: [12, 15, 8, 6],
  },
  {
    title: '判断',
    q: {
      id: 'w-judge', type: 'judge', stem: '判断下面的说法对不对。',
      statements: ['$0$ 既不是正数，也不是负数。', '$\\sqrt{4}=\\pm 2$', '两个锐角的和一定是钝角。', '$-3$ 的绝对值是 $3$。'],
      answer: [true, false, false, true],
    },
    wrong: [true, true, false, true],
  },
  {
    title: '连线（单名数与复名数）',
    q: {
      id: 'w-match', type: 'match', stem: '把相等的量连起来。',
      left: ['$2$ 米 $5$ 厘米', '$3$ 千克 $40$ 克', '$1$ 时 $20$ 分', '$4$ 元 $5$ 角'],
      right: ['$80$ 分', '$205$ 厘米', '$45$ 角', '$3040$ 克'],
      answer: [1, 3, 0, 2],
    },
    wrong: [1, 3, 2, 0],
  },
  {
    title: '证明步骤排序',
    q: {
      id: 'w-order', type: 'order',
      stem: '如图，点 $B,E,C,F$ 在同一条直线上，$AB=DE$，$\\angle B=\\angle DEF$，$BE=CF$。求证：$\\triangle ABC\\cong\\triangle DEF$。按顺序点出证明的每一步，并选出理由。',
      svg: proofSvg,
      steps: [
        '$\\because BE=CF$',
        '$\\therefore BE+EC=CF+EC$，即 $BC=EF$',
        '在 $\\triangle ABC$ 和 $\\triangle DEF$ 中，$AB=DE$',
        '$\\angle B=\\angle DEF$',
        '$BC=EF$',
        '$\\therefore \\triangle ABC\\cong\\triangle DEF$',
      ],
      answer: [0, 1, 2, 3, 4, 5],
      reasons: { options: ['已知', '已证', '等式的性质', '对顶角相等', 'SAS', 'ASA', 'SSS'], answer: [0, 2, 0, 0, 1, 4] },
    },
    wrong: { seq: [0, 1, 2, 3, 4, 5], reasons: [0, 2, 0, 0, 1, 5] },
  },
  {
    title: '解答题（三问）',
    q: {
      id: 'w-steps', type: 'steps',
      stem: '已知等差数列 $\\{a_n\\}$ 中，$a_1=3$，$a_4=12$。',
      parts: [
        { stem: '(1) 求公差 $d$。$d=$ ____', type: 'fill', answer: '3', answerKind: 'number' },
        { stem: '(2) 求通项公式。$a_n=$ ____', type: 'fill', answer: '3*n', answerKind: 'expr' },
        { stem: '(3) $48$ 是这个数列的第几项？', type: 'choice', choices: ['第 $15$ 项', '第 $16$ 项', '第 $17$ 项', '不是数列中的项'], answer: 1 },
      ],
    },
    wrong: ['3', '3n+3', 1],
  },
];
