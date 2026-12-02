import type { Metadata } from "next";
import { AuthShell } from "@/components/auth-shell";
import { SignUpForm } from "./signup-form";

export const metadata: Metadata = { title: "Sign Up" };

export default function SignUpPage() {
  return (
    <AuthShell title="Sign Up" subtitle="Create your account for Hitesh's Portal. Hitesh reviews every registration personally.">
      <SignUpForm />
    </AuthShell>
  );
}
