// 只认本仓库 main 分支上指定工作流发出的 GitHub Actions 身份令牌（OIDC），不需要在两边存任何密钥。
import crypto from 'node:crypto';

const ISS = 'https://token.actions.githubusercontent.com';
export const REPO = 'xiayu012/yuanlian-gaokao';
export const AUD = 'yuanlian-gaokao';
let jwks = null, jwksAt = 0;

async function keys() {
  if (!jwks || Date.now() - jwksAt > 3600e3) {
    const r = await fetch(`${ISS}/.well-known/jwks`);
    if (!r.ok) throw new Error('jwks');
    jwks = (await r.json()).keys || []; jwksAt = Date.now();
  }
  return jwks;
}
const b64 = s => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');

// workflows：允许的工作流文件名，如 ['feedback-issues.yml']。通过返回 claims，否则 null。
export async function verifyGithub(req, workflows) {
  const auth = req.headers.get('authorization') || '';
  const tok = auth.startsWith('Bearer ') ? auth.slice(7).trim() : (req.headers.get('x-api-key') || '').trim();
  const parts = tok.split('.');
  if (parts.length !== 3) return null;
  try {
    const head = JSON.parse(b64(parts[0]).toString());
    if (head.alg !== 'RS256') return null;
    let jwk = (await keys()).find(k => k.kid === head.kid);
    if (!jwk) { jwks = null; jwk = (await keys()).find(k => k.kid === head.kid); }
    if (!jwk) return null;
    const ok = crypto.verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), crypto.createPublicKey({ key: jwk, format: 'jwk' }), b64(parts[2]));
    if (!ok) return null;
    const c = JSON.parse(b64(parts[1]).toString());
    const now = Date.now() / 1000;
    if (c.iss !== ISS || c.repository !== REPO || c.exp < now || (c.nbf && c.nbf > now + 60)) return null;
    if (!(Array.isArray(c.aud) ? c.aud.includes(AUD) : c.aud === AUD)) return null;
    if (c.ref !== 'refs/heads/main') return null;
    const wf = String(c.job_workflow_ref || c.workflow_ref || '');
    if (!workflows.some(w => wf.startsWith(`${REPO}/.github/workflows/${w}@refs/heads/main`))) return null;
    return c;
  } catch { return null; }
}
