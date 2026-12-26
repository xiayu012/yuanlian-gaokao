# 愿联高考

免费的“数字高中”：数学、英语、语文、物理，从小学一年级到高三。网址 https://willinglink.com/gaokao

- 首次进入：选大概年级 → 自适应定级（二分查找，每个单元最多 3 题）→ 从第一个没掌握的知识点开始。
- 主线：照搬学校课表，周一到周五每天一节新课；每课左边讲解、右边外部名师资源（只放链接），下面是练习（练习就是作业），学会为止。
- 掌握度：贝叶斯知识追踪（BKT）。学会后不再反复考，只按 1/3/7/16/35/80/180 天间隔复习抽查；答错退回主线重学。
- 挑战：系统主动推送最近学会内容里的难题。
- 高考数学预测分：常驻页面顶部，按新高考章节分值 × 掌握度估算，给区间。
- 推荐：Vowpal Wabbit 上下文老虎机（`/api/rank`），用“看完资源后的做题正确率”当奖励，每天训练一次（`/api/train`）。
- 学习记录只存在浏览器里，不需要注册。

## 四科
- 数学（上面说的都是数学）、英语（背词、阅读、听力、题型）、语文（默写、字词、现代文、真题）、物理，排在同一条“继续”里轮流出。
- 物理：八年级起。和数学用同一套引擎，单独一份进度（`st.ph`）；49 个单元、197 个知识点、60 节题型课在 `content/ph/units/`，规范见 `content/ph/PH_SPEC.md`；真题在 `content/ph/bank/`（散题）和 `content/ph/papers/`（整卷），来源和许可见 `content/ph/SOURCES.md`。高中可以选“我不考物理”。
- 物理判分 `src/lib/phys.mjs`：数值带容差（有效数字、范围），式子按代数等价；排课 `src/lib/ph.mjs`；构建 `scripts/build-ph.mjs`；校验 `scripts/validate_ph.mjs`，键盘体检 `scripts/audit_ph.mjs`，模拟学生 `scripts/sim_ph.mjs`。

## 内容
- `content/skeleton.json`：143 个单元（人教版目录）。`content/units/*.json`：512 个知识点、3711 道题（答案经 SymPy 复核）、760 个题目模板（答案由代码计算）。
- 外部资源链接（B 站讲解视频、百度百科）由 `/api/collect` 收集，按播放量、收藏率、相关度默认排序，存在独立库的 `resources` 表里，由 `/api/res/<单元>` 提供给上课页。
- 校验：`npm run validate`；模拟学生：`npm run simulate`。

## 部署
Vercel 项目 `yuanlian-gaokao`，basePath `/gaokao`，由 willinglink 项目的一条 rewrite 转到 willinglink.com/gaokao。收摊见 `TEARDOWN.md`。
