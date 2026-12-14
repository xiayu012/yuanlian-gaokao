// 存储：Neon 里一个独立的库 yuanlian_gaokao（和 willinglink 的数据分开，收摊时整库删掉）。没配置时静默跳过。
import { neon } from '@neondatabase/serverless';
let _sql = null;
export const hasDB = () => !!process.env.DATABASE_URL;
export function sql() {
  if (!hasDB()) return null;
  if (!_sql) _sql = neon(process.env.DATABASE_URL);
  return _sql;
}
export async function q(text, params = []) {
  const s = sql();
  if (!s) return [];
  return s.query(text, params);
}
export async function kvGet(k) {
  const r = await q('SELECT data FROM kv WHERE k = $1', [k]);
  return r[0]?.data ?? null;
}
export async function kvSet(k, data) {
  await q('INSERT INTO kv (k, data, at) VALUES ($1, $2::jsonb, now()) ON CONFLICT (k) DO UPDATE SET data = EXCLUDED.data, at = now()', [k, JSON.stringify(data)]);
}
export async function getModelBytes() {
  const d = await kvGet('model:cb');
  return d?.b64 ? new Uint8Array(Buffer.from(d.b64, 'base64')) : null;
}
export async function putModelBytes(bytes) { await kvSet('model:cb', { b64: Buffer.from(bytes).toString('base64') }); }
