import { polarityLabel } from "@/components/builder/labels";

/** Our own simplified drawings of the polarity shapes. */
const PATHS: Record<string, string> = {
  madurai: "M4 5c3 2 6 7 8 14 2-7 5-12 8-14M8 4c2 2 3 4 4 7 1-3 2-5 4-7",
  vazarin: "M7 4v16c7 0 11-3 11-8S14 4 7 4Zm4 4v8",
  naramon: "M3 14c5-5 13-5 18 0M6 10h12",
  zenurik: "M5 7h14c-2 3-5 3-7 3M19 17H5c2-3 5-3 7-3",
  unairu: "M8 20V9c0-3 2-5 5-5s5 2 5 5-2 4-5 4H8",
  penjaga: "M12 20v-8M12 12 5 5M12 12l7-7M8 20h8",
  umbra: "M6 19h3c-3-2-4-5-4-8a7 7 0 0 1 14 0c0 3-1 6-4 8h3M12 9v4",
  universal: "M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4Z",
  aura: "M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm0 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z",
};

export function PolarityGlyph(props: { polarity: string | null; className?: string }) {
  const path = props.polarity ? PATHS[props.polarity] : undefined;
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={props.className ?? "h-4 w-4"}
    >
      <title>{polarityLabel(props.polarity)}</title>
      {path ? <path d={path} /> : <path d="M9 12h6" opacity="0.4" />}
    </svg>
  );
}
