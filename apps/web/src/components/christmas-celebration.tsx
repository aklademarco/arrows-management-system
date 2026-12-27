"use client";

import { useEffect, useState } from "react";
import { FiX } from "react-icons/fi";

/**
 * Festive window, as Accra calendar dates (inclusive). Shown once per day per
 * signed-in account (remembered on each device it is seen on). Change these to
 * reuse the greeting next year.
 */
const FIRST_DAY = "12-24";
const LAST_DAY = "12-31";
const SEEN_KEY_PREFIX = "acms-christmas-seen:";
const AUTO_CLOSE_MS = 7000;
const OPEN_DELAY_MS = 600;

const accraDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Accra",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const COLORS = ["#d62828", "#2a9d47", "#f4c430", "#ffffff", "#111111"];

// Fixed layout so server and client agree; built once at module load.
const PIECES = Array.from({ length: 70 }, (_, index) => {
  const spread = (index * 37) % 100;
  return {
    left: `${spread}%`,
    color: COLORS[index % COLORS.length],
    delay: `${(index % 14) * 0.12}s`,
    duration: `${2.6 + ((index * 7) % 20) / 10}s`,
    drift: `${((index * 53) % 160) - 80}px`,
    spin: `${(index % 2 ? 1 : -1) * (360 + ((index * 29) % 360))}deg`,
    round: index % 3 === 0,
  };
});

export function ChristmasCelebration({ accountId }: { accountId: string }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const today = accraDate.format(new Date()); // YYYY-MM-DD
    const monthDay = today.slice(5);
    if (monthDay < FIRST_DAY || monthDay > LAST_DAY) return;

    const seenKey = `${SEEN_KEY_PREFIX}${accountId}`;
    try {
      if (window.localStorage.getItem(seenKey) === today) return;
      window.localStorage.setItem(seenKey, today);
    } catch {
      // Storage blocked (private mode): still greet, just not deduplicated.
    }

    // A short pause lets the app paint first, so the confetti "pops" in.
    let closeTimer: number | undefined;
    const openTimer = window.setTimeout(() => {
      setVisible(true);
      closeTimer = window.setTimeout(() => setVisible(false), AUTO_CLOSE_MS);
    }, OPEN_DELAY_MS);
    return () => {
      window.clearTimeout(openTimer);
      window.clearTimeout(closeTimer);
    };
  }, [accountId]);

  useEffect(() => {
    if (!visible) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setVisible(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      className="christmas-overlay fixed inset-0 z-[100] grid place-items-center bg-black/40 px-6"
      onClick={() => setVisible(false)}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {PIECES.map((piece, index) => (
          <span
            key={index}
            className={`christmas-confetti ${piece.round ? "rounded-full" : "rounded-[1px]"}`}
            style={
              {
                left: piece.left,
                background: piece.color,
                animationDelay: piece.delay,
                animationDuration: piece.duration,
                "--drift": piece.drift,
                "--spin": piece.spin,
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="christmas-title"
        className="christmas-card relative w-full max-w-sm rounded-[2rem] bg-white p-7 text-center text-black shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => setVisible(false)}
          aria-label="Close Christmas greeting"
          className="absolute right-3 top-3 grid size-11 place-items-center rounded-full text-neutral-500 hover:bg-neutral-100 hover:text-black"
        >
          <FiX aria-hidden="true" />
        </button>
        <p aria-hidden="true" className="text-5xl">🎄</p>
        <h2
          id="christmas-title"
          className="mt-4 font-[family-name:var(--font-display-face)] text-3xl font-semibold tracking-tight"
        >
          Merry Christmas!
        </h2>
        <p className="mt-3 text-sm leading-6 text-neutral-600">
          For unto us a child is born. Thank you for serving with Love
          Community Chapel - Arrows this year — may your home be filled with
          joy and peace.
        </p>
        <button
          type="button"
          onClick={() => setVisible(false)}
          className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-black px-6 text-sm font-semibold text-white"
        >
          Amen! Continue
        </button>
      </section>
    </div>
  );
}
