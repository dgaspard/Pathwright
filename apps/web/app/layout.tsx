import type { ReactNode } from 'react';
import Link from 'next/link';
import './globals.css';

export const metadata = { title: 'Pathwright', description: 'AI-native program and project planning' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header>
          <Link href="/plans">Pathwright</Link>
          <Link href="/plans">Plans</Link>
          <Link href="/plans/new">New plan</Link>
          <span style={{ flex: 1 }} />
          <Link href="/login">Sign in</Link>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
