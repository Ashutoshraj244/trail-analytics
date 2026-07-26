import { Space_Grotesk, Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { Providers } from '@/components/providers/Providers';
import { AppShell } from '@/components/layout/AppShell';
const display = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-display',
  weight: ['500', '600', '700']
});
const body = Inter({
  subsets: ['latin'],
  variable: '--font-body'
});
const mono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  weight: ['400', '500']
});
export const metadata = {
  title: 'Trail — visitor analytics',
  description: 'Self-hosted visitor analytics: sessions, heatmaps, funnels, and live visitors.'
};
export default function RootLayout({
  children
}) {
  return <html lang="en" className={`${display.variable} ${body.variable} ${mono.variable}`} suppressHydrationWarning>
      <body className="font-body">
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>;
}