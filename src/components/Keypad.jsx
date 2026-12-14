'use client';
// 自定义数字键盘：点答题空格时从底部滑出，只带这个知识点需要的额外按键
const LABEL = { '/': '分数', '^': 'xⁿ', '×': '×', '-': '−' };
const INSERT = { '×': '*', ln: 'ln(', sin: 'sin(', cos: 'cos(', tan: 'tan(' };

export default function Keypad({ open, keys = [], onKey, onBack, onOk, okLabel = '确定', onClose }) {
  const hasMinus = keys.includes('-'), hasDot = keys.includes('.');
  const extra = keys.filter(k => k !== '-' && k !== '.');
  // 额外键分几行排，每行一样多（最多 7 个一行），不会剩一个键独占一行
  const rows = Math.ceil(extra.length / 7) || 1;
  const cols = Math.ceil(extra.length / rows);
  const press = k => onKey(INSERT[k] ?? k);
  // 普通函数（不是组件），按键不会每次重新挂载，连点不会丢
  const K = (k, cls = '') => (
    <button key={k} type="button" className={`key ${cls}`} onPointerDown={e => e.preventDefault()} onClick={() => press(k)}>{LABEL[k] || k}</button>
  );
  return (
    <div className={`kp ${open ? 'open' : ''}`} aria-hidden={!open}>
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
