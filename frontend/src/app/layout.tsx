import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Supplyment — Predictive Supply Chain Routing',
  description: 'AI-driven predictive supply chain routing platform with real-time disruption analysis',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="bg-navy-900 text-slate-200 antialiased overflow-hidden h-full">
        {children}
      </body>
    </html>
  );
}
