'use client';
// 英文字母键盘：拼单词、语法填空用。不用手机自带键盘（不会自动补全、不挡题目）
import { useEffect, useRef } from 'react';
const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

export default function Letters({ open, onKey, onBack, onOk, okLabel = '确定', onClose, space = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const set = () => { if (open) document.documentElement.style.setProperty('--kp-h', el.offsetHeight + 'px'); };
    set();
    const ro = new ResizeObserver(set); ro.observe(el);
    return () => ro.disconnect();
  }, [open]);
  // 电脑上也能直接打字
  useEffect(() => {
    if (!open) return;
    const h = e => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[a-zA-Z'\-]$/.test(e.key)) { onKey(e.key.toLowerCase()); e.preventDefault(); }
      else if (e.key === ' ' && space) { onKey(' '); e.preventDefault(); }
      else if (e.key === 'Backspace') { onBack(); e.preventDefault(); }
      else if (e.key === 'Enter') { onOk(); e.preventDefault(); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onKey, onBack, onOk, space]);
  const K = (k, cls = '', label = k) => (
    <button key={k} type="button" className={`key lt ${cls}`} onPointerDown={e => e.preventDefault()} onClick={() => onKey(k)}>{label}</button>
  );
  return (
    <div ref={ref} className={`kp ${open ? 'open' : ''}`} aria-hidden={!open}>
      <div className="kp-in">
        <button type="button" className="kp-close" aria-label="收起键盘" onClick={onClose}><span /></button>
        <div className="lt-row">{ROWS[0].split('').map(k => K(k))}</div>
        <div className="lt-row r2">{ROWS[1].split('').map(k => K(k))}</div>
        <div className="lt-row">
          {K("'", 'fn')}
          {ROWS[2].split('').map(k => K(k))}
          <button type="button" className="key lt fn" aria-label="删除" onPointerDown={e => e.preventDefault()} onClick={onBack}>⌫</button>
        </div>
        <div className="lt-row last">
          {K('-', 'fn')}
          {space ? K(' ', 'sp', '空格') : <span className="sp" />}
          <button type="button" className="key lt okk" onPointerDown={e => e.preventDefault()} onClick={onOk}>{okLabel}</button>
        </div>
      </div>
    </div>
  );
}
