// Sample every template 200 times; check it generates and the answer is computable. Usage: node validate_templates.mjs FILE...
import fs from 'node:fs';
import { genFromTemplate } from '../src/lib/templates.mjs';
let errs = 0, n = 0;
for (const f of process.argv.slice(2)) {
  const d = JSON.parse(fs.readFileSync(f, 'utf8'));
  for (const p of d.points || []) for (const t of p.templates || []) {
    n++;
    let ok = 0, fail = '';
    for (let i = 0; i < 200; i++) {
      try { const q = genFromTemplate(t, Math.random); if (q) ok++; } catch (e) { fail = e.message; }
    }
    if (ok < 100) { errs++; console.log(`ERR ${f}:${p.id}:${t.id}: only ${ok}/200 generated ${fail}`); }
    else { const q = genFromTemplate(t, Math.random); if (process.env.SHOW) console.log(p.id, t.id, q.stem, '=>', q.answer); }
  }
}
console.log(`templates=${n} errors=${errs}`);
process.exit(errs ? 1 : 0);
