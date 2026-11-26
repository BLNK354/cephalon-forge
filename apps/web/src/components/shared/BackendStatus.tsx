"use client";

import { useEffect, useState } from "react";
import { EMULATOR_HOST, EMULATOR_PORTS, useEmulators } from "@/lib/firebase/config";

type Status = "checking" | "ok" | "down";

/** Local-dev only: shows whether the Auth and Firestore emulators are reachable. */
export function BackendStatus() {
  const [status, setStatus] = useState<Status>("checking");

  useEffect(() => {
    if (!useEmulators) return;
    const controller = new AbortController();
    const ping = (port: number) =>
      fetch(`http://${EMULATOR_HOST}:${port}/`, { signal: controller.signal });
    Promise.all([ping(EMULATOR_PORTS.auth), ping(EMULATOR_PORTS.firestore)])
      .then(() => setStatus("ok"))
      .catch(() => {
        if (!controller.signal.aborted) setStatus("down");
      });
    return () => controller.abort();
  }, []);

  if (!useEmulators) return null;

  const label = {
    checking: "Checking emulators…",
    ok: "Emulators connected",
    down: "Emulators not running (run `pnpm emulators`)",
  }[status];
  const dot = { checking: "bg-amber-400", ok: "bg-emerald-400", down: "bg-rose-500" }[status];

  return (
    <p className="flex items-center gap-2 text-sm text-slate-400" role="status">
      <span className={`inline-block h-2 w-2 rounded-full ${dot}`} aria-hidden="true" />
      {label}
    </p>
  );
}
