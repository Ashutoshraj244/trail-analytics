import '@fontsource-variable/inter/wght.css';
import '@fontsource/space-grotesk/latin-500.css';
import '@fontsource/space-grotesk/latin-600.css';
import '@fontsource/space-grotesk/latin-700.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import './globals.css';
import { Providers } from '@/components/providers/Providers';
import { AppShell } from '@/components/layout/AppShell';
export const metadata = {
  title: 'Trail — visitor analytics',
  description: 'Self-hosted visitor analytics: sessions, heatmaps, funnels, and live visitors.'
};
export default function RootLayout({
  children
}) {
  return <html lang="en" suppressHydrationWarning>
      <body className="font-body">
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>;
}