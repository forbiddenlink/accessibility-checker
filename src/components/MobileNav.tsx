"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

const links = [
  { href: "/#checker", label: "Checker" },
  { href: "/#analyze", label: "Analyze" },
  { href: "/#learn", label: "Learn" },
  { href: "/api/docs", label: "API docs" },
];

// Below the md breakpoint the header links are hidden, so this menu is the
// only way to reach them. Escape and outside clicks close it.
export default function MobileNav() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="md:hidden">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
        aria-controls={menuId}
        className="focus-ring eyebrow inline-flex min-h-11 min-w-11 items-center justify-center border border-[rgb(var(--rule))] px-3 text-[rgb(var(--foreground))] hover:bg-[rgb(var(--rule)/0.07)]"
        style={{ borderRadius: "var(--radius-sm)" }}
      >
        {open ? "Close" : "Menu"}
      </button>
      {open && (
        <ul
          id={menuId}
          className="absolute inset-x-0 top-full z-50 border-b border-[rgb(var(--rule))] bg-[rgb(var(--background))] px-4 pb-3"
        >
          {links.map((l) => (
            <li key={l.href}>
              <Link
                href={l.href}
                onClick={() => setOpen(false)}
                className="flex min-h-11 items-center text-base"
              >
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
