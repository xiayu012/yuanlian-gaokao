'use client';
import { useEffect } from 'react';

// 页面出错：多半是网站刚更新，刷新一下就好
export default function Error({ error }) {
  useEffect(() => {
    const k = 'ylgk-reload';
    const t = +sessionStorage.getItem(k) || 0;
    if (Date.now() - t > 30000) { sessionStorage.setItem(k, Date.now()); location.reload(); }
  }, [error]);
  return (
    <div className="center">
      <div className="ask">网站刚更新了</div>
      <button type="button" className="btn" onClick={() => location.reload()}>刷新</button>
    </div>
  );
}
