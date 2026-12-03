'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { Toaster } from 'react-hot-toast';
import { THEME_INIT_SCRIPT, watchSystemTheme } from '@/lib/theme';
import { isBookingPath } from '@/lib/returnTo';
import { watchSessionBackup } from '@/lib/sessionBackup';
import '../styles/main.css';

// Two installable apps share this layout: /booking gets its own manifest,
// icon and name so it installs as a separate "Booking" home-screen app.
const PWA = {
  protokolle: {
    title: 'Protokoll App',
    shortName: 'Protokolle',
    manifest: '/manifest.webmanifest',
    appleIcon: '/icons/apple-touch-icon.png',
  },
  booking: {
    title: 'Booking',
    shortName: 'Booking',
    manifest: '/booking.webmanifest',
    appleIcon: '/icons/booking-apple-touch-icon.png',
  },
};

// Inter (UI), Roboto (Booking sheet), JetBrains Mono (topics, timeline) and
// Nabla (sidebar title).
const FONTS_URL =
  "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Roboto:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&family=Nabla&display=swap";

export default function RootLayout({ children }) {
  const pwa = isBookingPath(usePathname()) ? PWA.booking : PWA.protokolle;
  useEffect(() => watchSystemTheme(), []);
  // Mirror the auth cookies to localStorage so a PWA that loses them on
  // close can sign back in on its own (see lib/sessionBackup.js).
  useEffect(() => watchSessionBackup(), []);

  // Register the PWA service worker (prod only, so dev HMR isn't intercepted).
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    if (process.env.NODE_ENV !== 'production') {
      // A worker left over from a local prod run would serve dev CSS/JS
      // cache-first — dev chunk names carry no content hash, so edits never
      // show up. Remove it and its caches in dev.
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => regs.forEach((r) => r.unregister()))
        .catch(() => {});
      if ('caches' in window) {
        caches
          .keys()
          .then((keys) => keys.forEach((k) => caches.delete(k)))
          .catch(() => {});
      }
      return;
    }
    navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .catch(() => {});
  }, []);

  return (
    // data-theme is set by the inline script before hydration, so the
    // attribute legitimately differs from the server render.
    <html lang="en" suppressHydrationWarning>
      <head>
        <title>{pwa.title}</title>
        {/* One stylesheet for all web fonts; preconnect so the font files
            start downloading as early as possible. */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href={FONTS_URL} />
        <meta name="description" content="Manage your meeting protocols and project documentation" />
        <link rel="manifest" href={pwa.manifest} />
        <link rel="apple-touch-icon" href={pwa.appleIcon} />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content={pwa.shortName} />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="theme-color" content="#e4e3ff" media="(prefers-color-scheme: light)" />
        <meta name="theme-color" content="#1b1b1b" media="(prefers-color-scheme: dark)" />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        {children}
        <Toaster
          position="bottom-right"
          containerClassName="app-toaster"
          toastOptions={{
            style: { background: 'var(--color-bg)', color: 'var(--color-text)' },
          }}
        />
      </body>
    </html>
  );
}
