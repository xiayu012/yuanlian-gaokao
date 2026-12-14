import 'katex/dist/katex.min.css';
import './globals.css';
import { AppProvider } from '@/lib/store';
import Header from '@/components/Header';

export const metadata = {
  title: '愿联高考 · 免费的数字高中',
  description: '从小学一年级到高三的数学，按学校的进度一步步学，随时看到自己的高考数学预测分。完全免费。',
};
export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#1f6f5c' };

export default function RootLayout({ children }) {
  return (
    <html lang="zh-CN">
      <body>
        <AppProvider>
          <Header />
          <main className="wrap">{children}</main>
          <footer className="foot">愿联高考 · 完全免费 · 学习记录只保存在你自己的浏览器里</footer>
        </AppProvider>
      </body>
    </html>
  );
}
