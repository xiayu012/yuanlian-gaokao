// 取本次 GitHub Actions 运行的身份令牌（OIDC），网站据此认出是本仓库 main 上的工作流。打印到标准输出。
const url = process.env.ACTIONS_ID_TOKEN_REQUEST_URL, tok = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
if (!url || !tok) { console.error('no id-token permission'); process.exit(1); }
const r = await fetch(`${url}&audience=yuanlian-gaokao`, { headers: { authorization: `bearer ${tok}` } });
if (!r.ok) { console.error('oidc', r.status); process.exit(1); }
process.stdout.write((await r.json()).value);
