"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const DEFAULT_INTERVAL_MS = 30_000;

/**
 * Keeps a portal's data current without a manual reload. Every
 * `intervalMs` it re-renders the current route's Server Components, which
 * re-read the database through the API; client state (open sheets, scroll,
 * typed text) is preserved. It also catches up as soon as the person returns
 * to the tab or reconnects.
 *
 * Polling pauses while the tab is hidden and while someone is typing, so it
 * costs nothing in the background and never interrupts input.
 */
export function LiveUpdates({
  intervalMs = DEFAULT_INTERVAL_MS,
}: {
  intervalMs?: number;
}) {
  const router = useRouter();

  useEffect(() => {
    let lastRefresh = Date.now();

    function isTyping(): boolean {
      const active = document.activeElement;
      if (!(active instanceof HTMLElement)) return false;
      return (
        active.isContentEditable ||
        active instanceof HTMLTextAreaElement ||
        active instanceof HTMLSelectElement ||
        (active instanceof HTMLInputElement &&
          !["button", "checkbox", "radio", "submit", "reset"].includes(
            active.type,
          ))
      );
    }

    function refresh(force = false) {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      if (!force && isTyping()) return;
      lastRefresh = Date.now();
      router.refresh();
    }

    const timer = window.setInterval(() => refresh(), intervalMs);

    // Coming back to the app: refresh right away if anything may be stale.
    function onVisible() {
      if (
        document.visibilityState === "visible" &&
        Date.now() - lastRefresh > intervalMs / 2
      ) {
        refresh(true);
      }
    }
    const onOnline = () => refresh(true);

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
    };
  }, [router, intervalMs]);

  return null;
}
