import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import Providers from './providers';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: { default: 'AMA Publishing Enterprise',
           template: '%s | AMA Publishing Enterprise' },
  description: 'Nền tảng quản lý và xuất bản nội dung đa kênh',
  keywords: ['AMA Publishing','content management','social media',
             'AI content','publishing platform','quản lý nội dung'],
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL
                      || 'http://localhost:3000'),
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    locale: 'vi_VN',
    url: '/',
    siteName: 'AMA Publishing Enterprise',
    title: 'AMA Publishing Enterprise',
    description: 'Nền tảng quản lý và xuất bản nội dung đa kênh',
    images: [{ url: '/og-image.png', width: 1200, height: 630,
               alt: 'AMA Publishing Enterprise' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'AMA Publishing Enterprise',
    description: 'Nền tảng quản lý và xuất bản nội dung đa kênh',
    images: ['/og-image.png'],
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi">
      <body className={inter.className}>
        {/* Skip link - WCAG 2.4.1 */}
        <a href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:bg-black focus:text-white focus:rounded">
          Aller au contenu principal
        </a>

        <Providers>{children}</Providers>
      </body>
    </html>
  );
}