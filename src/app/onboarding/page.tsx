import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export default async function OnboardingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
      <h1 className="font-heading text-2xl font-semibold text-text">
        You&apos;re signed in, {user.email}
      </h1>
      <p className="max-w-sm text-sm text-muted">
        Organization creation lands in Phase 2 — this page confirms the auth
        flow works end to end.
      </p>
    </main>
  );
}
