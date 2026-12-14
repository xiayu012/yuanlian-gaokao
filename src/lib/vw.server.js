// 推荐引擎：Vowpal Wabbit 上下文老虎机（contextual bandit, cb_explore_adf），现成的黑盒。
// 我们只负责把信号（学生情况 × 资源特征）喂进去，由它决定排序并在线学习。
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
export const VW_ARGS = '--cb_explore_adf --epsilon 0.15 -q UA --quiet';
let vwP = null;
export function vw() { if (!vwP) vwP = require('@vowpalwabbit/vowpalwabbit'); return vwP; }

const clean = s => String(s ?? '').replace(/[\s|:]+/g, '_').slice(0, 40);
const bucket = (n, cuts) => { let i = 0; while (i < cuts.length && n >= cuts[i]) i++; return i; };
export function features(ctx = {}, items = []) {
  const f = ctx.fmt || {};
  const prefer = Object.entries(f).sort((a, b) => b[1] - a[1])[0]?.[0] || 'none';
  const shared = `shared |U g_${clean(ctx.grade)} h_${bucket(ctx.hour ?? 12, [6, 12, 18, 22])} m_${ctx.mobile ? 1 : 0} pref_${clean(prefer)} lvl_${bucket(ctx.pL ?? 0, [0.3, 0.6, 0.9])}`;
  const acts = items.map(it => `|A t_${clean(it.type)} s_${clean(it.source)} r_${bucket(it.rank ?? 99, [1, 3, 6, 10])} p_${bucket(it.plays ?? 0, [1e4, 5e4, 2e5, 1e6])} d_${bucket(it.dur ?? 0, [180, 480, 900, 1800])} au_${clean(it.author)}`);
  return { shared, acts };
}
export const exampleText = (shared, acts) => [shared, ...acts].join('\n');

let cached = { model: null, at: 0, ver: null };
export async function getModel(loadBytes) {
  const v = await vw();
  if (cached.model && Date.now() - cached.at < 10 * 60 * 1000) return { v, model: cached.model };
  let bytes = null;
  try { bytes = await loadBytes(); } catch {}
  let model;
  if (bytes && bytes.byteLength) {
    const ptr = v.wasmModule._malloc(bytes.byteLength);
    new Uint8Array(v.wasmModule.HEAPU8.buffer, ptr, bytes.byteLength).set(new Uint8Array(bytes));
    try { model = new v.CbWorkspace({ model_array: [ptr, bytes.byteLength] }); } catch { model = null; }
    v.wasmModule._free(ptr);
  }
  if (!model) model = new v.CbWorkspace({ args_str: VW_ARGS });
  if (cached.model) try { cached.model.delete(); } catch {}
  cached = { model, at: Date.now() };
  return { v, model };
}
