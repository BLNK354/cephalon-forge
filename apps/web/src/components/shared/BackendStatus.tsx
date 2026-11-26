"use client";

import { useEffect, useState } from "react";
import {
  EMULATOR_HOST,
  EMULATOR_PORTS,
  FUNCTIONS_REGION,
  firebaseConfig,
  useEmulators,
} from "@/lib/firebase/config";

type Status =
  { state: "checking" } | { state: "ok"; calculationVersion: string } | { state: "down" };

/**
 * Local-dev only: pings the `health` function on the emulator so you can see
 * the frontend → functions → shared packages chain working.
 */
export function BackendStatus() {
  const [status, setStatus] = useState<Status>({ state: "checking" });

  useEffect(() => {
    if (!useEmulators) return;
    const url = `http://${EMULATOR_HOST}:${EMULATOR_PORTS.functions}/${firebaseConfig.projectId}/${FUNCTIONS_REGION}/health`;
    const controller = new AbortController();
    fetch(url, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((body: { calculationVersion: string }) =>
        setStatus({ state: "ok", calculationVersion: body.calculationVersion }),
      )
      .catch(() => {
        if (!controller.signal.aborted) setStatus({ state: "down" });
      });
    return () => controller.abort();
  }, []);

  if (!useEmulators) return null;

  const label = {
    checking: "Checking emulators…",
    ok: "Emulators connected",
    down: "Emulators not running (run `pnpm emulators`)",
  }[status.state];

  const dot = {
    checking: "bg-amber-400",
    ok: "bg-emerald-400",
    down: "bg-rose-500",
  }[status.state];

  return (
    <p className="flex items-center gap-2 text-sm text-slate-400" role="status">
      <span className={`inline-block h-2 w-2 rounded-full ${dot}`} aria-hidden="true" />
      {label}
      {status.state === "ok" && (
        <span className="text-slate-500">· engine v{status.calculationVersion}</span>
      )}
    </p>
  );
}
