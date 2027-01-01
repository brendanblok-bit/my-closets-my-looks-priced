import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata = {
  title: "My Closets | My Looks | Priced",
  description: "Digitize your wardrobe, generate virtual try-ons, and track resale values.",
  manifest: "/manifest.json",
  icons: {
    icon: "/logo.svg",
    apple: "/logo.svg"
  }
};

export default function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5 text-slate-900">
  <img src="/logo.svg" alt="MCMLP Logo" className="h-8 w-8 rounded-lg" />
  <div className="leading-tight">
    <div className="text-sm font-extrabold tracking-tight sm:text-base">
      My Closets | My Looks | Priced
    </div>
    <div className="text-[10px] font-semibold text-slate-500">MCMLP</div>
  </div>
</Link>

            <nav className="flex flex-wrap items-center gap-5 text-sm font-medium text-slate-700">
              <Link href="/" className="hover:text-slate-900">
                Closet
              </Link>
              <Link href="/?tab=inventory" className="hover:text-slate-900">
                Inventory
              </Link>
              <Link href="/bulk" className="hover:text-slate-900">
                Bulk Import
              </Link>
              <Link href="/pricing" className="hover:text-slate-900">
                Plans
              </Link>
              <Link href="/settings" className="hover:text-slate-900">
                Settings
              </Link>
              <Link
                href="/upload"
                className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                + Upload Item
              </Link>
            </nav>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
          {children}
        </main>
      </body>
    </html>
  );
}