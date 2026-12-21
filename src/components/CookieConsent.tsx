"use client";

import { useState, useEffect, useRef } from "react";

export default function CookieConsent() {
  const [showBanner, setShowBanner] = useState(false);
  const acceptRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const consent = localStorage.getItem("cookie-consent");
    if (!consent) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setShowBanner(true);
    }
  }, []);

  // The footer's "Cookie preferences" button reopens the banner.
  useEffect(() => {
    const open = () => setShowBanner(true);
    window.addEventListener("open-cookie-preferences", open);
    return () => window.removeEventListener("open-cookie-preferences", open);
  }, []);

  // The banner renders last in the DOM and is fixed over the foot of the page,
  // so without moving focus a keyboard user must tab the whole page to reach
  // it, while it covers whatever they focus down there.
  useEffect(() => {
    if (!showBanner) return;
    returnFocusRef.current = document.activeElement as HTMLElement | null;
    acceptRef.current?.focus();
  }, [showBanner]);

  // Escape dismisses without recording a choice, so the banner returns on
  // the next visit. Focus goes back to whatever opened it.
  const close = (choice?: "accepted" | "declined") => {
    if (choice) localStorage.setItem("cookie-consent", choice);
    setShowBanner(false);
    returnFocusRef.current?.focus();
  };

  if (!showBanner) return null;

  return (
    <div
      role="dialog"
      aria-labelledby="cookie-consent-title"
      aria-describedby="cookie-consent-description"
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
      className="fixed bottom-0 left-0 right-0 z-50 p-4 sm:p-6"
    >
      <div className="max-w-4xl mx-auto glass-card rounded-xl p-6 border-[rgb(var(--rule))]">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <div className="flex-1">
            <h2 id="cookie-consent-title" className="font-semibold mb-1">
              Cookie Preferences
            </h2>
            <p
              id="cookie-consent-description"
              className="text-sm text-muted-foreground"
            >
              We use cookies to store your color palettes locally. No data is
              sent to external servers.
            </p>
          </div>
          <div className="flex gap-3 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => close("declined")}
              className="focus-ring flex-1 sm:flex-none px-4 py-2 rounded-lg border border-white/10 hover:bg-white/5 transition-colors text-sm text-white"
            >
              Decline
            </button>
            <button
              ref={acceptRef}
              type="button"
              onClick={() => close("accepted")}
              className="focus-ring flex-1 sm:flex-none px-4 py-2 rounded-lg bg-white text-black hover:bg-gray-200 transition-colors text-sm font-medium"
            >
              Accept
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
