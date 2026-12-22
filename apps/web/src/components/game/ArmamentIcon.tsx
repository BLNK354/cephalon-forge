/** Simple line icons for armaments that have no picture: a missile for ordnance, a gun barrel
 * for forward artillery. */
export function ArmamentIcon({
  kind,
  className,
}: {
  kind: "ordnance" | "artillery";
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
      className={className}
    >
      {kind === "ordnance" ? (
        <>
          <path d="M30 10 L22 12 L12 22 L18 28 L28 18 Z" />
          <path d="M12 22 L7 23 L10 26 M18 28 L17 33 L14 30" />
          <path d="M10 30 L6 34" />
          <circle cx="24" cy="16" r="1.6" />
        </>
      ) : (
        <>
          <rect x="6" y="17" width="20" height="8" rx="1" />
          <path d="M26 19 H35 M26 23 H35 M35 18 V24" />
          <path d="M10 25 L8 31 H22 L20 25" />
          <path d="M6 21 H3" />
        </>
      )}
    </svg>
  );
}
