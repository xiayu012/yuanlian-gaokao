'use client';
// 自定义数字键盘：点答题空格时从底部滑出，只带这个知识点需要的额外按键
const LABEL = { '/': '分数', '^': 'xⁿ', '×': '×', '-': '−' };
const INSERT = { '×': '*', '×10ⁿ': '*10^', ln: 'ln(', sin: 'sin(', cos: 'cos(', tan: 'tan(' };

import { useEffect, useRef } from 'react';
import { keyHtml } from '@/lib/phys.mjs';

// 把答题框滚到键盘上方（键盘高度随按键行数变化，不能写死）
export function revealAboveKeypad(el) {
  if (!el || typeof window === 'undefined') return;
  const kp = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--kp-h')) || 380;
  const r = el.getBoundingClientRect();
  const room = window.innerHeight - kp - 16;
  if (r.bottom > room || r.top < 60) window.scrollBy({ top: r.bottom - room, behavior: 'smooth' });
}

export default function Keypad({ open, keys = [], onKey, onBack, onOk, okLabel = '确定', onClose }) {
  const hasMinus = keys.includes('-'), hasDot = keys.includes('.');
  const extra = keys.filter(k => k !== '-' && k !== '.');
  // 额外键分几行排，每行一样多（最多 7 个一行），不会剩一个键独占一行
  const rows = Math.ceil(extra.length / 7) || 1;
  const cols = Math.ceil(extra.length / rows);
  const ph = keys.includes('×10ⁿ'); // 物理键盘：字母用公式里的斜体，l 不会看成 1
  const press = k => onKey(INSERT[k] ?? k);
  // 记下键盘实际高度，页面底部留出同样的空，答题框就不会被键盘挡住
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const set = () => { if (open) document.documentElement.style.setProperty('--kp-h', el.offsetHeight + 'px'); };
    set();
    const ro = new ResizeObserver(set); ro.observe(el);
    return () => ro.disconnect();
  }, [open, keys.length]);
  // 普通函数（不是组件），按键不会每次重新挂载，连点不会丢
  const K = (k, cls = '') => (
    <button key={k} type="button" className={`key ${cls}`} onPointerDown={e => e.preventDefault()} onClick={() => press(k)}>{LABEL[k] || (k.includes('_{') ? <i className="kv" dangerouslySetInnerHTML={{ __html: keyHtml(k) }} /> : k === '×10ⁿ' ? <span className="k10">×10ⁿ</span> : ph && /^[A-Za-zα-ωΔΦΩ]'?$/.test(k) && k !== 'π' ? <i className="kv">{k}</i> : k)}</button>
  );
  return (
    <div ref={ref} className={`kp ${open ? 'open' : ''}`} aria-hidden={!open}>
      <div className="kp-in">
        <button type="button" className="kp-close" aria-label="收起键盘" onClick={onClose}><span /></button>
        {extra.length > 0 && <div className="kp-extra" style={{ '--cols': cols }}>{extra.map(k => K(k, 'ex'))}</div>}
        <div className="kp-grid">
          {K('1')}{K('2')}{K('3')}
          <button type="button" className="key fn" aria-label="删除" onPointerDown={e => e.preventDefault()} onClick={onBack}>⌫</button>
          {K('4')}{K('5')}{K('6')}
          <button type="button" className="key ok" onPointerDown={e => e.preventDefault()} onClick={onOk}>{okLabel}</button>
          {K('7')}{K('8')}{K('9')}
          {hasMinus ? K('-', 'ex') : <span />}
          {K('0')}
          {hasDot ? K('.', 'ex') : <span />}
        </div>
      </div>
    </div>
  );
}
