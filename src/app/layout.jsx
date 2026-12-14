import 'katex/dist/katex.min.css';
import './globals.css';
import { AppProvider } from '@/lib/store';
import Header from '@/components/Header';

export const metadata = {
  title: '愿联高考',
  description: '免费的数学自学工具，从小学一年级到高三。',
};
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#ffffff' };

export default function RootLayout({ children }) {
  return (
    <html lang="zh-CN">
      <body>
        <AppProvider>
          <Header />
          <main className="wrap">{children}</main>
        </AppProvider>
      </body>
    </html>
  );
}
