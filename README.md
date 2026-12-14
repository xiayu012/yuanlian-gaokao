# 愿联高考

免费的“数字高中”：人教版数学，从小学一年级到高三。网址 https://willinglink.com/gaokao

- 首次进入：选大概年级 → 自适应定级（二分查找，每个单元最多 3 题）→ 从第一个没掌握的知识点开始。
- 主线：照搬学校课表，周一到周五每天一节新课；每课左边讲解、右边外部名师资源（只放链接），下面是练习（练习就是作业），学会为止。
- 掌握度：贝叶斯知识追踪（BKT）。学会后不再反复考，只按 1/3/7/16/35/80/180 天间隔复习抽查；答错退回主线重学。
- 挑战：系统主动推送最近学会内容里的难题。
- 高考数学预测分：常驻页面顶部，按新高考章节分值 × 掌握度估算，给区间。
- 推荐：Vowpal Wabbit 上下文老虎机（`/api/rank`），用“看完资源后的做题正确率”当奖励，每天训练一次（`/api/train`）。
- 学习记录只存在浏览器里，不需要注册。

## 内容
- `content/skeleton.json`：143 个单元（人教版目录）。`content/units/*.json`：512 个知识点、3711 道题（答案经 SymPy 复核）、760 个题目模板（答案由代码计算）。
- `content/resources/*.json`：外部资源链接（B 站讲解视频、百度百科），按播放量、收藏率、相关度默认排序。`/api/collect` 已写好但还没运行过（自动抓取需要 xia 点头），所以目前没有收录任何外部资源。
- 校验：`npm run validate`；模拟学生：`npm run simulate`。

## 部署
Vercel 项目 `yuanlian-gaokao`，basePath `/gaokao`，由 willinglink 项目的一条 rewrite 转到 willinglink.com/gaokao。收摊见 `TEARDOWN.md`。
