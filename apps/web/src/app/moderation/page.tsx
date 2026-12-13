import type { Metadata } from "next";
import { ModerationPanel } from "@/features/community/ModerationPanel";

export const metadata: Metadata = { title: "Moderation", robots: { index: false } };

export default function ModerationPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight text-slate-50">Moderation</h1>
      <div className="mt-6">
        <ModerationPanel />
      </div>
    </div>
  );
}
