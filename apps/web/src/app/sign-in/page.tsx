import type { Metadata } from "next";
import { Suspense } from "react";
import { SignInForm } from "@/features/authentication/SignInForm";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to save and manage your private builds.",
};

export default function SignInPage() {
  return (
    <div className="mx-auto max-w-sm px-6 py-16">
      <h1 className="text-2xl font-semibold text-slate-50">Sign in</h1>
      <p className="mt-2 text-sm text-slate-400">
        Sign in to save and share builds. Saved builds are private until you share them.
      </p>
      <div className="mt-8">
        <Suspense fallback={null}>
          <SignInForm />
        </Suspense>
      </div>
    </div>
  );
}
