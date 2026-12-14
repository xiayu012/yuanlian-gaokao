// 存储：一个独立的 Vercel Blob 存储（收摊时整个删掉即可）。没配置时静默跳过。
import { put, list, del } from '@vercel/blob';
export const hasBlob = () => !!process.env.BLOB_READ_WRITE_TOKEN;
export async function putJSON(path, data) {
  if (!hasBlob()) return null;
  return put(path, JSON.stringify(data), { access: 'public', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true });
}
export async function putBytes(path, bytes) {
  if (!hasBlob()) return null;
  return put(path, Buffer.from(bytes), { access: 'public', contentType: 'application/octet-stream', addRandomSuffix: false, allowOverwrite: true });
}
export async function getBytes(path) {
  if (!hasBlob()) return null;
  const { blobs } = await list({ prefix: path, limit: 1 });
  const b = blobs.find(x => x.pathname === path);
  if (!b) return null;
  const r = await fetch(b.url + '?t=' + Date.now());
  return r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
}
export async function getJSON(path) { const b = await getBytes(path); return b ? JSON.parse(Buffer.from(b).toString('utf8')) : null; }
export async function listAll(prefix) {
  if (!hasBlob()) return [];
  const out = []; let cursor;
  do { const r = await list({ prefix, cursor, limit: 1000 }); out.push(...r.blobs); cursor = r.hasMore ? r.cursor : null; } while (cursor && out.length < 20000);
  return out;
}
export { del };
