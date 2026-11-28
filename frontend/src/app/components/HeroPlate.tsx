import { useState } from "react";
import { CornerMark } from "./Seal";

/** Shown when a record has no image, or its image fails to load. */
const FALLBACK_IMAGE =
  "https://images.unsplash.com/photo-1568667256549-094345857637?auto=format&fit=crop&w=2000&q=80";

/** Wide duotone image plate used as the hero of detail pages. */
export function HeroPlate({ imageUrl, caption, alt }: { imageUrl?: string | null; caption: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  const src = !imageUrl || failed ? FALLBACK_IMAGE : imageUrl;

  return (
    <figure className="relative aspect-[21/9] overflow-hidden" style={{ background: "var(--paper-deep)" }}>
      {/* The duotone tint is a ::after overlay, which <img> can't host, so it sits on a wrapper. */}
      <div className="absolute inset-0 duotone">
        <img
          src={src}
          alt={alt}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
      <div className="absolute top-4 left-4"><CornerMark /></div>
      <figcaption className="absolute bottom-4 right-4 mono" style={{ color: "var(--paper)" }}>{caption}</figcaption>
    </figure>
  );
}
