import { FAN_PROJECT_DISCLAIMER } from "@cephalon-forge/shared";
import { DISCORD_INVITE } from "@/lib/contact";
import { DiscordLink } from "./DiscordLink";

export function SiteFooter() {
  return (
    <footer className="border-t border-slate-800 px-6 py-6 text-xs leading-relaxed text-slate-500">
      <div className="mx-auto max-w-5xl space-y-2">
        {DISCORD_INVITE && (
          <p>
            Found a bug or a wrong number, or have an idea?{" "}
            <DiscordLink className="text-cyan-300 hover:underline">Tell me on Discord</DiscordLink>.
          </p>
        )}
        <p>{FAN_PROJECT_DISCLAIMER}</p>
      </div>
    </footer>
  );
}
