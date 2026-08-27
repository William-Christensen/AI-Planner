"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { lock, useStore } from "@/lib/store";

const LINKS = [
  { href: "/", label: "Home" },
  { href: "/add", label: "Add assignment" },
  { href: "/work", label: "Get to work" },
  { href: "/busy", label: "Busy times" },
];

export function Nav() {
  const path = usePathname();
  const s = useStore();
  if (!s.unlocked) return null;

  return (
    <header
      className="border-b"
      style={{ borderColor: "var(--color-rule)", background: "var(--color-surface)" }}
    >
      <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-x-1 gap-y-2 px-5 py-3">
        <span
          className="mr-3 text-lg font-bold tracking-tight"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Planner
        </span>
        <nav className="flex flex-wrap gap-1">
          {LINKS.map((l) => {
            const active = l.href === "/" ? path === "/" : path.startsWith(l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                className="rounded-sm px-3 py-1.5 text-sm whitespace-nowrap"
                style={{
                  background: active ? "var(--color-ink)" : "transparent",
                  color: active ? "var(--color-paper)" : "var(--color-ink-2)",
                  fontWeight: active ? 600 : 400,
                }}
              >
                {l.label}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-3">
          <span className="text-[13px]" style={{ color: "var(--color-ink-3)" }}>
            {s.profile?.name}
          </span>
          <button
            onClick={lock}
            className="text-[13px] underline"
            style={{ color: "var(--color-ink-2)" }}
          >
            Lock
          </button>
        </div>
      </div>
    </header>
  );
}
