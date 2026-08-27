import type { Metadata } from "next";
import { Bricolage_Grotesque, IBM_Plex_Mono, Source_Sans_3 } from "next/font/google";
import "./globals.css";
import { StoreProvider } from "@/lib/store";
import { Nav } from "@/components/Nav";
import { ModeBanner } from "@/components/ModeBanner";

/* Self-hosted at build time by next/font, so there is no render-blocking
   request to Google and no layout shift. */
const display = Bricolage_Grotesque({
  subsets: ["latin"], weight: ["600", "700"], variable: "--font-display-src",
});
const body = Source_Sans_3({
  subsets: ["latin"], weight: ["400", "600"], variable: "--font-sans-src",
});
const mono = IBM_Plex_Mono({
  subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-mono-src",
});

export const metadata: Metadata = {
  title: "Planner",
  description:
    "Knows what you have to do, when you can actually do it, and what to start now.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${display.variable} ${body.variable} ${mono.variable}`}
    >
      <body className="min-h-screen">
        <StoreProvider>
          <ModeBanner />
          <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-6 md:flex-row md:gap-8 md:py-8">
            <Nav />
            <main className="min-w-0 flex-1">{children}</main>
          </div>
        </StoreProvider>
      </body>
    </html>
  );
}
