"use client";

import { useState, useTransition } from "react";
import { FiCheck, FiGift } from "react-icons/fi";

import { Sheet, SheetHeader } from "@/components/feed/sheet";

type WishAction = (
  memberId: string,
  message: string,
) => Promise<{ status: "success" | "error"; message: string }>;

const suggestions = [
  "Happy birthday! May God bless you abundantly in your new year. 🎉",
  "Happy birthday! Thank you for serving with us. Have a wonderful day!",
  "Wishing you joy, good health and God's favour today and always. 🎂",
];

/** Opens a bottom sheet to send one birthday wish to a celebrant. */
export function BirthdayWishButton({
  memberId,
  firstName,
  wishSent,
  sendWish,
}: {
  memberId: string;
  firstName: string;
  wishSent: boolean;
  sendWish: WishAction;
}) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(wishSent);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  if (sent) {
    return (
      <span className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-slate-100 px-4 text-xs font-semibold text-slate-500">
        <FiCheck aria-hidden /> Wish sent
      </span>
    );
  }

  function submit() {
    setError("");
    startTransition(async () => {
      const result = await sendWish(memberId, message);
      if (result.status === "success") {
        setSent(true);
        setOpen(false);
      } else {
        setError(result.message);
      }
    });
  }

  return (
    <>
      <button
        className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-black px-4 text-xs font-semibold text-white transition hover:bg-slate-800"
        onClick={() => setOpen(true)}
        type="button"
      >
        <FiGift aria-hidden /> Send wish
      </button>
      <Sheet
        label={`Birthday wish for ${firstName}`}
        onClose={() => setOpen(false)}
        open={open}
      >
        <SheetHeader
          detail={`${firstName} will see this in their notifications.`}
          title={`Wish ${firstName} a happy birthday`}
        />
        <div className="grid gap-3 px-5 py-4">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {suggestions.map((text) => (
              <button
                className="shrink-0 rounded-full border border-slate-200 px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:border-black"
                key={text}
                onClick={() => setMessage(text)}
                type="button"
              >
                {text.slice(0, 28)}…
              </button>
            ))}
          </div>
          <label className="sr-only" htmlFor={`wish-${memberId}`}>
            Birthday message
          </label>
          <textarea
            autoFocus
            className="min-h-28 w-full resize-none border-0 bg-transparent p-0 text-base leading-6 outline-none placeholder:text-slate-400"
            id={`wish-${memberId}`}
            maxLength={500}
            onChange={(event) => setMessage(event.target.value)}
            placeholder={`Write something for ${firstName}…`}
            value={message}
          />
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span aria-live="polite" className="font-semibold text-red-600">
              {error}
            </span>
            <span>{message.length}/500</span>
          </div>
        </div>
        <div className="flex border-t border-slate-200">
          <button
            className="min-h-12 flex-1 text-sm text-slate-600 hover:bg-slate-50"
            onClick={() => setOpen(false)}
            type="button"
          >
            Cancel
          </button>
          <button
            className="min-h-12 flex-1 border-l border-slate-200 text-sm font-semibold text-black hover:bg-slate-50 disabled:opacity-40"
            disabled={pending || !message.trim()}
            onClick={submit}
            type="button"
          >
            {pending ? "Sending…" : "Send"}
          </button>
        </div>
      </Sheet>
    </>
  );
}
