"use client";

import { useState } from "react";
import { FiImage } from "react-icons/fi";

/**
 * A post's photo across the full width of the text column, with rounded
 * corners. In the feed a very tall flyer is cropped to keep posts scannable;
 * the post page (`large`) shows the whole image. If the file cannot be
 * loaded, a quiet placeholder replaces the browser's broken-image icon.
 */
export function PostPhotoImage({
  src,
  title,
  large,
}: {
  src: string;
  title: string;
  large: boolean;
}) {
  const [failed, setFailed] = useState(false);

  if (failed)
    return (
      <div
        className="mt-3 flex aspect-[16/9] w-full flex-col items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 text-sm text-slate-500"
        role="img"
        aria-label={`The image for ${title} could not be loaded`}
      >
        <FiImage aria-hidden className="text-2xl" />
        Image unavailable
      </div>
    );

  return (
    <a
      aria-label={`Open the full image for ${title}`}
      className="relative z-10 mt-3 block w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
      href={src}
      rel="noreferrer"
      target="_blank"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- natural aspect ratio from uploaded images */}
      <img
        alt={`Image for ${title}`}
        className={
          large
            ? "block h-auto max-h-[80vh] w-full object-contain"
            : "block h-auto max-h-[510px] w-full object-cover"
        }
        decoding="async"
        loading={large ? "eager" : "lazy"}
        onError={() => setFailed(true)}
        src={src}
      />
    </a>
  );
}
