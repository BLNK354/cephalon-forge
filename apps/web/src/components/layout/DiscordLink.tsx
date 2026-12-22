import type { ReactNode } from "react";
import { DISCORD_INVITE } from "@/lib/contact";

/** A link to the maker's Discord server, opening in a new tab. Nothing when there's no invite. */
export function DiscordLink(props: {
  className?: string;
  onClick?: () => void;
  children: ReactNode;
}) {
  if (!DISCORD_INVITE) return null;
  return (
    <a
      href={DISCORD_INVITE}
      target="_blank"
      rel="noopener noreferrer"
      onClick={props.onClick}
      className={props.className}
    >
      {props.children}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
