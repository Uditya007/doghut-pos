import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'दोghut POS | Restaurant Operating System',
  description: 'दोghut Restaurant Operating System — Omnichannel POS, QR Table Ordering, Inventory, KDS & CRM',
  manifest: '/manifest.json',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full antialiased">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Wix+Madefor+Display:wght@500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body className="min-h-full m-0 p-0 flex flex-col bg-[#f5f0e8] text-[#5c040e]">{children}</body>
    </html>
  );
}
