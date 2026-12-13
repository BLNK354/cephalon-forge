import type { Metadata } from "next";
import { ProfilePanel } from "@/features/community/ProfilePanel";

export const metadata: Metadata = {
  title: "Profile",
  description: "Your public name and account.",
};

export default function ProfilePage() {
  return (
    <div className="mx-auto max-w-xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight text-slate-50">Profile</h1>
      <div className="mt-6">
        <ProfilePanel />
      </div>
    </div>
  );
}
