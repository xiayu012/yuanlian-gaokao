import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { waitUntil } from '@vercel/functions';
import { q, hasDB } from '@/lib/db.server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

// 资源收集（维护用，需密钥）：在 B 站搜每个知识点的讲解视频，按口碑信号过滤、给默认排序；
// 再找百度百科词条作为图文资源。只存链接，不存内容。结果存进独立库的 resources 表。
const GRADE_Q = ['', '一年级', '二年级', '三年级', '四年级', '五年级', '六年级', '七年级', '八年级', '九年级', '高一', '高二', '高三'];
const MIX = [46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35, 27, 43, 5, 49, 33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13, 37, 48, 7, 16, 24, 55, 40, 61, 26, 17, 0, 1, 60, 51, 30, 4, 22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11, 36, 20, 34, 44, 52];
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
let sess = null;
async function session() {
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
function sign(params, mixin) {
  const p = { ...params, wts: Math.floor(Date.now() / 1000) };
  const q = Object.keys(p).sort().map(k => `${encodeURIComponent(k)}=${encodeURIComponent(String(p[k]).replace(/[!'()*]/g, ''))}`).join('&');
  return q + '&w_rid=' + crypto.createHash('md5').update(q + mixin).digest('hex');
}
const strip = s => String(s || '').replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, ' ').trim();
const dur = s => String(s || '0').split(':').reduce((a, b) => a * 60 + (+b || 0), 0);
async function biliSearch(keyword) {
  const s = await session();
  const url = 'https://api.bilibili.com/x/web-interface/wbi/search/type?' + sign({ search_type: 'video', keyword, page: 1, order: 'totalrank' }, s.mixin);
  const r = await fetch(url, { headers: { 'user-agent': UA, cookie: s.cookie, referer: 'https://search.bilibili.com/' } });
  const j = await r.json();
  if (j.code !== 0) throw new Error(`bili ${j.code} ${j.message}`);
  return (j.data?.result || []).map(v => ({
    bvid: v.bvid, title: strip(v.title), author: v.author, mid: v.mid, plays: +v.play || 0, favs: +v.favorites || 0, likes: +v.like || 0,
    danmaku: +v.video_review || 0, duration: dur(v.duration), pubdate: v.pubdate, tag: v.tag || '',
  }));
}
// 口碑过滤：播放量、收藏率、时长合理、标题和知识点相关
function goodVideo(v, kws) {
  if (v.duration < 120 || v.duration > 3 * 3600) return false;
  const rel = kws.some(k => k && v.title.includes(k));
  if (!rel) return false;
  const favRate = v.plays ? v.favs / v.plays : 0;
  return v.plays >= 20000 || (v.plays >= 5000 && favRate >= 0.02);
}
const vscore = (v, kws) => Math.log10(1 + v.plays) + 20 * Math.min(0.05, v.favs / Math.max(1, v.plays)) + (v.title.includes('人教') ? 0.5 : 0) + kws.filter(k => v.title.includes(k)).length * 0.3;

async function baike(term) {
  try {
    const u = 'https://baike.baidu.com/item/' + encodeURIComponent(term);
    const r = await fetch(u, { headers: { 'user-agent': UA, 'accept-language': 'zh-CN,zh;q=0.9' }, redirect: 'follow', signal: AbortSignal.timeout(8000) });
    if (r.status !== 200 || !/baike\.baidu\.com\/item\//.test(r.url)) return null;
    const html = await r.text();
    // 真词条页才收：要有正文/摘要，不能是“百科尚未收录”或搜索页
    if (/尚未收录|百科尚未收录|search\/none/.test(html)) return null;
    if (!/lemma|J-lemma-content|lemmaSummary|lemmaWgt|<meta name="description"/i.test(html)) return null;
    return u;
  } catch { return null; }
}

async function collectUnit(unit) {
  const g = GRADE_Q[unit.grade];
  const items = []; const errors = [];
  const seen = new Set();
  const add = (pid, v, kws) => {
    if (seen.has(v.bvid)) return; seen.add(v.bvid);
    items.push({ id: 'bv:' + v.bvid, pid, type: 'video', title: v.title, url: `https://www.bilibili.com/video/${v.bvid}/`,
      embed: `https://player.bilibili.com/player.html?bvid=${v.bvid}&autoplay=0&high_quality=1`, source: '哔哩哔哩', author: v.author,
      signals: { plays: v.plays, favs: v.favs, likes: v.likes, danmaku: v.danmaku, duration: v.duration, pubdate: v.pubdate }, score: vscore(v, kws) });
  };
  for (const p of unit.points) {
    const kws = [...new Set([p.title.replace(/[（(].*?[)）]/g, ''), ...(p.kw || [])])].filter(k => k.length >= 2).slice(0, 6);
    for (const q of [`人教版 ${g} 数学 ${p.title}`, `${p.title} ${g}数学 讲解`]) {
      try { (await biliSearch(q)).filter(v => goodVideo(v, kws)).slice(0, 6).forEach(v => add(p.id, v, kws)); }
      catch (e) { errors.push(String(e.message || e)); }
      await new Promise(r => setTimeout(r, 700));
    }
    for (const term of kws.slice(0, 3)) {
      const u = await baike(term);
      if (u && !seen.has(u)) { seen.add(u); items.push({ id: 'bk:' + term, pid: p.id, type: 'text', title: `${term}（百度百科）`, url: u, embed: null, source: '百度百科', author: '', signals: {}, score: 4 }); }
    }
  }
  try { (await biliSearch(`人教版 ${g} 数学 ${unit.title}`)).filter(v => goodVideo(v, [unit.title.replace(/[（(].*?[)）]/g, '')])).slice(0, 5).forEach(v => add(null, v, [unit.title])); }
  catch (e) { errors.push(String(e.message || e)); }
  // 默认排序：每个知识点内按口碑分数
  const by = {};
  for (const it of items) (by[it.pid || '_'] = by[it.pid || '_'] || []).push(it);
  for (const arr of Object.values(by)) arr.sort((a, b) => b.score - a.score).forEach((it, i) => { it.rank = i + 1; delete it.score; });
  return { items, errors: errors.slice(0, 5) };
}

async function authorized(req, url) {
  const auth = req.headers.get('authorization');
  if (process.env.CRON_SECRET && auth === `Bearer ${process.env.CRON_SECRET}`) return true;
  // 一次性启动口令（维护时手动写进库里，用一次就删）
  const kick = url.searchParams.get('kick');
  if (kick && kick.length >= 24) {
    const r = await q("DELETE FROM kv WHERE k = 'collect:kick' AND data->>'t' = $1 AND at > now() - interval '2 hours' RETURNING k", [kick]);
    return r.length > 0;
  }
  return false;
}

// 资源收集：每次跑一批没收集过（或超过 30 天）的单元，跑完自己接着叫下一批，直到全部收完。
// 每天的 cron 只是兜底启动；同一时间只有一批在跑（库里一把锁）。
export async function GET(req) {
  const url = new URL(req.url);
  if (!hasDB()) return NextResponse.json({ db: false });
  if (!(await authorized(req, url))) return new NextResponse('forbidden', { status: 403 });
  const lock = await q("INSERT INTO kv (k, data, at) VALUES ('collect:lock', '{}'::jsonb, now()) ON CONFLICT (k) DO UPDATE SET at = now() WHERE kv.at < now() - interval '290 seconds' RETURNING k");
  if (!lock.length) return NextResponse.json({ busy: true });
  const t0 = Date.now();
  const graph = JSON.parse(await fs.readFile(path.join(process.cwd(), 'public/content/graph.json'), 'utf8'));
  const only = url.searchParams.get('unit');
  const done = new Map((await q('SELECT unit, at FROM resources')).map(r => [r.unit, new Date(r.at).getTime()]));
  const stale = Date.now() - 30 * 864e5;
  const pending = graph.units.filter(u => (only ? u.id === only : !done.has(u.id) || done.get(u.id) < stale));
  const out = [];
  for (const unit of pending) {
    if (Date.now() - t0 > 180e3) break;
    const { items, errors } = await collectUnit(unit);
    const videos = items.filter(i => i.type === 'video').length;
    // 视频全军覆没（多半是被限流）：记一笔，但把时间往前拨，让它明天重试
    const at = !videos && errors.length ? new Date(Date.now() - 29 * 864e5) : new Date();
    await q('INSERT INTO resources (unit, data, n, errors, at) VALUES ($1, $2::jsonb, $3, $4::jsonb, $5) ON CONFLICT (unit) DO UPDATE SET data = EXCLUDED.data, n = EXCLUDED.n, errors = EXCLUDED.errors, at = EXCLUDED.at',
      [unit.id, JSON.stringify({ unit: unit.id, collectedAt: new Date().toISOString(), items }), items.length, JSON.stringify(errors), at.toISOString()]);
    out.push({ unit: unit.id, items: items.length, videos, errors: errors.length });
    if (errors.length >= 4 && !videos) break; // 被拦了就先停，别硬撞
  }
  await q("UPDATE kv SET at = to_timestamp(0) WHERE k = 'collect:lock'");
  const left = pending.length - out.length;
  const blocked = out.length && out.every(o => !o.videos && o.errors);
  const chain = (+url.searchParams.get('chain') || 0) + 1;
  if (!only && left > 0 && !blocked && chain <= 300 && process.env.VERCEL_PROJECT_PRODUCTION_URL && process.env.CRON_SECRET) {
    // 只负责把下一批叫起来，不等它跑完（等的话会被本函数的时限一起掐掉）
    waitUntil(fetch(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}/gaokao/api/collect?chain=${chain}`, { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` }, signal: AbortSignal.timeout(8000) }).catch(() => {}));
  }
  return NextResponse.json({ ran: out, left, chain });
}
