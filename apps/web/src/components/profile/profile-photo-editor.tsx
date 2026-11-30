"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FiCamera } from "react-icons/fi";

import type { PhotoResult } from "@/lib/profile-photo";

import { ProfileAvatarImage } from "./profile-avatar-image";

/** Crops to a centred square and shrinks before upload, to save data. */
async function squarePhoto(file: File): Promise<string> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw new Error("Choose a JPEG, PNG, or WebP image.");
  const bitmap = await createImageBitmap(file);
  const size = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 640;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot process the image.");
  context.drawImage(
    bitmap,
    (bitmap.width - size) / 2,
    (bitmap.height - size) / 2,
    size,
    size,
    0,
    0,
    640,
    640,
  );
  bitmap.close();
  return canvas.toDataURL("image/webp", 0.82);
}

const OFFLINE =
  "We couldn't reach the server. Check your connection and try again.";

/**
 * The large avatar on the edit screen, with a camera button over it, as in
 * social apps. Upload and removal are Server Actions passed in by each portal.
 */
export function ProfilePhotoEditor({
  name,
  currentPhoto,
  uploadAction,
  removeAction,
}: {
  name: string;
  currentPhoto: string | null;
  uploadAction: (imageData: string) => Promise<PhotoResult>;
  removeAction: () => Promise<PhotoResult>;
}) {
  const router = useRouter();
  const [photo, setPhoto] = useState(currentPhoto);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const run = (
    working: string,
    done: string,
    action: () => Promise<PhotoResult>,
  ) =>
    startTransition(async () => {
      setMessage(working);
      try {
        const result = await action();
        if (!result.ok) {
          setMessage(result.error);
          return;
        }
        setPhoto(result.url);
        setMessage(done);
        router.refresh();
      } catch {
        setMessage(OFFLINE);
      }
    });

  const choose = async (file?: File) => {
    if (!file) return;
    try {
      setMessage("Preparing photo…");
      const image = await squarePhoto(file);
      run("Uploading photo…", "Profile photo saved.", () =>
        uploadAction(image),
      );
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Photo could not be processed.",
      );
    }
  };

  return (
    <div>
      <div className="relative w-fit">
        <ProfileAvatarImage name={name} photoUrl={photo} />
        <label
          aria-label="Change profile photo"
          className={`absolute inset-1 grid cursor-pointer place-items-center rounded-full bg-black/40 text-2xl text-white transition hover:bg-black/55 focus-within:ring-2 focus-within:ring-white ${pending ? "cursor-wait opacity-70" : ""}`}
          title="Change profile photo"
        >
          <FiCamera aria-hidden />
          <input
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            disabled={pending}
            onChange={async (event) => {
              await choose(event.target.files?.[0]);
              event.target.value = "";
            }}
            type="file"
          />
        </label>
      </div>
      <div className="mt-2 flex min-h-8 flex-wrap items-center gap-3 text-sm">
        {photo ? (
          <button
            className="font-semibold text-red-600 hover:underline disabled:opacity-50"
            disabled={pending}
            onClick={() =>
              run("Removing photo…", "Profile photo removed.", removeAction)
            }
            type="button"
          >
            Remove photo
          </button>
        ) : null}
        {message ? (
          <p aria-live="polite" className="text-slate-600" role="status">
            {message}
          </p>
        ) : null}
      </div>
    </div>
  );
}
