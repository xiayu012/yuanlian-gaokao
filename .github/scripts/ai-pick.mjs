// 挑一个还没让 AI 试过的聊天反馈 issue，打上 ai-tried，并把题目写进 prompt.md 给下一步。
import fs from 'node:fs';
const REPO = process.env.GITHUB_REPOSITORY, GH = process.env.GITHUB_TOKEN, want = Number(process.env.ISSUE || 0);
const gh = async (path, init = {}) => {
  const r = await fetch(`https://api.github.com/repos/${REPO}${path}`, { ...init, headers: { authorization: `Bearer ${GH}`, accept: 'application/vnd.github+json', 'content-type': 'application/json' } });
  if (!r.ok) throw new Error(`${path} ${r.status} ${await r.text()}`);
  return r.status === 204 ? null : r.json();
};
// 先探一下模型通道：AI 网关没余额（402）就这次不挑，留着下次。
{
  const { execFileSync } = await import('node:child_process');
  const id = execFileSync('node', [new URL('./oidc.mjs', import.meta.url).pathname]).toString();
  const site = process.env.SITE || 'https://willinglink.com/gaokao';
  const r = await fetch(`${site}/api/gh/llm/v1/messages/count_tokens`, {
    method: 'POST', headers: { 'x-api-key': id, 'content-type': 'application/json', 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: 'anthropic/claude-haiku-5.5', messages: [{ role: 'user', content: 'hi' }] }),
  });
  console.log('model channel', r.status);
  if (!r.ok) { fs.appendFileSync(process.env.GITHUB_OUTPUT, 'number=\n'); console.log('模型通道不可用（多半是 AI 网关没余额），这次跳过'); process.exit(0); }
}
let issue;
if (want) issue = await gh(`/issues/${want}`);
else {
  const list = await gh('/issues?state=open&labels=from-chat&sort=created&direction=asc&per_page=50');
  issue = list.find(i => !i.pull_request && !i.labels.some(l => l.name === 'ai-tried'));
}
const out = process.env.GITHUB_OUTPUT;
if (!issue || issue.state !== 'open' || !issue.labels.some(l => l.name === 'from-chat')) { fs.appendFileSync(out, 'number=\n'); console.log('nothing to do'); process.exit(0); }
await gh(`/issues/${issue.number}/labels`, { method: 'POST', body: JSON.stringify({ labels: ['ai-tried'] }) });
const text = `${issue.title}\n\n${issue.body || ''}`.slice(0, 8000);
fs.writeFileSync('issue.txt', text);
fs.appendFileSync(out, `number=${issue.number}\n`);
console.log('picked #' + issue.number);
