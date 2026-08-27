"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Dashboard" },
  { href: "/tasks", label: "Tasks" },
  { href: "/schedule", label: "Schedule" },
  { href: "/uploads", label: "Upload" },
  { href: "/courses", label: "Courses" },
  { href: "/settings", label: "Settings" },
];

export function Nav() {
  const path = usePathname();
  return (
    <nav className="md:w-44 md:shrink-0">
      <div className="mb-5 hidden md:block">
        <div
          className="text-[22px] leading-none font-bold tracking-tight"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Planner
        </div>
      </div>
      <ul className="flex gap-1 overflow-x-auto md:flex-col md:gap-0.5">
        {LINKS.map((l) => {
          const active = l.href === "/" ? path === "/" : path.startsWith(l.href);
          return (
            <li key={l.href}>
              <Link
                href={l.href}
                className="block rounded-sm px-3 py-1.5 text-sm whitespace-nowrap transition-colors"
                style={{
                  background: active ? "var(--color-ink)" : "transparent",
                  color: active ? "var(--color-paper)" : "var(--color-ink-2)",
                  fontWeight: active ? 600 : 400,
                }}
              >
                {l.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
