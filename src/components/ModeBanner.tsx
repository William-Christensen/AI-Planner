"use client";

/** Local mode must never be mistaken for a working cloud install, so this
 *  banner is not dismissible while credentials are missing. */
export function ModeBanner() {
  const configured =
    !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (configured) return null;

  return (
    <div
      className="border-b px-5 py-2 text-center text-[13px]"
      style={{
        background: "var(--color-warn-wash)",
        borderColor: "var(--color-rule)",
        color: "var(--color-warn)",
        fontFamily: "var(--font-mono)",
      }}
    >
      Local mode — saved in this browser only. No account, no sync, no integrations connected.
    </div>
  );
}
