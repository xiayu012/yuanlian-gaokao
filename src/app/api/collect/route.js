import { NextResponse } from 'next/server';
import fs from 'node:fs/promises';
import path from 'node:path';
import { waitUntil } from '@vercel/functions';
import { q, hasDB, kvGet } from '@/lib/db.server';
import { session, sign, UA, lessonLike, checkVideo } from '@/lib/bili.server';
import { videoFits } from '@/lib/vtitle.mjs';
import { misfit, lessony, secondBest } from '@/lib/vidpick.mjs';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

// 资源收集（维护用，需密钥）：在 B 站搜每个知识点的讲解视频，按各点规则和口碑信号挑、给默认排序。
// 只存链接，不存内容。结果存进独立库的 resources 表。
const GRADE_Q = ['', '一年级', '二年级', '三年级', '四年级', '五年级', '六年级', '七年级', '八年级', '九年级', '高一', '高二', '高三'];
const strip = s => String(s || '').replace(/<[^>]+>/g, '').replace(/&#x?27;|&#39;/g, "'").replace(/&#?\w+;/g, ' ').trim();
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
const norm = s => String(s || '').replace(/[～~—–\-至到]/g, '~').replace(/\s+/g, '');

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

// 数学：同样按每个知识点自己的规则挑，并且收的时候就问一遍能不能放；每个点凑够 need 个
const mathStage = g => (g <= 6 ? '小学数学' : g <= 9 ? '初中数学' : '高中数学');
async function collectMath(unit, rules, dead = {}, { gap = 350, need = 4, had = [], until = Infinity, log = null } = {}) {
  const items = [], errors = [], cache = new Map(), bad = {}, playable = new Map();
  const S = mathStage(unit.grade), G = unit.grade <= 9 ? GRADE_Q[unit.grade] + '数学' : S;
  const wait = () => new Promise(x => setTimeout(x, gap));
  const search = async q => {
    if (cache.has(q)) return cache.get(q);
    let r = [];
    try { r = await biliSearch(q); } catch (e) { errors.push(String(e.message || e)); }
    cache.set(q, r); await wait();
    return r;
  };
  const plays = async bv => {
    if (dead[bv]) return false;
    if (playable.has(bv)) return playable.get(bv);
    let ok = null;
    try { const c = await checkVideo(bv); ok = c.ok; if (ok === false) bad[bv] = c.why; } catch (e) { ok = undefined; errors.push('check ' + String(e.message || e)); }
    playable.set(bv, ok); await wait();
    return ok;
  };
  const okay = v => v.duration >= 120 && v.duration <= 2 * 3600 && !lessonLike(v.title, v.duration) && v.plays >= 200;
  let next = null;
  for (const p of unit.points) {
    if (Date.now() > until) { next = p.id; break; }
    const rule = rules[p.id], got = new Map(), seen = new Set();
    // 已经挑好、还能放的留着；原来只挂在单元上的，讲的是这个点就归到这个点
    const kept = had.filter(i => (i.pid === p.id || !i.pid) && i.id?.startsWith('bv:') && !dead[i.id.slice(3)] && !misfit(i.title, p.id, rule) && !seen.has(i.id) && seen.add(i.id));
    const mine = [];
    for (const i of kept.sort((a, b) => (a.pid ? 0 : 1) - (b.pid ? 0 : 1) || (a.rank ?? 99) - (b.rank ?? 99))) if ((i.pid || mine.length < need) && (await plays(i.id.slice(3))) !== false) mine.push({ ...i, pid: p.id });
    if (mine.length < need) {
      const t = p.title.replace(/[（(].*?[)）]/g, '').replace(/[：:$]/g, ' ');
      const qs = [...new Set([...(rule?.q || []), `${t} ${G}`, ...(p.kw || []).map(k => (/年级|数学|高考|奥数/.test(k) ? k : `${k} ${G}`))])].slice(0, 5);
      const enough = () => [...got.values()].filter(x => x.v.plays >= 3000 && !secondBest(x.v.title)).length >= need * 2;
      for (const q of qs) {
        (await search(q)).forEach((v, i) => { if (log) log.push(`~${p.id}|${q}|${v.title}|${v.plays}|${v.duration}|${okay(v) ? misfit(v.title, p.id, rule) || 'ok' : 'weak'}`); if (okay(v) && !seen.has('bv:' + v.bvid) && !misfit(v.title, p.id, rule)) { const o = got.get(v.bvid); if (!o || o.pos > i) got.set(v.bvid, { v, pos: i }); } });
        if (enough()) break;
      }
      const score = ({ v, pos }) => Math.log10(1 + v.plays) + 20 * Math.min(0.05, v.favs / Math.max(1, v.plays)) - pos * 0.05 + (lessony(v.title) ? 0 : -1.2) + (norm(v.title).includes(norm(t)) ? 1 : 0)
        - secondBest(v.title) - (v.plays < 3000 ? 0.8 : 0) - (v.duration > 3000 ? 0.5 : 0) + (v.title.includes('人教') ? 0.3 : 0);
      for (const { v } of [...got.values()].sort((a, b) => score(b) - score(a)).slice(0, need * 3)) {
        if (mine.length >= need) break;
        const ok = await plays(v.bvid);
        if (ok === true || ok === null) mine.push( // null = 被限流没问出来：先收下，每天的体检会再查
         { id: 'bv:' + v.bvid, pid: p.id, type: 'video', title: v.title, url: `https://www.bilibili.com/video/${v.bvid}/`,
          embed: `https://player.bilibili.com/player.html?isOutside=true&bvid=${v.bvid}&p=1&autoplay=0&danmaku=0&high_quality=1`, source: '哔哩哔哩', author: v.author,
          signals: { plays: v.plays, favs: v.favs, likes: v.likes, danmaku: v.danmaku, duration: v.duration, pubdate: v.pubdate }, fresh: true, ...(ok === null && { unsure: true }) });
      }
    }
    mine.forEach((i, k) => items.push({ ...i, rank: k + 1 }));
  }
  return { items, errors: errors.slice(0, 5), bad, next };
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
  // 测试版：单独问几个视频能不能放（raw=1 看 B 站的原始回答）
  const ask1 = url.searchParams.get('bv');
  if (ask1 && process.env.VERCEL_ENV === 'preview' && !hasDB()) {
    const out = [];
    // 顺便说说它讲的是物理的哪几课
    const read = async f => JSON.parse(await fs.readFile(path.join(process.cwd(), 'public/content/ph', f), 'utf8'));
    const pr = await read('videos.json'), pts = (await read('graph.json')).units.flatMap(u => u.points);
    const ph = url.searchParams.get('ph'); // 只报讲物理某课的
    for (const bv of ask1.split(',').filter(b => /^BV\w{10}$/.test(b))) {
      try { const c = await checkVideo(bv); out.push(`${bv} ${c.ok ? 'ok' : (c.ok === null ? '? ' : '') + c.why}${c.title ? '|' + c.title + '|' + (c.meta?.author || '') + '|' + (c.meta?.plays || '') + '|' + c.duration + '|' + (c.meta?.parts > 1 ? c.meta.parts + '段:' + c.meta.p1 : '') + '|' + (videoFits(c.title, 'ph8a01p01') || videoFits(c.title, 'phx') ? pts.filter(p => !misfit(c.title, p.id, pr[p.id])).map(p => p.id).join(',') : '') : ''}`); } catch (e) { out.push(`${bv} ? ${e.message}`); }
      if (ph && / ok\|.*\|$/.test(out.at(-1))) out.pop();
      await new Promise(x => setTimeout(x, 250));
    }
    return new NextResponse(out.join('\n'), { headers: { 'content-type': 'text/plain; charset=utf-8' } });
  }
  if (tryPts && process.env.VERCEL_ENV === 'preview' && !hasDB()) {
    const read = async f => JSON.parse(await fs.readFile(path.join(process.cwd(), 'public/content/ph', f), 'utf8'));
    const want = new Set(tryPts.split(',')), rules = await read('videos.json'), out = [];
    // 数学：正在用的清单从正式网站的公开接口读；只报要拿掉的（-）和要补的（+）
    const top = async f => JSON.parse(await fs.readFile(path.join(process.cwd(), 'public/content', f), 'utf8'));
    const mrules = await top('videos.json'), until = Date.now() + (+url.searchParams.get('s') || 150) * 1e3, need = +url.searchParams.get('need') || 4, dry = url.searchParams.get('audit') === '1';
    for (const u of (await top('graph.json')).units) {
      const points = want.has('math') || want.has(u.id) || u.id.startsWith(tryPts + 'u') ? u.points : u.points.filter(p => want.has(p.id));
      if (!points.length) continue;
      if (Date.now() > until) { out.push('!next ' + u.id); break; }
      const had = (await (await fetch(`https://willinglink.com/gaokao/api/res/${u.id}?v=${Date.now()}`)).json()).items?.filter(i => i.type === 'video') || [];
      const nm = v => v.id.slice(3), all = pid => u.points.filter(p => !misfit(pid.title, p.id, mrules[p.id])).map(p => p.id);
      for (const i of had) { const w = i.pid ? misfit(i.title, i.pid, mrules[i.pid]) : all(i).length ? null : 'unit'; if (w && url.searchParams.get('bad') !== '0') out.push(`-|${i.pid || u.id + '*'}|${nm(i)}|${w}|${i.title}`); }
      if (dry) continue;
      const { items, errors, bad, next } = await collectMath({ ...u, points }, mrules, {}, { gap: 200, need, had, until, log: url.searchParams.get('raw') ? out : null });
      for (const [b, w] of Object.entries(bad)) if (had.some(i => nm(i) === b)) out.push(`x|${b}|${w}`);
      for (const p of points) {
        const m = items.filter(i => i.pid === p.id), f = m.filter(i => i.fresh);
        if (next && p.id >= next) break;
        out.push(`=${p.id} ${m.length - f.length}+${f.length}`);
        for (const i of m) if (i.fresh) out.push(url.searchParams.get('full') ? [nm(i), i.title, i.author, i.signals.plays, i.signals.duration].join('|') : i.title + (i.unsure ? ' ??' : ''));
      }
      out.push(...errors.map(e => '!' + e));
      if (next) { out.push('!next ' + next); break; }
    }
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
  let mrules = {}; // 数学每个知识点的挑选规则
  try { mrules = JSON.parse(await fs.readFile(path.join(process.cwd(), 'public/content/videos.json'), 'utf8')); } catch {}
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
    const had = (await q('SELECT data FROM resources WHERE unit = $1', [unit.id]))[0]?.data?.items || [];
    const { items, errors } = unit.id.startsWith('ph') ? await collectPh(unit, rules, dead, 450, had) : await collectMath(unit, mrules, dead, { had });
    items.forEach(i => { delete i.fresh; delete i.unsure; });
    if (!unit.id.startsWith('ph')) items.push(...had.filter(i => i.type !== 'video'));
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
