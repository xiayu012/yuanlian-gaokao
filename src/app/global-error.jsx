'use client';
import { useEffect } from 'react';

export default function GlobalError() {
  useEffect(() => {
    const k = 'ylgk-reload';
    const t = +sessionStorage.getItem(k) || 0;
    if (Date.now() - t > 30000) { sessionStorage.setItem(k, Date.now()); location.reload(); }
  }, []);
  return (
    <html lang="zh-CN"><body style={{ fontFamily: 'system-ui', textAlign: 'center', paddingTop: '40vh' }}>
      <p>网站刚更新了</p>
      <button type="button" onClick={() => location.reload()} style={{ padding: '12px 32px', fontSize: 16 }}>刷新</button>
    </body></html>
  );
}
