import { NextResponse } from 'next/server';
import { q, hasDB } from '@/lib/db.server';
import { verifyGithub } from '@/lib/ghoidc.server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// 学生在聊天里提的建议 → 本仓库的工作流取走，开成 GitHub issue。只有本仓库 main 上的 feedback-issues.yml 能调。
export async function GET(req) {
  if (!(await verifyGithub(req, ['feedback-issues.yml']))) return new NextResponse(null, { status: 401 });
  if (!hasDB()) return NextResponse.json({ items: [] });
  const items = await q('SELECT id, kind, title, body, ctx, at FROM feedback WHERE exported_at IS NULL ORDER BY id LIMIT 20');
  return NextResponse.json({ items });
}
// 开好 issue 后回报编号，标记为已导出
export async function POST(req) {
  if (!(await verifyGithub(req, ['feedback-issues.yml']))) return new NextResponse(null, { status: 401 });
  let b; try { b = await req.json(); } catch { return new NextResponse(null, { status: 400 }); }
  const id = Number(b?.id), issue = Number(b?.issue) || null;
  if (!id) return new NextResponse(null, { status: 400 });
  await q('UPDATE feedback SET exported_at = now(), issue = $2 WHERE id = $1', [id, issue]);
  return new NextResponse(null, { status: 204 });
}
