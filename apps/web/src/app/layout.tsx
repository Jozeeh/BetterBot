import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'BetterBot',
    template: '%s · BetterBot',
  },
  description: 'Plataforma autoalojada de gestión para bots de Discord',
  // El panel no se indexa; la página de tags compartidos define su propio robot.
  robots: {
    index: false,
    follow: false,
  },
};

// Se ejecuta antes de pintar para fijar el tema guardado y evitar el parpadeo inicial.
const themeInitScript = `(function () {
  try {
    var stored = window.localStorage.getItem('betterbot-theme');
    var preference = stored === 'light' || stored === 'dark' || stored === 'system' ? stored : 'system';
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    var theme = preference === 'dark' || (preference === 'system' && prefersDark) ? 'dark' : 'light';
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  } catch (error) {
    document.documentElement.dataset.theme = 'light';
    document.documentElement.style.colorScheme = 'light';
  }
})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-dvh bg-surface text-text-primary">{children}</body>
    </html>
  );
}
