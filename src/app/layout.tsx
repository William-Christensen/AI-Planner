import type { Metadata } from "next";
import { Bricolage_Grotesque, IBM_Plex_Mono, Source_Sans_3 } from "next/font/google";
import "./globals.css";
import { Nav } from "@/components/Nav";
import { Lock } from "@/components/Lock";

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
  description: "Track your assignments, work in short sessions, see what is due soonest.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${mono.variable}`}>
      <body className="min-h-screen">
        <Lock>
          <Nav />
          <main className="mx-auto max-w-3xl px-5 py-6">{children}</main>
        </Lock>
      </body>
    </html>
  );
}
