import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUserOrgs } from "@/lib/org";
import { OnboardingForm } from "./onboarding-form";

export default async function OnboardingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const orgs = await getUserOrgs();
  const firstSlug = orgs[0]?.organizations?.slug;
  if (firstSlug) {
    redirect(`/${firstSlug}`);
  }

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6">
      <div className="flex flex-col items-center gap-1 text-center">
        <h1 className="font-heading text-2xl font-semibold text-text">
          Create your organization
        </h1>
        <p className="text-sm text-muted">You&apos;ll be its owner.</p>
      </div>
      <OnboardingForm />
    </main>
  );
}
