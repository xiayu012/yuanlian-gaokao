'use client';
// 极简界面的几个公共件：顶部细进度条、底部大按钮栏、加载占位
export function Progress({ value }) {
  const v = Math.max(0, Math.min(1, value || 0));
  return <div className="prog" aria-hidden="true"><i style={{ width: `${v * 100}%` }} /></div>;
}
export function BottomBar({ children }) {
  return <div className="bottom"><div className="bottom-in">{children}</div></div>;
}
export function Loading() {
  return <div className="loading" aria-label="加载中"><i /><i /><i /></div>;
}
