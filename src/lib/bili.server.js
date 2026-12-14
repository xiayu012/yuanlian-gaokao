// B 站接口的公共部分：游客会话 + wbi 签名（收集视频、检查视频能不能播都用它）
import crypto from 'node:crypto';
const MIX = [46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35, 27, 43, 5, 49, 33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13, 37, 48, 7, 16, 24, 55, 40, 61, 26, 17, 0, 1, 60, 51, 30, 4, 22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11, 36, 20, 34, 44, 52];
export const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
let sess = null;
export async function session() {
  if (sess && Date.now() - sess.at < 20 * 60e3) return sess;
  const home = await fetch('https://www.bilibili.com/', { headers: { 'user-agent': UA } });
  const set = home.headers.getSetCookie?.() || [];
  let cookie = set.map(c => c.split(';')[0]).join('; ');
  try {
    const spi = await (await fetch('https://api.bilibili.com/x/frontend/finger/spi', { headers: { 'user-agent': UA } })).json();
    if (spi?.data?.b_3) cookie += `; buvid3=${spi.data.b_3}; buvid4=${encodeURIComponent(spi.data.b_4 || '')}`;
  } catch {}
  const nav = await (await fetch('https://api.bilibili.com/x/web-interface/nav', { headers: { 'user-agent': UA, cookie } })).json();
  const k = u => u.split('/').pop().split('.')[0];
  const raw = k(nav.data.wbi_img.img_url) + k(nav.data.wbi_img.sub_url);
  sess = { cookie, mixin: MIX.map(i => raw[i]).join('').slice(0, 32), at: Date.now() };
  return sess;
}
export function sign(params, mixin) {
  const p = { ...params, wts: Math.floor(Date.now() / 1000) };
  const q = Object.keys(p).sort().map(k => `${encodeURIComponent(k)}=${encodeURIComponent(String(p[k]).replace(/[!'()*]/g, ''))}`).join('&');
  return q + '&w_rid=' + crypto.createHash('md5').update(q + mixin).digest('hex');
}

// 一个视频现在还能不能在外链播放器里放：稿件正常、不是充电/付费专属、html5 能拿到播放地址
export async function checkVideo(bvid) {
  const s = await session();
  const h = { 'user-agent': UA, cookie: s.cookie, referer: 'https://www.bilibili.com/' };
  const v = await (await fetch('https://api.bilibili.com/x/web-interface/view?bvid=' + bvid, { headers: h, signal: AbortSignal.timeout(8000) })).json();
  if (v.code !== 0) return { ok: false, why: `view ${v.code} ${v.message || ''}`.trim() };
  const d = v.data || {};
  if (d.state !== 0 && d.state !== 1) return { ok: false, why: `state ${d.state}` };
  if (d.is_upower_exclusive || d.rights?.arc_pay || d.rights?.ugc_pay || d.is_chargeable_season) return { ok: false, why: 'paid' };
  const cid = d.cid || d.pages?.[0]?.cid;
  if (!cid) return { ok: false, why: 'no cid' };
  const url = 'https://api.bilibili.com/x/player/wbi/playurl?' + sign({ bvid, cid, qn: 16, fnval: 1, platform: 'html5', high_quality: 1 }, s.mixin);
  const p = await (await fetch(url, { headers: h, signal: AbortSignal.timeout(8000) })).json();
  if (p.code !== 0) return { ok: false, why: `play ${p.code} ${p.message || ''}`.trim() };
  if (!(p.data?.durl?.length || p.data?.dash)) return { ok: false, why: 'no stream' };
  return { ok: true, duration: d.duration };
}
