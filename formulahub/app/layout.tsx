import type { Metadata, Viewport } from 'next';
import './globals.css';
import './home.css';
import './analytics.css';

import { cookies } from 'next/headers';
import { readLocale, pageInfo } from '@/lib/locales';
import { LocaleProvider } from '@/components/LocaleProvider';
import { AnalyticsConsent } from '@/components/AnalyticsConsent';
import { analyticsEnabled } from '@/lib/analytics';

async function currentLocale() {
  return readLocale((await cookies()).get('fhLocale')?.value);
}

export async function generateMetadata(): Promise<Metadata> {
  return { ...pageInfo[await currentLocale()], ...assets };
}

const assets = {
  icons: {
    icon: [
      { url: '/assets/favicon/favicon.ico', sizes: 'any' },
      { url: '/assets/favicon/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/assets/favicon/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
    ],
    apple: '/assets/favicon/apple-touch-icon.png',
  },
  manifest: '/assets/favicon/site.webmanifest',
};

export const viewport: Viewport = {
  themeColor: '#8b5cf6',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await currentLocale();
  return (
    <html lang={locale === 'pt' ? 'pt-BR' : locale} className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=Inter:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body suppressHydrationWarning className="bg-zinc-950">
        <LocaleProvider initial={locale}>
          {children}
          {analyticsEnabled(process.env) && <AnalyticsConsent measurementId={process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID!} />}
        </LocaleProvider>
      </body>
    </html>
  );
}
