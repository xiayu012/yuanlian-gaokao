# 收摊清单（愿联高考）

愿联高考和你其他项目是分开的“另一个房间”。要整个关掉，按顺序删下面这些，删完就干净了，不影响 willinglink 主站的其他部分。

1. **willinglink 项目里的那一条转发规则**
   - Vercel → 项目 `willinglink` → Settings → Routes（项目路由），删掉源路径为 `/gaokao`、`/gaokao/:path*` 的那条 rewrite。
   - 这是唯一一处碰到 willinglink 的地方。
2. **Vercel 项目 `yuanlian-gaokao`**（团队 xiayu012）：Settings → 最底下 Delete Project。
   - 会一并删掉它的环境变量 `CRON_SECRET`，以及每天一次的定时任务（/gaokao/api/train）。
3. （如果以后接了存储）存放学习信号和推荐模型的存储：目前还没有，接上时补在这里。
4. **GitHub 仓库 `xiayu012/yuanlian-gaokao`**：Settings → Danger Zone → Delete this repository。

没有用到：数据库（Neon）、独立域名、DNS 记录、付费服务、从其他项目复制的密钥。
