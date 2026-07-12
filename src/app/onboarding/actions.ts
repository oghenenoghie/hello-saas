"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({
  name: z.string().trim().min(2).max(80),
});

function slugify(name: string) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export type OnboardingState = { error: string | null };

export async function createOrganization(
  _prevState: OnboardingState,
  formData: FormData
): Promise<OnboardingState> {
  const parsed = schema.safeParse({ name: formData.get("name") });
  if (!parsed.success) {
    return { error: "Give your organization a name (2–80 characters)." };
  }

  const supabase = await createClient();
  const baseSlug = slugify(parsed.data.name) || "org";

  let org: { slug: string } | null = null;
  let lastError: string | null = null;
  let attemptSlug = baseSlug;

  for (let attempt = 0; attempt < 5; attempt++) {
    const { data, error } = await supabase
      .rpc("create_organization", { p_name: parsed.data.name, p_slug: attemptSlug })
      .single();

    if (!error && data) {
      org = data as { slug: string };
      break;
    }

    if (error?.code === "23505") {
      attemptSlug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;
      continue;
    }

    lastError = error?.message ?? "Could not create the organization.";
    break;
  }

  if (!org) {
    return { error: lastError ?? "Could not create the organization. Try again." };
  }

  redirect(`/${org.slug}`);
}
