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

// 不是给学生讲课的视频：思维导图、老师面试试讲/说课（对着空教室讲）、舞蹈、游戏梗、编程、大学课程等
export const NOT_LESSON = /思维导图|知识导图|导图|手抄报|鬼畜|搞笑|表情包|混剪|卡点|BGM|音乐|歌曲|\bMV\b|vlog|开箱|宣传片|招生|广告|抖音|快手|直播切片|高光|reaction|配音|沙雕|整活|舞蹈|律动|印刷|教师资格|教资|教招|面试|试讲|说课|考编|教师招聘|教师编制|特岗|末地|我的世界|minecraft|python|C语言|编程|概率论|数理统计|高等数学|高数|专升本|考研/i;
export function lessonLike(title, duration) {
  if (NOT_LESSON.test(title || '')) return 'not a lesson';
  if (duration != null && duration < 120) return 'too short';
  return null;
}
const nap = ms => new Promise(r => setTimeout(r, ms));
// B 站嫌问得太快时，不说错，只给一张空答卷（code 0 + v_voucher，或 -352/-412/-799）。这不等于视频放不了：
// 换个游客身份、歇一会儿再问；问了几次还是这样就抛错，由调用的地方当“还不知道”处理，绝不能当成放不了。
const THROTTLED = new Set([-352, -412, -799, -509, -403]);
async function ask(makeUrl, tries = 3) {
  for (let i = 0; ; i++) {
    const s = await session();
    const h = { 'user-agent': UA, cookie: s.cookie, referer: 'https://www.bilibili.com/' };
    let j = null;
    const r = await fetch(makeUrl(s), { headers: h, signal: AbortSignal.timeout(8000) });
    try { j = await r.json(); } catch {}
    if (j && !THROTTLED.has(j.code) && !j.data?.v_voucher) return j;
    if (i >= tries - 1) throw new Error('throttled');
    sess = null; await nap(1500 * (i + 1));
  }
}
// 一个视频现在还能不能在外链播放器里放：稿件正常、不是充电/付费专属、html5 能拿到播放地址。
// ok: true 能放，false 放不了，null 被限流没问出来
export async function checkVideo(bvid) {
  const v = await ask(() => 'https://api.bilibili.com/x/web-interface/view?bvid=' + bvid);
  if (v.code !== 0) return { ok: false, why: `view ${v.code} ${v.message || ''}`.trim() };
  const d = v.data || {};
  if (d.state !== 0 && d.state !== 1) return { ok: false, why: `state ${d.state}` };
  if (d.is_upower_exclusive || d.rights?.arc_pay || d.rights?.ugc_pay || d.is_chargeable_season) return { ok: false, why: 'paid' };
  const bad = lessonLike(d.title, d.duration);
  if (bad) return { ok: false, why: bad, title: d.title, duration: d.duration };
  const cid = d.cid || d.pages?.[0]?.cid;
  if (!cid) return { ok: false, why: 'no cid' };
  const base = { bvid, cid, qn: 16, fnval: 1, platform: 'html5', high_quality: 1 };
  let p;
  try { p = await ask(s => 'https://api.bilibili.com/x/player/wbi/playurl?' + sign(base, s.mixin), 1); }
  catch { // 被限流：换老接口再问；还是不肯说，就记“不知道”（稿件本身是正常的），以后再查
    try { p = await ask(() => 'https://api.bilibili.com/x/player/playurl?' + new URLSearchParams(base), 2); }
    catch { return { ok: null, why: 'throttled', duration: d.duration, title: d.title }; }
  }
  if (p.code !== 0) return { ok: false, why: `play ${p.code} ${p.message || ''}`.trim() };
  if (!(p.data?.durl?.length || p.data?.dash)) return { ok: false, why: 'no stream' };
  const meta = { author: d.owner?.name, plays: d.stat?.view, favs: d.stat?.favorite, likes: d.stat?.like, parts: d.pages?.length || 1, p1: d.pages?.[0]?.part };
  // 真能放的流，长度应该和第一段的时长对得上（多段视频的总时长是各段加起来的）；只给几秒（试看、占位片）的算放不了
  const tl = (p.data.timelength || 0) / 1000, len = d.pages?.[0]?.duration || d.duration;
  if (tl && len && tl < Math.min(len * 0.8, len - 20)) return { ok: false, why: `short stream ${Math.round(tl)}s of ${len}s`, title: d.title, duration: d.duration, meta };
  return { ok: true, duration: d.duration, title: d.title, meta };
}
