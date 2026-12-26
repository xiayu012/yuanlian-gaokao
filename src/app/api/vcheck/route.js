import { NextResponse } from 'next/server';
import { waitUntil } from '@vercel/functions';
import { q, hasDB, kvGet, kvSet } from '@/lib/db.server';
import { checkVideo, lessonLike } from '@/lib/bili.server';
import { videoFits } from '@/lib/vtitle.mjs';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

// 视频体检（维护用，需密钥）：把库里每个 B 站视频真去问一遍“现在还能不能放”，
// 放不了的（删了、下架、充电专属、拿不到播放地址）直接从资源里拿掉，学生就不会点到黑屏。
// 每批跑 ~200 秒，没跑完自己叫下一批；每天 cron 兜底一次。
async function authorized(req, url) {
  const auth = req.headers.get('authorization');
  if (process.env.CRON_SECRET && auth === `Bearer ${process.env.CRON_SECRET}`) return true;
  const kick = url.searchParams.get('kick');
  if (kick && kick.length >= 24) {
    const r = await q("DELETE FROM kv WHERE k = 'vcheck:kick' AND data->>'t' = $1 AND at > now() - interval '2 hours' RETURNING k", [kick]);
    return r.length > 0;
  }
  return false;
}

export async function GET(req) {
  const url = new URL(req.url);
  if (!hasDB()) return NextResponse.json({ db: false });
  if (!(await authorized(req, url))) return new NextResponse('forbidden', { status: 403 });
  const probe = url.searchParams.get('probe');
  if (probe && /^BV\w{10}$/.test(probe)) {
    // 诊断：用 iPhone 的浏览器标识去打开外链播放器，看 B 站给手机的是什么
    const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
    const out = {};
    for (const [k, u] of [['old', `https://player.bilibili.com/player.html?bvid=${probe}&autoplay=0&high_quality=1`], ['outside', `https://player.bilibili.com/player.html?isOutside=true&bvid=${probe}&p=1&autoplay=0`]]) {
      const r = await fetch(u, { headers: { 'user-agent': IOS, referer: 'https://willinglink.com/' }, redirect: 'manual' });
      const html = r.status === 200 ? await r.text() : '';
      out[k] = { status: r.status, location: r.headers.get('location'), len: html.length, title: (html.match(/<title>([^<]*)/) || [])[1],
        scripts: [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map(m => m[1]).slice(0, 8),
        hints: [...new Set((html.match(/.{0,60}(?:isMobile|ios|iPhone|m\.bilibili|openApp|callApp|h5).{0,60}/gi) || []).slice(0, 8))] };
    }
    out.check = await checkVideo(probe).catch(e => ({ err: String(e) }));
    return NextResponse.json(out);
  }
  const lock = await q("INSERT INTO kv (k, data, at) VALUES ('vcheck:lock', '{}'::jsonb, now()) ON CONFLICT (k) DO UPDATE SET at = now() WHERE kv.at < now() - interval '290 seconds' RETURNING k");
  if (!lock.length) return NextResponse.json({ busy: true });
  const t0 = Date.now();
  const fresh = url.searchParams.get('fresh') === '1';
  const state = (!fresh && (await kvGet('vcheck:state'))) || { checked: {}, dead: {} };
  const day = Date.now() - 6 * 864e5;
  const rows = await q('SELECT unit, data FROM resources ORDER BY unit');
  let checked = 0, removed = 0, errors = 0, left = 0;
  for (const row of rows) {
    const items = row.data?.items || [];
    let changed = false;
    const keep = [];
    for (const it of items) {
      if (it.type !== 'video' || !it.id?.startsWith('bv:')) { keep.push(it); continue; }
      const bvid = it.id.slice(3);
      const off = lessonLike(it.title, null) || (it.pid && !videoFits(it.title, it.pid) ? 'wrong stage' : null);
      if (off) { state.dead[bvid] = off; removed++; changed = true; continue; }
      const last = state.checked[bvid];
      if (last && last > day) { keep.push(it); continue; }
      if (Date.now() - t0 > 200e3) { left++; keep.push(it); continue; }
      let r;
      try { r = await checkVideo(bvid); } catch (e) { errors++; r = null; }
      await new Promise(res => setTimeout(res, 350));
      if (r && r.ok === null) { errors++; r = null; } // 被限流没问出来：留着，下次再查
      if (!r) { keep.push(it); continue; }
      checked++;
      state.checked[bvid] = Date.now();
      if (r.ok) { keep.push(it); continue; }
      state.dead[bvid] = r.why; removed++; changed = true;
    }
    if (changed) {
      await q('UPDATE resources SET data = $2::jsonb, n = $3 WHERE unit = $1', [row.unit, JSON.stringify({ ...row.data, items: keep }), keep.length]);
    }
    if (errors >= 8 && !checked) break; // 被限流就先停
  }
  await kvSet('vcheck:state', state);
  await q("UPDATE kv SET at = to_timestamp(0) WHERE k = 'vcheck:lock'");
  const chain = (+url.searchParams.get('chain') || 0) + 1;
  if (left > 0 && !(errors >= 8 && !checked) && chain <= 60 && process.env.VERCEL_PROJECT_PRODUCTION_URL && process.env.CRON_SECRET) {
    waitUntil(fetch(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}/gaokao/api/vcheck?chain=${chain}`, { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` }, signal: AbortSignal.timeout(8000) }).catch(() => {}));
  }
  return NextResponse.json({ checked, removed, errors, left, chain, deadTotal: Object.keys(state.dead).length, deadSample: Object.entries(state.dead).slice(0, 10) });
}
