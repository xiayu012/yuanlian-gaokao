# 丰富内容规范（content/rich/<单元id>.json）

目的：让每个知识点有**多种讲法**（学生卡住时系统自动换一种）、**更多题目**（不同题型、难度阶梯）、**变式模板**（重做永远不是同一道题），以及从公开题库里**匹配真实练习题**的规则。
这个文件只“追加”，不改 `content/units/` 里原有的讲解和题目（原讲解算作“标准讲法”）。构建时合并进单元数据。

```json
{
  "unit": "g8bu04",
  "points": {
    "g8bu04p02": {
      "ways": [ ... 3 种讲法 ... ],
      "questions": [ ... 10 道新题 ... ],
      "templates": [ ... 3~4 个变式模板 ... ],
      "match": { ... 真实题库匹配规则（只有小学、初中需要）... }
    }
  }
}
```
单元里**每个知识点**（`content/units/<单元>.json` 的 points，不含题型课）都要有一项。

## 一、讲法 ways（每个知识点 3 种，和原讲解都不一样）

```json
{ "id": "w1", "kind": "see", "title": "拖一拖：k 和 b 各管什么",
  "body": "Markdown，可含 $...$。150~320 字。",
  "explore": { "kind": "graph", ... },
  "check": { "stem": "...", "type": "choice", "choices": [...], "answer": 0, "explain": "..." } }
```
- `kind` 必须是下面之一，三种讲法用**三种不同的 kind**：
  - `see`：**动手看**——具体、直观（具体→形象→抽象）。**必须带 `explore` 互动图**（见第四节），body 写“拖动……你会看到……因为……”，引导学生自己发现规律，最后一句点出结论。
  - `example`：**先看例题**——一道和原讲解不同的完整例题（每步写清为什么），再给一道只写了一半的“接着做”（最后一步留给学生想，下一句给答案）。
  - `mistake`：**易错对照**——给出一个典型错误解法（学生真会犯的），让学生先找错在哪，再讲为什么错、怎么避免；最好把对的和错的并排对比。
  - `story`：**生活里的它**——从一个真实情境讲起（买东西、分东西、走路、手机套餐、温度……），再抽象到数学。小学优先用。
  - `formal`：**讲透道理**——为什么成立（推导、证明、和旧知识的联系），适合初中、高中。
  - `steps`：**拆成小步**——把方法拆成 3~5 个小步骤，每步一句话加一个最小例子；给卡住的学生用。
- 推荐组合：小学 `see + story + mistake`（或 `steps`）；初中 `see + example + mistake`；高中 `see + formal + mistake`（或 `example`）。概念类知识点也要有 `see`（找一个能拖、能点的图）。
- 一二年级：句子短、字少（120~200 字），多用“你数一数”“你拖一拖”。
- `check`（可选，推荐给 see 和 mistake）：看完马上答的一道小题（choice 或 judge 或 fill），用来确认学生懂了。格式同普通题目（不需要 id、difficulty）。
- 讲解、例题全部原创，不照抄教材或网站。

## 二、新题 questions（每个知识点 10 道）

格式、题型、校验和 `CONTENT_SPEC.md` 完全一样（fill、choice、multi、judge、match、order、numberline、grid、bars、vertical、steps、interval、accept……）。要求：
- id 用 `r1`…`r10`（不和原题 q1… 冲突）。
- 难度阶梯：`difficulty` 1 有 3 道、2 有 4 道、3 有 3 道。
- **按真实试卷的样子出**：小学像期中期末卷和练习册（口算、填空、判断、选择、操作、解决问题）；初中像期中期末卷和中考卷（选择、填空、解答题多问、作图、证明排序）；高中像月考和高考卷。每道题加 `"style"` 字段说明它仿的是哪类题，取值：`口算`、`填空`、`判断`、`选择`、`操作`、`解决问题`、`期末压轴`、`中考选择`、`中考填空`、`中考解答`、`高考单选`、`高考多选`、`高考填空`、`高考解答`。
- 至少 4 种不同 type；和原有题目、彼此之间都不能重复（换数字不算新题）。
- 能算的题必须写 `verify`；所有题必须通过校验。`explain` 必写，讲清思路（2~4 句）。
- 不出依赖图片的题，除非同一道题里给了 `svg`。

## 三、变式模板 templates（每个知识点 3~4 个）

模板由代码随机出题、代码算答案，学生重做永远不会碰到同一道题。格式同 `CONTENT_SPEC.md`，另外新增：
- id 用 `v1`…`v4`。
- **结构要不同**，不只是换数字：例如“正着算 / 倒着求 / 放进情境 / 找错误”。三个难度都要有（`difficulty` 1、2、3 各至少一个）。
- 占位符：`{a}` 原样；`{a:tex}` 把分数写成 `\frac{}{}`（放在 `$...$` 里用）；`{a:abs}` 取绝对值；`{k:c}` 当系数写（1 不写，-1 只写负号）；`{b:+}` 当加上的一项写（显示 `+3` 或 `-3`，0 时整项不写）；`{q:cn}` 写成汉字一~十。
  - **式子里一定用 `{k:c}x{b:+}` 这种写法**，不要写 `{k}x+{b}`（会显示成 `1x+(-3)`，很难看）。
- 选择题模板：
```json
{ "id": "v2", "type": "choice", "stem": "一次函数 $y={k}x+{b}$ 的图象不经过第几象限？",
  "vars": {"k": {"choose": [-3,-2,-1,1,2,3]}, "b": {"choose": [-4,-3,-2,2,3,4]}},
  "let": {"q": "k>0 and b>0 ? 4 : (k>0 and b<0 ? 2 : (k<0 and b>0 ? 3 : 1))"},
  "choices": ["第{q}象限", "...", "..."], "difficulty": 2 }
```
  - `choices` 第一个是正确答案（显示时会打乱）。以 `=` 开头的选项是 mathjs 式子，会算出值并显示成公式（如 `"=a/b"`）；其他选项是文字，可含 `{变量}`。
  - 选项必须两两不同：撞车时会重抽，所以要保证大多数抽法不撞车。
  - 文字选项不方便算时，可以用 `let` 先算好再放进 `{}`。mathjs 支持三元 `c ? x : y`、`and`、`or`、`not`。
- 判断题模板：`{ "id": "v3", "type": "judge", "stem": "${n}$ 是质数。", "vars": {...}, "truth": "mathjs 布尔式", "difficulty": 1 }`。
- 可选 `explain`（可含 `{变量}`）。
- `where` 必须容易满足（200 次里至少一半满足）。

## 四、互动图 explore（给 `see` 讲法用；学生拖、点、看，不判对错）

都用代码画（SVG），不需要任何图片和外部资源。字段 `kind` 加各自参数，所有参数都有默认值，可以只写需要改的。
**只能用下面这些 kind 和参数**：

| kind | 用途 | 参数（括号里是默认值） |
|---|---|---|
| `tenframe` | 10 以内数的组成、凑十法 | `a`(8) `b`(5)：两组圆点；`mode`："add"(凑十加法)、"split"(数的分成)、"sub"(破十减法) |
| `blocks` | 位值：个十百（千） | `n`(234)，`max`(999)，`dec`(0，1=小数：把一个大方块看成 1，显示 0.1、0.01) |
| `clock` | 认钟表 | `h`(3) `m`(0)，`step`(5 分钟)，`mode`："read"(拖分针看时间) 或 "elapsed"(经过时间，参数 `h2` `m2`) |
| `numline` | 数轴上的加减、相反数、绝对值、有理数加法 | `a`(3) `b`(-5) `op`("+"或"-") `min`(-10) `max`(10) `step`(1) `show`(["hop"]，可加 "abs" "opposite") |
| `fraction` | 分数意义、比较、等值、加减 | `n`(3) `d`(4) `shape`("bar"/"circle"/"set") `n2` `d2`（给了就并排比较），`maxD`(12)，`mode`("show"/"equal"/"add") |
| `array` | 乘法意义、乘法分配律、面积模型（两位数乘法、多项式乘法） | `r`(3) `c`(4) `max`(10)；`mode`："dots"(点阵) 或 "area"(面积模型，`a`(23) `b`(14) 按位拆开；`algebra`:true 时显示 (a+b)(c+d)) |
| `share` | 除法：平均分、有余数 | `n`(17) `k`(5)，`mode`："groups"(每份几个) 或 "each"(每 k 个一份) |
| `angle` | 角的大小、量角器、角的分类 | `deg`(60)，`show`(["protractor"]，可加 "type") |
| `area` | 面积公式推导（剪拼） | `shape`："rect"/"para"/"tri"/"trap"/"circle"，`a`(6) `b`(4) `h`(3) `r`(3)；有“剪拼”按钮演示转化 |
| `box` | 长方体/正方体体积、表面积、展开图 | `l`(4) `w`(3) `h`(2)，`mode`："volume"/"surface"/"net" |
| `solid` | 圆柱、圆锥、球、棱柱、棱锥（转动看、展开、体积关系） | `shape`："cylinder"/"cone"/"sphere"/"prism"/"pyramid"/"cube"，`r`(2) `h`(4)，`show`(["unroll"]，可加 "volume" "section" "diagonal") |
| `cubes` | 观察物体、三视图 | `cubes`：[[x,y,z],...] 小正方体位置（z 向上），默认一个 L 形；可转动，按钮看正面/左面/上面 |
| `balance` | 等式性质、解方程 | `a`(3) `b`(5) `c`(20)：天平上 ax+b=c；按钮“两边减 b”“两边除以 a”；`hide`(false，true 时 x 的值先不显示) |
| `graph` | 一切函数图象（一次、二次、反比例、指数、对数、幂、三角、导数切线） | `fns`：[{ "f":"k*x+b", "color":0 }]（mathjs 式子，可用参数名）；`params`：{ "k":[最小,最大,步长,初值], ... }；`x`([-6,6]) `y`([-6,6])；`show`：可含 "roots"(零点) "vertex"(顶点) "intercepts"(与坐标轴交点) "tangent"(在参数 t 处的切线，需要 params 里有 t) "points"(只画整数点，给数列用) "asymptote"；`grid`(true) |
| `unitcircle` | 任意角、三角函数定义、诱导公式 | `deg`(30)，`show`(["sin","cos"]，可加 "tan" "wave"：同时画出正弦曲线) |
| `triangle` | 三角形内角和、三边关系、勾股定理、中位线、高、相似、全等、解三角形 | `A`([0,0]) `B`([6,0]) `C`([2,4])（拖动顶点），`show`：可含 "angles" "sides" "sum"(内角和撕拼) "pythag"(三边上的正方形) "midline" "altitude" "median" "bisector" "incircle" "circumcircle" "area" "law"(正弦/余弦定理数值) |
| `polygon` | 平行四边形、矩形、菱形、正方形、梯形的性质；多边形内角和 | `type`："para"/"rect"/"rhombus"/"square"/"trap"/"free"，`n`(5，free 时边数)，`show`：可含 "diagonals" "angles" "sides" "sum" |
| `circle` | 圆的周长、面积、圆心角圆周角、切线、弦 | `r`(3)，`show`：可含 "roll"(滚一圈量周长) "sectors"(切开拼成近似长方形) "inscribed"(圆周角=圆心角一半) "tangent" "chord" "arc" |
| `coord` | 平面直角坐标系、点的坐标、象限、对称、平移 | `x`(3) `y`(2)（拖动点），`show`：可含 "quadrant" "reflect"(关于轴/原点对称点) "translate"(参数 `dx` `dy`) "distance" |
| `transform` | 图形的平移、旋转、轴对称、位似 | `shape`([[0,0],[3,0],[1,2]])，`op`："translate"/"rotate"/"reflect"/"scale"，`grid`(true) |
| `vectors` | 向量加减、数乘、数量积、投影、坐标 | `a`([3,1]) `b`([1,2])（拖动终点），`show`：可含 "sum" "diff" "scale"(参数 `k`) "dot" "proj" "coords" |
| `dice` | 随机事件、频率和概率、古典概型 | `mode`："coin"/"die"/"twodice"(两个骰子点数和)/"spinner"/"bag"（不写 mode 时：有 balls 就是 bag，有 sectors 就是 spinner，否则 die），`sectors`（spinner 的份数，默认 [1,1,1,1]），`balls`（bag：如 {"红":3,"白":2}）；按钮“做 10 次”“做 100 次”，频率条和理论概率对比 |
| `data` | 平均数、中位数、众数、极差、方差、箱线 | `values`([3,5,5,7,9])（拖动数据点），`show`：可含 "mean" "median" "mode" "range" "var" "box" |
| `seq` | 等差、等比数列，求和（倒序相加、错位相减） | `type`："arith"/"geo"，`a1`(2) `d`(3) `q`(2) `n`(8)，`show`：可含 "sum" "pair"(首尾配对) |
| `conic` | 椭圆、双曲线、抛物线的定义和性质 | `type`："ellipse"/"hyperbola"/"parabola"，`a`(4) `b`(3) `p`(2)，`show`：可含 "foci" "sum"(到两焦点距离和/差) "directrix" "asym" |
| `percent` | 百分数、小数、分数互化（百格图） | `p`(35)，`show`(["fraction","decimal"]) |
| `bars` | 统计图读图（条形/折线/扇形切换） | `categories`、`values`、`chart`("bar"/"line"/"pie") |

用法提示：
- `body` 里写清**让学生做什么**（“把 k 从 1 拖到 -1”），和**该注意看什么**。
- 一个 explore 只演示一件事；参数初值选一个好例子。
- `graph` 的参数名用单个字母或短词（k、b、a、h、t、w），不要和 x、y、e、pi 冲突。
- 没有合适的 kind 时，`see` 讲法可以用 `"explore": {"kind": "svg", "svg": "<svg ...>"}`（静态 SVG，规则同 diagram），但尽量用上表的互动图。

## 五、真实题库匹配 match（只给小学 g1~g6、初中 g7~g9）

我们有两个公开题库：
- **Ape210K**：20 万道真实的小学数学应用题（来自国内中小学作业、练习，题目+答案，答案是一个数）。
- **TAL-SCQ5K**：5000 道真实的竞赛/测评选择题（小学到高中，带出处，如“2017年全国小学生数学学习能力测评四年级竞赛复赛第7题”）。

脚本会用你写的规则从题库里挑出属于这个知识点的题。规则要**准**（宁缺毋滥）：
```json
"match": {
  "all": ["鸡", "兔"],          // 题目里必须全部出现的词（可写正则）
  "any": ["脚", "腿"],           // 至少出现一个（可省略）
  "none": ["%", "分之", "小数"],  // 出现任何一个就不要（排除超纲内容）
  "nums": "int",                // 题中允许的数：int 只整数，dec 可以有小数，frac 可以有分数，any 都行
  "max": 1000,                  // 题中数字的最大值（可省略）
  "ops": "+-*/",                // 答案式子允许的运算（Ape210K 有算式），如 "+-" 只要加减法
  "maxOps": 3,                  // 算式里最多几个运算（越少越简单，可省略）
  "ans": "int"                  // 答案要求：int 正整数 / dec / frac / any
}
```
- 一年级“20 以内加法”这种：`"nums":"int","max":20,"ops":"+","maxOps":1`；`all`/`any` 可以写 `"一共|共有|合起来"`。
- 有的知识点在应用题里体现不出来（如“认识图形”“位置”），写 `"match": null`。
- 初中只有少量匹配（TAL 里“课内体系”的题），规则同上，`nums` 写 any。

## 六、自检（交稿前必须全部通过）
```
node scripts/validate_rich.mjs content/rich/<单元>.json
```
它会检查：每个知识点都有、ways 的 kind 和 explore 参数合法、questions 和 templates 用原来那套校验（SymPy 核对 verify、模板抽 200 次、互动题用标准答案判一遍）。
