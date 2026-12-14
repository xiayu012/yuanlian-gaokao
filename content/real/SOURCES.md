# 真实练习题来源

`content/real/*.json` 由 `scripts/real_build.py`（练习题，"points"）和 `scripts/real_tal.py`（挑战题，"challenge"）生成，不要手改；重新生成：

```
python3 -I scripts/real_build.py && python3 -I scripts/real_tal.py && python3 scripts/validate_real.py
```

| 数据集 | 内容 | 链接 | 许可 | 用法 |
|---|---|---|---|---|
| Ape210K | 约 21 万道小学数学应用题（题目、算式、答案），来自国内 K-12 作业平台 | https://github.com/Chenny0808/ape210k | 仓库公开发布供研究使用（见仓库说明） | 按知识点规则挑题，算式用精确分数重算核对答案，改写成填空题（src：练习题库） |
| CMATH | 600 道小学 1~6 年级数学应用题（dev 集） | https://github.com/XiaoMi/cmath | CC BY 4.0 | 同上；没有算式的题用题中数字搜索出唯一算式再核对 |
| TAL-SCQ5K-CN | 5000 道竞赛/测评单选题（小学到高中，带出处） | https://github.com/math-eval/TAL-SCQ5K | MIT | 按年级+知识点路径+关键词映射到知识点，作为挑战题（src：原出处） |

署名：CMATH © Xiaomi（CC BY 4.0，https://creativecommons.org/licenses/by/4.0/ ）；TAL-SCQ5K © TAL Education Group（MIT）。
题干只做了格式改写（分数写成 KaTeX、补填空横线和单位、去掉“用方程解”等作答要求），讲解（explain）是按算式重新生成的。
