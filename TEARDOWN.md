# 收摊清单（愿联高考）

愿联高考和你其他项目是分开的“另一个房间”。要整个关掉，按顺序删下面这些，删完就干净了，不影响 willinglink 主站的其他部分。

1. **willinglink 项目里的那一条转发规则**
   - Vercel → 项目 `willinglink` → Settings → Routes（项目路由），删掉源路径为 `/gaokao`、`/gaokao/:path*` 的那条 rewrite。
   - 这是唯一一处碰到 willinglink 的地方。
2. **Vercel 项目 `yuanlian-gaokao`**（团队 xiayu012）：Settings → 最底下 Delete Project。
   - 会一并删掉它的环境变量 `CRON_SECRET`、`DATABASE_URL`，以及两个每天一次的定时任务（/gaokao/api/train 训练推荐、/gaokao/api/collect 收集资源）。
3. **Neon 里的独立数据库 `yuanlian_gaokao`**（在 Neon 项目 `willinglink-dev`，默认分支 `br-small-mode-ah78nusy` 上）
   - 里面只有愿联高考自己的三张表：`events`（学习信号）、`kv`（推荐模型等）、`resources`（收集到的视频和百科链接）。
   - 删法：Neon 控制台 → 项目 willinglink-dev → Databases → 删掉 `yuanlian_gaokao`，或执行 `DROP DATABASE yuanlian_gaokao;`。
   - 只删这一个库。同一项目里 willinglink 自己的库（如 `neondb`）不要动。
4. **GitHub 仓库 `xiayu012/yuanlian-gaokao`**：Settings → Danger Zone → Delete this repository。

没有用到：独立域名、DNS 记录、付费服务、从其他项目复制的密钥。数据库是借 willinglink-dev 的 Neon 项目，但用的是单独的一个库，账号是那个项目原有的数据库账号 `neondb_owner`。
