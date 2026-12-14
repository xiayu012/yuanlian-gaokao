// 把 AI 的改动推到 ai/issue-N 分支并开 PR（只开不合并），在 issue 下留言说明。
import fs from 'node:fs';
import { execFileSync as x } from 'node:child_process';
const REPO = process.env.GITHUB_REPOSITORY, GH = process.env.GITHUB_TOKEN, N = Number(process.env.ISSUE), TEST = process.env.TEST || '没跑';
const gh = async (path, body) => {
  const r = await fetch(`https://api.github.com/repos/${REPO}${path}`, { method: 'POST', headers: { authorization: `Bearer ${GH}`, accept: 'application/vnd.github+json', 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { ok: r.ok, status: r.status, json: r.ok ? await r.json() : await r.text() };
};
const summary = fs.readFileSync('/tmp/change/summary.md', 'utf8').slice(0, 5000);
const patch = '/tmp/change/agent.patch';
const fence = s => '```text\n' + s.replace(/`/g, 'ˋ') + '\n```';
if (!fs.existsSync(patch) || !fs.statSync(patch).size) {
  await gh(`/issues/${N}/comments`, { body: `AI 看过了，这次没有改代码。它的说明：\n\n${fence(summary)}\n\n运行记录：${process.env.RUN_URL}` });
  process.exit(0);
}
const branch = `ai/issue-${N}`;
x('git', ['config', 'user.name', 'github-actions[bot]']);
x('git', ['config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com']);
x('git', ['checkout', '-B', branch]);
x('git', ['apply', '--index', patch]);
x('git', ['commit', '-m', `AI 按 #${N} 的反馈修改（待人审核）`]);
x('git', ['push', '-f', 'origin', branch]);
const body = [
  `根据学生反馈 #${N} 由 AI 自动修改。**不会自动合并，也不会自动部署，需要人审核。**`,
  '', `自动测试：${TEST}`, '', 'AI 的说明：', fence(summary), '', `运行记录：${process.env.RUN_URL}`,
].join('\n');
const pr = await gh('/pulls', { title: `AI 修改：#${N}`, head: branch, base: 'main', body, draft: true });
const link = pr.ok ? pr.json.html_url : `分支 ${branch}（开 PR 失败：${pr.status}）`;
console.log(link);
await gh(`/issues/${N}/comments`, { body: `AI 改了一版，等人审核：${link}\n测试：${TEST}` });
