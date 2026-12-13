"use client";

import { useRouter } from "next/navigation";
import { blockPlayer, removeBuild, removeName, setPicked } from "@/services/moderation";
import { dangerButton, plainButton } from "./styles";
import { ErrorText } from "./ui";
import { useAction } from "./useAction";
import { useModerator } from "./useModerator";

interface Subject {
  buildId: string;
  buildName: string;
  authorId: string;
  authorName: string | null;
}

/** Remove build and Block player, with their warnings. */
export function RemovalButtons(props: Subject & { by: string; onDone: () => void }) {
  const { by, buildId, buildName, authorId, authorName, onDone } = props;
  const { busy, error, run } = useAction();
  const author = authorName ?? "this player";
  const act = (action: () => Promise<void>, warning: string) =>
    run(async () => {
      await action();
      onDone();
    }, warning);
  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() =>
          act(
            () => removeBuild(by, buildId, buildName),
            `Remove "${buildName}" from the site? The author keeps their private copy but can't share it again.`,
          )
        }
        className={dangerButton}
      >
        Remove build
      </button>
      {authorId !== by && (
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            act(
              () => blockPlayer(by, authorId, authorName),
              `Block ${author}? All their shared builds are removed, and they can't share more.`,
            )
          }
          className={dangerButton}
        >
          Block player
        </button>
      )}
      <ErrorText>{error}</ErrorText>
    </>
  );
}

/** A bar on shared build pages that only moderators see. */
export function ModeratorTools(props: Subject & { picked: boolean; isPublic: boolean }) {
  const { buildId, authorId, authorName, picked } = props;
  const by = useModerator();
  const router = useRouter();
  const { busy, error, run } = useAction();
  if (!by) return null;

  const refresh = () => router.refresh();
  return (
    <section
      aria-label="Moderator tools"
      className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-amber-300/40 p-3"
    >
      <span className="mr-auto text-sm text-amber-200">Moderator tools</span>
      {props.isPublic && (
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            run(async () => {
              await setPicked(buildId, !picked);
              refresh();
            })
          }
          className={plainButton}
        >
          {picked ? "Remove pick" : "Pick build"}
        </button>
      )}
      {authorName && authorId !== by && (
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            run(async () => {
              await removeName(authorId);
              refresh();
            }, `Take the name ${authorName} away? Nobody can use it again. The player can choose another.`)
          }
          className={dangerButton}
        >
          Remove name
        </button>
      )}
      <RemovalButtons {...props} by={by} onDone={refresh} />
      <ErrorText>{error}</ErrorText>
    </section>
  );
}
