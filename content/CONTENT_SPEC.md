# 愿联高考 内容规范（每个单元一个文件）

文件：`content/units/<单元id>.json`，单元 id 见 `content/skeleton.json`（字段 id/grade/term/title/prereq）。
教材：人教版（小学、初中为人教版；高中为新人教A版）。讲解与题目全部原创，不照抄教材或任何网站原文。

```json
{
  "unit": "g7au05",
  "points": [
    {
      "id": "g7au05p01",
      "title": "一元一次方程的概念",
      "prereq": [],
      "keywords": ["一元一次方程", "方程的解"],
      "lesson": "Markdown 讲解，行内公式用 $...$，独立公式用 $$...$$",
      "diagram": "<svg ...>（可选，只在确实需要图时提供）</svg>",
      "questions": [ ... ],
      "templates": [ ... ]
    }
  ]
}
```

## 知识点 point
- 每个单元 2~5 个知识点，按课堂顺序排列。粒度＝一节课能学会、能单独测的一件事。
- id：`<单元id>p01`、`p02`…
- prereq：只写**本单元内**、确实必需的前置知识点 id（跨单元的前置由骨架负责，不用写）。没有就写 `[]`。
- keywords：2~4 个中文检索词（用来去网上找视频和资料），要具体，如"20以内进位加法 凑十法"。
- lesson：200~450 字。像好老师讲课：先一句话说清这是什么、为什么要学；再讲方法；再给 1~2 个**完整解答**的例题。适合该年级学生读（一二年级用很短的句子）。
- diagram：可选的内联 SVG（viewBox，宽不超过 360，无外部资源、无脚本，文字用 font-size 14 左右），只在图能明显帮助理解时提供（几何图形、数轴、钟面、统计图等）。

## 题目 questions（每个知识点 5~8 道，难度 1~3 都要有）
```json
{ "id": "q1", "type": "fill", "stem": "解方程 $3x+5=20$，$x=$ ____", "answer": "5", "answerKind": "number",
  "verify": "solve(Eq(3*x+5,20), x)[0]", "explain": "移项得 $3x=15$，所以 $x=5$。", "difficulty": 1 }
{ "id": "q2", "type": "choice", "stem": "下列是一元一次方程的是", "choices": ["$x^2=1$", "$2x+1=0$", "$x+y=3$", "$\\frac{1}{x}=2$"],
  "answer": 1, "explain": "...", "difficulty": 1 }
```
- type：`fill`（填空，学生输入）或 `choice`（单选，answer 是从 0 开始的下标）。
- fill 的 answerKind：
  - `number`：一个数，可写成 `7/8`、`-3`、`2.5`、`3*sqrt(2)`、`2*pi`。
  - `set`：几个数、不计顺序，逗号分隔，如方程两根 `2,3`。
  - `tuple`：几个数、按顺序，逗号分隔，如"17÷5=__……__"答案 `3,2`。
  - `expr`：含字母 x（或 a、n 等）的式子，如 `2*x+1`、`x^2-1`（会在多个点代值比对）。
- 单位不放进答案：题干写"____厘米"，答案写 `35`。
- verify（**能算的题必须写**）：一段 SymPy 表达式，计算结果必须等于 answer（set/tuple 写成 Python 列表，如 `[2,3]` 或 `solve(x**2-5*x+6,x)`）。选择题若选项是数值，可写 verify 等于正确选项的值，并加 `"choiceValues": ["1","2","3","4"]` 给出每个选项的数值。概念题可以不写 verify。
  可用名字：x y z a b n t、Rational、sqrt、pi、E、sin、cos、tan、log、exp、solve、Eq、simplify、factorial、binomial、Sum、diff、integrate、floor、Mod、gcd、lcm、Abs、oo。
- stem/choices/explain 中公式用 KaTeX 语法写在 `$...$` 里。JSON 里反斜杠要写成 `\\`。
- 题目要有区分度：difficulty 1 = 直接套用；2 = 需要两三步或常见变式；3 = 综合、易错或需要思考。
- 不要出依赖图片才能做的题（除非同一条题目里提供 `"svg"` 字段内联 SVG）。

## 题目模板 templates（计算类知识点每个给 1~3 个；概念类可以没有）
模板由代码随机生成无限道题，答案由代码算出：
```json
{ "id": "t1", "stem": "计算：{a} + {b} = ____", "vars": {"a": [10, 99], "b": [10, 99]},
  "where": "mod(a,10) + mod(b,10) >= 10", "answer": "a + b", "answerKind": "number", "difficulty": 1 }
{ "id": "t2", "stem": "{c} ÷ {a} = ____……____", "vars": {"a": [2, 9], "q": [2, 9], "r": [1, 8]},
  "where": "r < a", "let": {"c": "a*q + r"}, "answer": ["q", "r"], "answerKind": "tuple", "difficulty": 2 }
{ "id": "t3", "stem": "解方程 ${k}x + {m} = {s}$，$x=$ ____", "vars": {"k": {"choose": [2,3,4,5,-2,-3]}, "x0": [-9, 9], "m": [-20, 20]},
  "let": {"s": "k*x0 + m"}, "where": "m != 0", "answer": "x0", "answerKind": "number", "difficulty": 1 }
```
- vars：`[最小, 最大]` 整数闭区间，或 `{"choose": [...]}` 从列表里选。
- let：由已有变量算出的新变量（按顺序计算）。where：约束条件（不满足就重抽）。
- answer / let / where 用 mathjs 语法：`+ - * / ^ mod(a,b) floor() abs() gcd() lcm() sqrt()`，除法是精确分数。
- stem 里 `{名字}` 会被替换为该变量的值（负数会自动加括号，如 `{m}` 为 -3 时可以写 `+ {m}`，显示成 `+ (-3)`；如不想要这种显示，请用 where 限制正负）。
- where 必须容易满足（随机抽 200 次里至少有一半满足）。

## 检查（交稿前必须全部通过）
```
python3 scripts/validate_content.py content/units/<id>.json   # 检查结构 + 用 SymPy 核对 verify
node scripts/validate_templates.mjs content/units/<id>.json     # 每个模板抽 200 次，检查能生成、答案可算
```
不通过的题：修正，修不好就删掉。

## 交互题型

除了 `fill` 和 `choice`，题目还可以是下面 8 种交互题型。学生在屏幕上点、拖完成作答，**全部由代码判对错**（精确分数比较，不是看图识别）。
共同字段和普通题一样：`id`、`type`、`stem`（题干，可含 `$...$`）、`explain`、`difficulty`，可选 `svg`。下面只列各题型自己的字段，**粗体字段必填**。
坐标、数值可以写整数、小数或分数字符串：`3`、`-1.5`、`"1/3"`、`"-3/2"`。

自检：每道交互题交稿前用标准答案自己判一遍，必须判对：
```
node -e "import('./src/lib/widgets.mjs').then(w => console.log(w.validateWidget(题目对象)))"   # 输出 [] 才算通过
```
（`scripts/test_widgets.mjs` 里有全部题型的例子和测试。）

### grid 网格 / 坐标作图
网格作图（平移、旋转、轴对称）、作辅助线、描点画函数图像、画直线。学生点格点（或题目给出的特殊点）来放点、连线、围多边形，有撤销。
- `grid`：`{ "x": [最小, 最大], "y": [最小, 最大], "step": 1, "axes": false, "labels": 同 axes }`。默认 x 0~10、y 0~8、每格 1、不画坐标轴。范围必须是 step 的整数倍；`step` 可以是 `"1/2"`。坐标系题写 `"axes": true`。
- `given`（可选，题目已画好的东西，黑色）：
  - `points`: `[{ "name": "A", "at": [1, 1] }]`——带名字的点会标出字母，学生点击时也会吸附到它；
  - `polygons`: `[["A","B","C"]]`，`segments`: `[["A","C"]]`，`lines`: `[[[0,0],[1,1]]]`——可以用点名，也可以直接写坐标；
  - `curves`: `[{ "f": "x^2", "from": -2, "to": 2 }]`——画已知函数图像（只显示，不参与判题）。
- `snap`（可选）：不在格点上、但需要能点中的特殊点，如中点、交点：`[{ "name": "M", "at": ["3/2", "3/2"], "hidden": false }]`。
- `tools`（可选）：允许的工具 `point / segment / line / ray / polygon`。不写就按答案类型自动给，只有一种工具时不显示工具栏。
- **`answer`**：一个要求，或几个要求组成的数组（全部满足才对）。**学生多画了答案里没要求的那类东西也算错**。

| kind | 字段 | 判法 |
|---|---|---|
| `points` | `points`: 点列表 | 学生描的点集合与之完全相同（顺序不限） |
| `shape` | `vertices`: 顶点列表（或 `shapes`: 多个图形） | 学生围成的多边形顶点、相邻关系都相同，起点和方向任意；边上多点的共线点会被忽略 |
| `segment` | `segments`: `[["B","D"]]` | 线段两端相同（两端顺序不限），集合完全相同 |
| `line` | `lines`: `[[点1, 点2]]` | 学生画的直线上的两点都在目标直线上（取哪两点都行） |
| `ray` | `rays`: `[[端点, 方向上一点]]` | 端点相同、方向相同 |
| `plot` | `f`（mathjs 式子，如 `"x^2-2x-3"`）、`min`（至少描几个点，默认 3）、`mustX`（必须描的 x，如顶点、与 x 轴交点）、`breaks`（可选，曲线在这些 x 处断开，如反比例的 `[0]`）、`curve`（可选，`"line"` 表示连成直线） | 至少 `min` 个点、x 互不相同、每个点都精确满足 y=f(x)、包含所有 `mustX`。程序会把学生的点按 x 连成光滑曲线（只为显示） |

```json
{ "id": "q7", "type": "grid", "stem": "将三角形 $ABC$ 向右平移 $3$ 格，画出平移后的三角形。",
  "grid": { "x": [0, 10], "y": [0, 6] },
  "given": { "points": [{"name":"A","at":[1,1]}, {"name":"B","at":[4,1]}, {"name":"C","at":[2,4]}], "polygons": [["A","B","C"]] },
  "answer": { "kind": "shape", "vertices": [[4,1], [7,1], [5,4]] }, "difficulty": 1 }
{ "id": "q8", "type": "grid", "stem": "用描点法画 $y=x^2-2x-3$ 的图像：描出顶点和它与 $x$ 轴的两个交点，再多描两个点。",
  "grid": { "x": [-3, 5], "y": [-5, 6], "axes": true },
  "answer": { "kind": "plot", "f": "x^2-2x-3", "min": 5, "mustX": [1, -1, 3] }, "difficulty": 2 }
{ "id": "q9", "type": "grid", "stem": "在平行四边形 $ABCD$ 中，连接 $BD$。",
  "grid": { "x": [0, 9], "y": [0, 5] },
  "given": { "points": [{"name":"A","at":[1,1]}, {"name":"B","at":[6,1]}, {"name":"C","at":[8,4]}, {"name":"D","at":[3,4]}], "polygons": [["A","B","C","D"]] },
  "answer": { "kind": "segment", "segments": [["B","D"]] }, "difficulty": 1 }
```
注意：要求的点必须落在网格的格点上（或写进 `snap`），否则学生点不到；描点题要保证在范围内有足够多的格点满足函数。

### numberline 数轴
在数轴上描点、表示不等式（组）的解集。学生点刻度放点，选中点后可改实心/空心、向左/向右涂色。
- `range`: `[最小, 最大]`，`step`: 刻度间距（默认 1，可写 `"1/2"`），`labelStep`（可选）：每隔多少标一个数字。
- **`answer`**：解集，写成区间：`"(-1,2]"`、`"(-inf,-1)∪[2,+inf)"`（并集用 `∪` 或 `U`）、`"(-inf,1)U(1,+inf)"`（x≠1）；只描点就写 `"{-2,1/2,3}"`。
- 判法：学生画出的集合与答案集合完全相同（端点实心=含、空心=不含），而且点正好画在所有端点上（不能多画点）。端点必须是刻度。
```json
{ "id": "q10", "type": "numberline", "stem": "在数轴上表示 $x>-1$ 且 $x\\le 2$ 的解集。", "range": [-4, 4], "step": 1, "answer": "(-1,2]", "difficulty": 1 }
```

### vertical 竖式计算
程序按小学竖式的写法自动排版，作者只给两个数和运算。学生点空格，用弹出的数字键盘填。
- **`op`**：`"+"`、`"-"`、`"*"`、`"/"`。**`a`**、**`b`**：两个数（写成字符串，如 `"306"`、`"3.6"`）。
  - 加、减：非负整数或小数（小数点自动对齐，得数的小数点已经画好；得数末尾的 0 写不写都对）；减法要求 a≥b。
  - 乘：整数。每个非 0 数位一行部分积（乘数里的 0 跳过），最后一行积。乘数只有一个非 0 数位时没有部分积行。
  - 除：整数除以整数（可以有余数），商写在上面，每一步写“商×除数”和减后落下来的数，最后一行是余数（整除时余数写 0）。
- `require`（可选）：要判的行，`["result"]` 只判结果（积、和、差，或商和余数），`["partial","result"]` 连中间步骤一起判。默认加减只判结果，乘除连中间步骤一起判。不判的行学生也能写，当草稿。
- 判法：每一格的数字都要对；前面不该写的格子必须空着（不能写 0 占位）。
```json
{ "id": "q11", "type": "vertical", "stem": "用竖式计算 $306\\times 24$。", "op": "*", "a": "306", "b": "24", "difficulty": 2 }
{ "id": "q12", "type": "vertical", "stem": "用竖式计算 $157\\div 6$。", "op": "/", "a": "157", "b": "6", "difficulty": 2 }
```
暂不支持：小数乘法、小数除法、除数是小数的除法、乘法末尾有 0 的简便写法。

### bars 补全统计图
- **`categories`**：类别名；**`values`**：已知的数，要学生补的写 `null`；**`answer`**：完整的数（和 categories 一样长，已知那几项照抄）。
- **`max`**：纵轴最大值；`step`：纵轴刻度间距（默认 1）；`snap`：学生拖动时的最小单位（默认等于 step）；`unit`：单位，如 `"人"`；`chart`：`"bar"`（条形图，默认）或 `"line"`（折线图）。
- 判法：每个 `null` 位置学生设的值等于 answer 对应的值。答案必须是 snap 的整数倍、不超过 max。
```json
{ "id": "q13", "type": "bars", "stem": "跳绳 $12$ 人，足球比跳绳多 $3$ 人，篮球 $8$ 人，跑步的人数是篮球的一半。补全条形统计图。",
  "categories": ["跳绳","足球","篮球","跑步"], "values": [12, null, 8, null], "answer": [12, 15, 8, 4], "max": 20, "step": 2, "snap": 1, "unit": "人", "difficulty": 1 }
```

### judge 判断题
- 一句话：题干就是要判断的话，**`answer`** 写 `true`（对）或 `false`（错）。
- 几句话：`statements` 写每一句，**`answer`** 写同样长的 `[true, false, ...]`。
- 判法：每一句都判对才算对。
```json
{ "id": "q14", "type": "judge", "stem": "判断下面的说法对不对。", "statements": ["$0$ 既不是正数，也不是负数。", "$\\sqrt{4}=\\pm 2$"], "answer": [true, false], "difficulty": 1 }
```

### match 连线题
- **`left`**、**`right`**：两列内容。**`answer`**：和 left 一样长，`answer[i]` 是左边第 i 项该连的右边下标（从 0 开始）；不该连的写 `null`。
- `multi`：`true` 时右边一项可以被左边多项连（默认一对一）。
- 判法：每一条连线都对，不多不少。
```json
{ "id": "q15", "type": "match", "stem": "把相等的量连起来。",
  "left": ["$2$ 米 $5$ 厘米", "$3$ 千克 $40$ 克", "$1$ 时 $20$ 分"], "right": ["$80$ 分", "$205$ 厘米", "$3040$ 克"], "answer": [1, 2, 0], "difficulty": 1 }
```

### order 步骤排序（证明题、解题步骤）
步骤按正确顺序写在 `steps` 里即可，显示时程序会自动打乱。学生依次点步骤组成证明，可以选每步的理由。
- **`steps`**：每一步的文字（可含公式）。**`answer`**：正确顺序（steps 下标数组）。可以有不在 answer 里的干扰步骤。
- `alternatives`（可选）：其他也对的完整顺序，如 `[[1,0,2,3]]`。
- `constraints`（可选）：只要求部分先后关系时用，写成 `[[先, 后], ...]`；此时学生必须用到 answer 里的全部步骤（不多不少），并满足所有先后关系。
- `reasons`（可选）：`{ "options": ["已知","已证","等式的性质","对顶角相等","SAS","ASA","SSS"], "answer": [每一步理由的下标, 不需要理由的写 null] }`；某步几个理由都行就写数组，如 `[1, 2]`。
- 判法：顺序对（等于 answer、某个 alternatives，或满足 constraints），且每个需要理由的步骤理由都对。
```json
{ "id": "q16", "type": "order", "stem": "点 $B,E,C,F$ 在同一直线上，$AB=DE$，$\\angle B=\\angle DEF$，$BE=CF$。求证：$\\triangle ABC\\cong\\triangle DEF$。",
  "steps": ["$\\because BE=CF$", "$\\therefore BE+EC=CF+EC$，即 $BC=EF$", "在 $\\triangle ABC$ 和 $\\triangle DEF$ 中，$AB=DE$", "$\\angle B=\\angle DEF$", "$BC=EF$", "$\\therefore \\triangle ABC\\cong\\triangle DEF$"],
  "answer": [0, 1, 2, 3, 4, 5],
  "reasons": { "options": ["已知","已证","等式的性质","对顶角相等","SAS","ASA","SSS"], "answer": [0, 2, 0, 0, 1, 4] }, "difficulty": 2 }
```

### steps 多问解答题
一道大题分几问，一次显示一问；每答完一问立即显示对错，错了会给出正确答案，学生接着做下一问。
- **`stem`**：大题的已知条件。**`parts`**：每一问是一道完整的小题，`type` 可以是 `fill`、`choice` 或上面任何一种交互题型，字段和单独出题时一样（小问的 `stem` 写成“(1) ……”）。
- 判法：每一问分别判；全部答对整题才算对（界面会标出哪几问对了）。
```json
{ "id": "q17", "type": "steps", "stem": "已知等差数列 $\\{a_n\\}$ 中，$a_1=3$，$a_4=12$。",
  "parts": [
    { "stem": "(1) 求公差 $d$。$d=$ ____", "type": "fill", "answer": "3", "answerKind": "number" },
    { "stem": "(2) 求通项公式。$a_n=$ ____", "type": "fill", "answer": "3*n", "answerKind": "expr" },
    { "stem": "(3) $48$ 是这个数列的第几项？", "type": "choice", "choices": ["第 $15$ 项","第 $16$ 项","第 $17$ 项","不是数列中的项"], "answer": 1 }
  ], "difficulty": 2 }
```

## 更多答题形式（来自真实试卷的整理）

### 多选 multi（新高考多选题、"填序号"类）
```json
{ "id": "q9", "type": "multi", "stem": "（多选）已知函数 $f(x)=\\sin 2x$，则", "choices": ["最小正周期是 $\\pi$", "图象关于原点对称", "在 $[0,\\frac{\\pi}{2}]$ 上单调递增", "最大值为 2"],
  "answer": [0, 1], "explain": "...", "difficulty": 2 }
```
- answer 是正确选项下标的数组（1~4 个）；必须全对才算对。选项至少 3 个。

### 区间/解集 fill + answerKind "interval"
```json
{ "id": "q3", "type": "fill", "stem": "不等式 $x^2-3x+2>0$ 的解集是 ____", "answerKind": "interval", "answer": "(-∞,1)∪(2,+∞)", "explain": "...", "difficulty": 2 }
```
- 写法：`[1,3)`、`(-∞,2]`、`(-∞,1)∪(2,+∞)`、`{1,2}`、`∅`、`R`。无穷一律写 `∞`（不要写 inf），并集写 `∪`。端点只能是有理数。

### 答案不唯一 fill + accept
```json
{ "id": "q6", "type": "fill", "stem": "写出一个大于 2 且小于 3 的分数：____", "answerKind": "number",
  "accept": "v > 2 and v < 3 and v != floor(v)", "answerExample": "5/2", "reject": ["2", "3"], "answer": "5/2", "difficulty": 1 }
```
- accept 是 mathjs 布尔式：单空用变量 `v`；多空（answerKind tuple）用 `v1, v2, …`，并写 `"acceptCount": 2`。
- 必须给 answerExample（对的例子，显示给学生看）；建议给 reject（错的例子，校验会确认它们判错）。answer 照写一个正确值。

### 什么时候用什么形式（按真实试卷）
- 小学：口算、竖式（vertical）、判断（judge）、解决问题（steps：列式结果 + 单位题干里写好）、比较大小（choice：">"、"<"、"="）、连线（match）、平移/旋转/对称/画图形（grid）、统计图（bars）。
- 初中：数轴表示解集（numberline）、网格作图与描点画函数图像（grid）、几何证明（order：步骤排序 + 选理由）、解答题多问（steps）、答案不唯一（accept）。
- 高中：单选、多选（multi，每套卷 3 题）、区间/解集（interval）、解答题多问（steps，每问填最终结果，证明类小问用 order 或"选出正确的关键步骤"）、立体几何建系后填点坐标（tuple）。高考不考画图。
- 校验：`npm run validate`（含 scripts/validate_interactive.mjs，用网页同一套判题代码拿标准答案作答，必须判对）。
