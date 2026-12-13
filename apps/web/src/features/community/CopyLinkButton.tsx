"use client";

import { useState } from "react";
import { plainButton } from "./styles";

export function CopyLinkButton({ path }: { path: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  return (
    <button
      type="button"
      className={plainButton}
      onClick={() =>
        navigator.clipboard
          .writeText(new URL(path, window.location.origin).href)
          .then(() => setState("copied"))
          .catch(() => setState("failed"))
      }
    >
      <span aria-live="polite">
        {state === "copied"
          ? "Link copied"
          : state === "failed"
            ? "Copy it from the address bar"
            : "Copy link"}
      </span>
    </button>
  );
}
