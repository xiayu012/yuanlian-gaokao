'use client';
// 自定义数字键盘：点答题空格时从底部滑出，只带这个知识点需要的额外按键
const LABEL = { '/': '分数', '^': 'xⁿ', '×': '×', '-': '−' };
const INSERT = { '×': '*', ln: 'ln(', sin: 'sin(', cos: 'cos(', tan: 'tan(' };

export default function Keypad({ open, keys = [], onKey, onBack, onOk, okLabel = '确定', onClose }) {
  const hasMinus = keys.includes('-'), hasDot = keys.includes('.');
  const extra = keys.filter(k => k !== '-' && k !== '.');
  const press = k => onKey(INSERT[k] ?? k);
  const K = ({ k, cls = '' }) => (
    <button type="button" className={`key ${cls}`} onPointerDown={e => e.preventDefault()} onClick={() => press(k)}>{LABEL[k] || k}</button>
  );
  return (
    <div className={`kp ${open ? 'open' : ''}`} aria-hidden={!open}>
      <div className="kp-in">
        <button type="button" className="kp-close" aria-label="收起键盘" onClick={onClose}><span /></button>
        {extra.length > 0 && <div className="kp-extra">{extra.map(k => <K key={k} k={k} cls="ex" />)}</div>}
        <div className="kp-grid">
          <K k="1" /><K k="2" /><K k="3" />
          <button type="button" className="key fn" aria-label="删除" onPointerDown={e => e.preventDefault()} onClick={onBack}>⌫</button>
          <K k="4" /><K k="5" /><K k="6" />
          <button type="button" className="key ok" onPointerDown={e => e.preventDefault()} onClick={onOk}>{okLabel}</button>
          <K k="7" /><K k="8" /><K k="9" />
          {hasMinus ? <K k="-" cls="ex" /> : <span />}
          <K k="0" />
          {hasDot ? <K k="." cls="ex" /> : <span />}
        </div>
      </div>
    </div>
  );
}
