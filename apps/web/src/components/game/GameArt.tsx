import type { ReactNode } from "react";
import { artUrl, type ArtFolder } from "@/lib/gameArt";

/** Decorative game art. Shows `fallback` when an item has none, or art is switched off. */
export function GameArt(props: {
  folder: ArtFolder;
  id: string;
  className?: string;
  eager?: boolean;
  fallback?: ReactNode;
}) {
  const src = artUrl(props.folder, props.id);
  if (!src) return props.fallback ?? null;
  return (
    // Already resized WebP files, so Next's image optimizer (a metered service) isn't needed.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      draggable={false}
      decoding="async"
      loading={props.eager ? "eager" : "lazy"}
      className={props.className}
    />
  );
}
