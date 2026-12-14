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
