"use client";

import { useRouter } from "next/navigation";
import { blockPlayer, removeBuild, removeName, setPicked } from "@/services/moderation";
import { dangerButton, plainButton } from "./styles";
import { ErrorText } from "./ui";
import { useAction } from "./useAction";
import { useModerator } from "./useModerator";

interface ActionProps {
  by: string;
  onDone: () => void;
}

/** Takes the build off the site, after a warning. */
export function RemoveBuildButton(props: ActionProps & { buildId: string; buildName: string }) {
  const { by, buildId, buildName, onDone } = props;
  const { busy, error, run } = useAction();
  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() =>
          run(async () => {
            await removeBuild(by, buildId, buildName);
            onDone();
          }, `Remove "${buildName}" from the site? The author keeps their private copy but can't share it again.`)
        }
        className={dangerButton}
      >
        Remove build
      </button>
      <ErrorText>{error}</ErrorText>
    </>
  );
}

/** Remove name and Block player, after a warning. Nothing for the moderator's own account. */
export function PlayerButtons(props: ActionProps & { uid: string; name: string | null }) {
  const { by, uid, name, onDone } = props;
  const { busy, error, run } = useAction();
  if (uid === by) return null;
  const act = (action: () => Promise<void>, warning: string) =>
    run(async () => {
      await action();
      onDone();
    }, warning);
  return (
    <>
      {name && (
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            act(
              () => removeName(uid),
              `Take the name ${name} away? Nobody can use it again. The player can choose another.`,
            )
          }
          className={dangerButton}
        >
          Remove name
        </button>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={() =>
          act(
            () => blockPlayer(by, uid, name),
            `Block ${name ?? "this player"}? All their shared builds and comments are removed, and they can't post more.`,
          )
        }
        className={dangerButton}
      >
        Block player
      </button>
      <ErrorText>{error}</ErrorText>
    </>
  );
}

/** A bar on shared build pages that only moderators see. */
export function ModeratorTools(props: {
  buildId: string;
  buildName: string;
  authorId: string;
  authorName: string | null;
  picked: boolean;
  isPublic: boolean;
}) {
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
      <RemoveBuildButton buildId={buildId} buildName={props.buildName} by={by} onDone={refresh} />
      <PlayerButtons uid={authorId} name={authorName} by={by} onDone={refresh} />
      <ErrorText>{error}</ErrorText>
    </section>
  );
}
