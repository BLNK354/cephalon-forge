"use client";

import type { User } from "firebase/auth";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { SaveBuildRequest, SaveWeaponBuildRequest } from "@cephalon-forge/shared";
import {
  buildErrorMessage,
  createBuild,
  createWeaponBuild,
  type SaveCheck,
} from "@/services/builds";
import { builderPath } from "./items";
import { primaryButton } from "./styles";
import { ErrorText } from "./ui";

/** What's needed to save a shared build as your own. Prepared on the server. */
export type CopySource = (
  | { kind: "warframe"; request: SaveBuildRequest }
  | { kind: "weapon"; request: SaveWeaponBuildRequest }
) & {
  check: SaveCheck;
  /** Credited on the copy. Null for unlisted builds, whose link shouldn't spread. */
  basedOn: string | null;
};

/** Saves a private copy and opens it in the builder. */
export function CopyBuildButton({ user, source }: { user: User; source: CopySource }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function copy() {
    setBusy(true);
    setError(null);
    try {
      const basedOn = source.basedOn ?? undefined;
      if (source.kind === "weapon") {
        const { request } = source;
        const id = await createWeaponBuild(user.uid, request, source.check, basedOn);
        router.push(`${builderPath(request.kind, request.itemId)}?build=${id}`);
      } else {
        const id = await createBuild(user.uid, source.request, source.check, basedOn);
        router.push(`${builderPath("warframe", source.request.warframeId)}?build=${id}`);
      }
    } catch (err) {
      setError(buildErrorMessage(err));
    } finally {
      // Also after success: Next keeps this page in memory for going back.
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" disabled={busy} onClick={copy} className={primaryButton}>
        {busy ? "Copying…" : "Copy to my builds"}
      </button>
      <ErrorText>{error}</ErrorText>
    </>
  );
}
