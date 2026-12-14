# 收摊清单（愿联高考）

愿联高考和你其他项目是分开的“另一个房间”。要整个关掉，按顺序删下面这些，删完就干净了，不影响 willinglink 主站的其他部分。

1. **willinglink 项目里的那一条转发规则**
   - Vercel → 项目 `willinglink` → Settings → Routes（项目路由），删掉源路径为 `/gaokao`、`/gaokao/:path*` 的那条 rewrite。
   - 这是唯一一处碰到 willinglink 的地方。
2. **Vercel 项目 `yuanlian-gaokao`**（团队 xiayu012）：Settings → 最底下 Delete Project。
   - 会一并删掉它的环境变量 `CRON_SECRET`、`DATABASE_URL`，以及两个每天一次的定时任务（/gaokao/api/train 训练推荐、/gaokao/api/collect 收集资源）。
3. **Neon 里的独立数据库 `yuanlian_gaokao`**（在 Neon 项目 `willinglink-dev`，默认分支 `br-small-mode-ah78nusy` 上）
   - 里面只有愿联高考自己的五张表：`events`（学习信号）、`kv`（推荐模型等）、`resources`（收集到的视频和百科链接）、`chat_usage`（“问老师”每天的次数和花费）、`feedback`（学生在聊天里提的建议）。
   - 删法：Neon 控制台 → 项目 willinglink-dev → Databases → 删掉 `yuanlian_gaokao`，或执行 `DROP DATABASE yuanlian_gaokao;`。
   - 只删这一个库。同一项目里 willinglink 自己的库（如 `neondb`）不要动。
4. **GitHub 仓库 `xiayu012/yuanlian-gaokao`**：Settings → Danger Zone → Delete this repository。
   - 一并删掉两个定时工作流（`.github/workflows/feedback-issues.yml` 每 30 分钟把聊天建议开成 issue；`ai-dev.yml` 每 3 小时让 AI 按 issue 改代码开 PR）、它们开的 issue、标签（from-chat、bug、content、idea、ai-tried）和 `ai/issue-*` 分支。
   - 只想停掉 AI 改代码而保留网站：删掉这两个工作流文件即可。

**“问老师”聊天机器人用到的东西**：Vercel AI Gateway（本团队自带，按用量从 AI Gateway 余额里扣；余额为 0 时聊天只回“老师暂时不在”，不报错）。网站里的接口 `/gaokao/api/chat`（聊天）、`/gaokao/api/gh/feedback`、`/gaokao/api/gh/llm`（只认本仓库 main 上那两个工作流的 GitHub 身份令牌）。预览部署如果设了环境变量 `CHAT_MOCK=1`，会用假回复测界面，正式环境不受影响。

没有用到：独立域名、DNS 记录、从其他项目复制的密钥。付费的只有 Vercel Pro 和 AI Gateway 用量。数据库是借 willinglink-dev 的 Neon 项目，但用的是单独的一个库，账号是那个项目原有的数据库账号 `neondb_owner`。
