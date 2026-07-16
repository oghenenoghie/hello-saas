import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import "dotenv/config";

function env(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `${name} is not set. RLS tests need a live Supabase project — see .env.example.`,
    );
  }
  return value;
}

export function adminClient(): SupabaseClient {
  return createClient(
    env("NEXT_PUBLIC_SUPABASE_URL"),
    env("SUPABASE_SERVICE_ROLE_KEY"),
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
}

/**
 * A client authenticated as a specific test user, subject to RLS exactly
 * like a real browser session would be.
 */
export async function clientForUser(
  email: string,
  password: string,
): Promise<SupabaseClient> {
  const client = createClient(
    env("NEXT_PUBLIC_SUPABASE_URL"),
    env("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return client;
}

const TEST_PASSWORD = "helio-rls-test-password";

export async function createTestUser(admin: SupabaseClient, email: string) {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: TEST_PASSWORD,
    email_confirm: true,
  });
  if (error) throw error;
  return { id: data.user.id, email, password: TEST_PASSWORD };
}

export async function deleteTestUser(admin: SupabaseClient, userId: string) {
  await admin.auth.admin.deleteUser(userId);
}

export async function createOrgWithOwner(
  admin: SupabaseClient,
  ownerId: string,
  { name, slug }: { name: string; slug: string },
) {
  const { data: org, error: orgError } = await admin
    .from("organizations")
    .insert({ name, slug })
    .select()
    .single();
  if (orgError) throw orgError;

  const { error: membershipError } = await admin.from("memberships").insert({
    org_id: org.id,
    user_id: ownerId,
    role: "owner",
  });
  if (membershipError) throw membershipError;

  return org as { id: string; name: string; slug: string };
}

export async function deleteOrg(admin: SupabaseClient, orgId: string) {
  // memberships, invites, projects, audit_events cascade on org delete.
  await admin.from("organizations").delete().eq("id", orgId);
}
