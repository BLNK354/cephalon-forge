import type { Metadata } from "next";
import { Suspense } from "react";
import { SignInForm } from "@/features/authentication/SignInForm";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in or create an account to save and share builds.",
};

export default function SignInPage() {
  return (
    <div className="mx-auto max-w-sm px-6 py-16">
      <Suspense fallback={null}>
        <SignInForm />
      </Suspense>
    </div>
  );
}
