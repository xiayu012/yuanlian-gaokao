import { NextResponse } from 'next/server';
import fs from 'node:fs/promises';
import path from 'node:path';
import { waitUntil } from '@vercel/functions';
import { q, hasDB, kvGet } from '@/lib/db.server';
import { session, sign, UA, lessonLike } from '@/lib/bili.server';
import { videoFits } from '@/lib/vtitle.mjs';
import { misfit, lessony } from '@/lib/vidpick.mjs';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

// 资源收集（维护用，需密钥）：在 B 站搜每个知识点的讲解视频，按口碑信号过滤、给默认排序；
// 再找百度百科词条作为图文资源。只存链接，不存内容。结果存进独立库的 resources 表。
const GRADE_Q = ['', '一年级', '二年级', '三年级', '四年级', '五年级', '六年级', '七年级', '八年级', '九年级', '高一', '高二', '高三'];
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
function goodVideo(v, kws, pid) {
  if (pid && !videoFits(v.title, pid)) return false;
  if (v.duration < 120 || v.duration > 3 * 3600 || lessonLike(v.title, v.duration)) return false;
  if (!relevant(v.title, kws)) return false;
  const favRate = v.plays ? v.favs / v.plays : 0;
  return v.plays >= 20000 || (v.plays >= 5000 && favRate >= 0.02);
}
// 相关：标题里出现知识点名，或某个搜索短语的头一个词（“鸡兔同笼 假设法”里的“鸡兔同笼”）
const norm = s => String(s || '').replace(/[～~—–\-至到]/g, '~').replace(/\s+/g, '');
const heads = kws => kws.map(k => String(k).split(/\s+/)[0]).filter(k => k.length >= 2 && !/^(一|二|三|四|五|六|七|八|九)年级$|^高[一二三]$|^人教|^数学(广角)?$|^物理$|^口算$|^小学|^初中|^高中/.test(k));
// 只靠核心词对上时（“搭配”“路线图”“方阵”这类词别处也常用），标题里还得看得出是数学课
const MATHY = /数学|物理|实验|年级|小学|初中|高中|高[一二三]|初[一二三]|奥数|人教|北师|苏教|口算|算术|计算|速算|讲解|精讲|例题|习题|真题|应用题|解题|题型|考点|知识点|课堂|课程|网课|公开课|优质课|动画|学霸|同步|预习|复习|期末|期中|中考|高考|向量|几何|函数|方程/;
function relevant(title, kws) {
  const t = norm(title);
  if (kws.some(k => k && t.includes(norm(k)))) return true;
  return MATHY.test(title) && heads(kws).some(h => t.includes(norm(h)));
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

// 物理：按每个知识点自己的规则挑（标题必须讲的就是它），同一个视频可以给几个知识点用；播放量先严后宽
async function collectPh(unit, rules, dead = {}, gap = 450, had = []) {
  const items = [], errors = [], cache = new Map();
  const S = /^ph[89]/.test(unit.id) ? '初中物理' : '高中物理';
  const item = (pid, v) => ({ id: 'bv:' + v.bvid, pid, type: 'video', title: v.title, url: `https://www.bilibili.com/video/${v.bvid}/`,
    embed: `https://player.bilibili.com/player.html?isOutside=true&bvid=${v.bvid}&p=1&autoplay=0&danmaku=0&high_quality=1`, source: '哔哩哔哩', author: v.author,
    signals: { plays: v.plays, favs: v.favs, likes: v.likes, danmaku: v.danmaku, duration: v.duration, pubdate: v.pubdate } });
  const search = async q => {
    if (cache.has(q)) return cache.get(q);
    let r = [];
    try { r = await biliSearch(q); } catch (e) { errors.push(String(e.message || e)); }
    cache.set(q, r);
    await new Promise(x => setTimeout(x, gap));
    return r;
  };
  const okay = (v, min) => !dead[v.bvid] && v.duration >= 120 && v.duration <= 2 * 3600 && !lessonLike(v.title, v.duration) && v.plays >= min;
  for (const p of unit.points) {
    const rule = rules[p.id], got = new Map();
    // 已经挑好、还能放的留着；够 4 个就不再搜，不够才补
    const kept = had.filter(i => i.pid === p.id && i.id?.startsWith('bv:') && !dead[i.id.slice(3)] && !misfit(i.title, p.id, rule));
    if (kept.length >= 4) { items.push(...kept); continue; }
    const t = p.title.replace(/[（(].*?[)）]/g, '').replace(/^实验：/, '').replace(/[：:]/g, ' ');
    const qs = [...new Set([`${t} ${S}`, ...(rule?.q || []), ...(p.kw || []).map(k => /物理/.test(k) ? k : `${k} ${S}`)])];
    for (const q of qs) {
      (await search(q)).forEach((v, i) => { if (okay(v, 200) && !misfit(v.title, p.id, rule)) { const o = got.get(v.bvid); if (!o || o.pos > i) got.set(v.bvid, { v, pos: i }); } });
      if ([...got.values()].filter(x => x.v.plays >= 5000).length >= 10) break;
    }
    // 播放量够的排前面；搜索里越靠前、标题越贴着知识点越好
    const score = ({ v, pos }) => Math.log10(1 + v.plays) + 20 * Math.min(0.05, v.favs / Math.max(1, v.plays)) - pos * 0.04 + (lessony(v.title) ? 0 : -1.5) + (norm(v.title).includes(norm(t)) ? 1 : 0) + (S === '高中物理' && /高中|高考|高[一二三]/.test(v.title) ? 0.4 : 0);
    const all = [...got.values()].sort((a, b) => score(b) - score(a));
    const main = all.filter(x => x.v.plays >= 3000);
    (main.length >= 4 ? main : [...main, ...all.filter(x => x.v.plays < 3000)]).filter(x => !kept.some(i => i.id === 'bv:' + x.v.bvid)).slice(0, kept.length ? 4 - kept.length : 8).forEach((x, i) => items.push({ ...item(p.id, x.v), rank: kept.length + i + 1 }));
    items.push(...kept);
  }
  const ut = unit.title.replace(/[（(].*?[)）]/g, '');
  (await search(`${ut} ${S}`)).filter(v => okay(v, 5000) && norm(v.title).includes(norm(ut)) && /初中|高中|初[一二三]|高[一二三]|高考|中考|[七八九]年级|[八九][上下]|必修/.test(v.title)
    && !misfit(v.title, unit.points[0].id, null) && videoFits(v.title, unit.points[0].id) && !items.some(i => i.id === 'bv:' + v.bvid))
    .slice(0, 2).forEach((v, i) => items.push({ ...item(null, v), rank: i + 1 }));
  return { items, errors: errors.slice(0, 5) };
}

async function collectUnit(unit, dead = {}) {
  const g = GRADE_Q[unit.grade], S = unit.id.startsWith('ph') ? '物理' : '数学';
  const items = []; const errors = [];
  const seen = new Set();
  const add = (pid, v, kws) => {
    if (seen.has(v.bvid) || dead[v.bvid]) return; seen.add(v.bvid);
    items.push({ id: 'bv:' + v.bvid, pid, type: 'video', title: v.title, url: `https://www.bilibili.com/video/${v.bvid}/`,
      embed: `https://player.bilibili.com/player.html?isOutside=true&bvid=${v.bvid}&p=1&autoplay=0&danmaku=0&high_quality=1`, source: '哔哩哔哩', author: v.author,
      signals: { plays: v.plays, favs: v.favs, likes: v.likes, danmaku: v.danmaku, duration: v.duration, pubdate: v.pubdate }, score: vscore(v, kws) });
  };
  for (const p of unit.points) {
    const kws = [...new Set([p.title.replace(/[（(].*?[)）]/g, ''), ...(p.kw || [])])].filter(k => k.length >= 2).slice(0, 6);
    const qs = [`人教版 ${g} ${S} ${p.title}`, `${p.title} ${g}${S} 讲解`, ...(p.kw || []).slice(0, 2)];
    for (const q of qs) {
      try { (await biliSearch(q)).filter(v => goodVideo(v, kws, p.id)).slice(0, 6).forEach(v => add(p.id, v, kws)); }
      catch (e) { errors.push(String(e.message || e)); }
      await new Promise(r => setTimeout(r, 700));
    }
    for (const term of kws.filter(k => !/\s/.test(k)).slice(0, 3)) {
      const u = await baike(term);
      if (u && !seen.has(u)) { seen.add(u); items.push({ id: 'bk:' + term, pid: p.id, type: 'text', title: `${term}（百度百科）`, url: u, embed: null, source: '百度百科', author: '', signals: {}, score: 4 }); }
    }
  }
  try { (await biliSearch(`人教版 ${g} ${S} ${unit.title}`)).filter(v => goodVideo(v, [unit.title.replace(/[（(].*?[)）]/g, '')], unit.points?.[0]?.id || unit.id + 'p01')).slice(0, 5).forEach(v => add(null, v, [unit.title])); }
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
  // 测试版（不连正式库）：只看规则能找到哪些视频，不写任何东西
  const tryPts = url.searchParams.get('try');
  if (tryPts && process.env.VERCEL_ENV === 'preview' && !hasDB()) {
    const read = async f => JSON.parse(await fs.readFile(path.join(process.cwd(), 'public/content/ph', f), 'utf8'));
    const want = new Set(tryPts.split(',')), rules = await read('videos.json'), out = [];
    for (const u of (await read('graph.json')).units) {
      const points = u.points.filter(p => want.has(p.id));
      if (!points.length) continue;
      const { items, errors } = await collectPh({ ...u, points }, rules, {}, 250);
      out.push(...items.map(i => [i.pid || u.id, i.id.slice(3), i.title, i.author, i.signals.plays, i.signals.duration].join('\t')), ...errors.map(e => '!' + e));
    }
    return new NextResponse(out.join('\n'), { headers: { 'content-type': 'text/plain; charset=utf-8' } });
  }
  if (!hasDB()) return NextResponse.json({ db: false });
  if (!(await authorized(req, url))) return new NextResponse('forbidden', { status: 403 });
  const lock = await q("INSERT INTO kv (k, data, at) VALUES ('collect:lock', '{}'::jsonb, now()) ON CONFLICT (k) DO UPDATE SET at = now() WHERE kv.at < now() - interval '290 seconds' RETURNING k");
  if (!lock.length) return NextResponse.json({ busy: true });
  const t0 = Date.now();
  const graph = JSON.parse(await fs.readFile(path.join(process.cwd(), 'public/content/graph.json'), 'utf8'));
  // 物理单元接在数学后面收
  try { graph.units.push(...JSON.parse(await fs.readFile(path.join(process.cwd(), 'public/content/ph/graph.json'), 'utf8')).units); } catch {}
  let rules = {}; // 物理每个知识点的挑选规则
  try { rules = JSON.parse(await fs.readFile(path.join(process.cwd(), 'public/content/ph/videos.json'), 'utf8')); } catch {}
  const only = url.searchParams.get('unit');
  const done = new Map((await q('SELECT unit, at FROM resources')).map(r => [r.unit, new Date(r.at).getTime()]));
  const stale = Date.now() - 30 * 864e5;
  // empty=1：只补体检后一个视频都不剩的单元
  const empty = url.searchParams.get('empty') === '1';
  const noVid = empty ? new Set((await q("SELECT unit FROM resources r WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements(r.data->'items') it WHERE it->>'type' = 'video')")).map(r => r.unit)) : null;
  const pending = graph.units.filter(u => (only ? u.id === only : empty ? noVid.has(u.id) : !done.has(u.id) || done.get(u.id) < stale));
  const out = [];
  const dead = (await kvGet('vcheck:state'))?.dead || {}; // 体检判过放不了/不是讲课的，不再收回来
  for (const unit of pending) {
    if (Date.now() - t0 > 180e3) break;
    const { items, errors } = unit.id.startsWith('ph') ? await collectPh(unit, rules, dead, 450, (await q('SELECT data FROM resources WHERE unit = $1', [unit.id]))[0]?.data?.items || []) : await collectUnit(unit, dead);
    const videos = items.filter(i => i.type === 'video').length;
    // 什么都没收到就别把原来有的冲掉
    if (!items.length && done.has(unit.id)) { out.push({ unit: unit.id, items: 0, videos: 0, errors: errors.length, kept: true }); continue; }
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
    waitUntil(fetch(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}/gaokao/api/collect?chain=${chain}${empty ? '&empty=1' : ''}`, { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` }, signal: AbortSignal.timeout(8000) }).catch(() => {}));
  }
  return NextResponse.json({ ran: out, left, chain });
}
