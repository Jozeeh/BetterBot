import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'BetterBot',
    template: '%s · BetterBot',
  },
  description: 'Plataforma autoalojada de gestión para bots de Discord',
  robots: {
    index: false,
    follow: false,
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body className="min-h-dvh bg-surface text-text-primary">{children}</body>
    </html>
  );
}
