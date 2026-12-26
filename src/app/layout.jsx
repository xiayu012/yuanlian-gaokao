import 'katex/dist/katex.min.css';
import './globals.css';
import { AppProvider } from '@/lib/store';
import Header from '@/components/Header';
import DevPanel from '@/components/DevPanel';

export const metadata = {
  title: '愿联高考',
  description: '免费的自学工具：数学、英语、语文、物理，从小学到高三。',
};
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#ffffff' };

const RELOAD = `(function(){var k='ylgk-reload',bad=/ChunkLoadError|Loading (CSS )?chunk|dynamically imported module|Importing a module script failed/i;function go(m){if(!bad.test(m||''))return;var t=+sessionStorage.getItem(k)||0;if(Date.now()-t<30000)return;sessionStorage.setItem(k,Date.now());location.reload();}addEventListener('error',function(e){go((e.error&&(e.error.name+' '+e.error.message))||e.message||(e.target&&e.target.src?'Loading chunk':''))},true);addEventListener('unhandledrejection',function(e){var r=e.reason;go(r&&(r.name+' '+r.message))});})();`;

export default function RootLayout({ children }) {
  return (
    <html lang="zh-CN">
      <head>
        {/* 网站更新的一瞬间打开页面，旧页面可能取不到新文件：自动刷新一次 */}
        <script dangerouslySetInnerHTML={{ __html: RELOAD }} />
      </head>
      <body>
        <AppProvider>
          <Header />
          <main className="wrap">{children}</main>
          <DevPanel />
        </AppProvider>
      </body>
    </html>
  );
}
