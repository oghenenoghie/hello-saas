import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";

// The centerpiece proof of tenant isolation: two organizations, each with
// its own owner and its own project, and an assertion that neither owner
// can read, write, or forge anything belonging to the other org — through
// Postgres RLS alone, not application code. Requires SUPABASE_SERVICE_ROLE_KEY
// (test-only; used to create/tear down throwaway auth users) in .env.local.

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const schemaOpts = { db: { schema: "helio" as const } };

function anonClient() {
  return createClient(url!, anonKey!, schemaOpts);
}

type HelioClient = ReturnType<typeof anonClient>;
type TestUser = { id: string; email: string; password: string };
type Org = { id: string; slug: string };
type Project = { id: string };

describe.skipIf(!url || !anonKey || !serviceRoleKey)(
  "RLS: cross-tenant isolation",
  () => {
    // Falls back to placeholder values when unset — describe.skipIf still
    // evaluates this factory during test collection, but the client is
    // never used since every test below is skipped in that case.
    const admin = createClient(
      url ?? "http://localhost:54321",
      serviceRoleKey ?? "placeholder",
      { ...schemaOpts, auth: { autoRefreshToken: false, persistSession: false } }
    );

    let userA: TestUser;
    let userB: TestUser;
    let clientA: HelioClient;
    let clientB: HelioClient;
    let orgA: Org;
    let orgB: Org;
    let projectA: Project;
    let projectB: Project;

    async function createTestUser(label: string): Promise<TestUser> {
      const email = `rls-test-${label}-${randomUUID()}@example.com`;
      const password = randomUUID();
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
      if (error || !data.user) throw error ?? new Error("user creation failed");
      return { id: data.user.id, email, password };
    }

    async function signIn(user: TestUser) {
      const client = anonClient();
      const { error } = await client.auth.signInWithPassword({
        email: user.email,
        password: user.password,
      });
      if (error) throw error;
      return client;
    }

    beforeAll(async () => {
      userA = await createTestUser("a");
      userB = await createTestUser("b");
      clientA = await signIn(userA);
      clientB = await signIn(userB);

      const { data: dataOrgA, error: errOrgA } = await clientA.rpc(
        "create_organization",
        { p_name: "RLS Test Org A", p_slug: `rls-test-a-${randomUUID()}` }
      );
      if (errOrgA) throw errOrgA;
      orgA = dataOrgA as Org;

      const { data: dataOrgB, error: errOrgB } = await clientB.rpc(
        "create_organization",
        { p_name: "RLS Test Org B", p_slug: `rls-test-b-${randomUUID()}` }
      );
      if (errOrgB) throw errOrgB;
      orgB = dataOrgB as Org;

      const { data: projA, error: projAErr } = await clientA
        .from("projects")
        .insert({ org_id: orgA.id, name: "Project A", created_by: userA.id })
        .select()
        .single();
      if (projAErr) throw projAErr;
      projectA = projA as Project;

      const { data: projB, error: projBErr } = await clientB
        .from("projects")
        .insert({ org_id: orgB.id, name: "Project B", created_by: userB.id })
        .select()
        .single();
      if (projBErr) throw projBErr;
      projectB = projB as Project;
    });

    afterAll(async () => {
      // Deleting the orgs cascades to memberships/projects/invites/audit_events.
      if (orgA?.id) await admin.from("organizations").delete().eq("id", orgA.id);
      if (orgB?.id) await admin.from("organizations").delete().eq("id", orgB.id);
      if (userA?.id) await admin.auth.admin.deleteUser(userA.id);
      if (userB?.id) await admin.auth.admin.deleteUser(userB.id);
    });

    it("cannot read another org's organization row", async () => {
      const { data } = await clientA
        .from("organizations")
        .select("*")
        .eq("id", orgB.id);
      expect(data).toEqual([]);
    });

    it("only sees its own org in an unfiltered select", async () => {
      const { data } = await clientA.from("organizations").select("id");
      const ids = (data ?? []).map((r: { id: string }) => r.id);
      expect(ids).toContain(orgA.id);
      expect(ids).not.toContain(orgB.id);
    });

    it("cannot read another org's membership roster", async () => {
      const { data } = await clientA
        .from("memberships")
        .select("*")
        .eq("org_id", orgB.id);
      expect(data).toEqual([]);
    });

    it("cannot read another org's projects", async () => {
      const { data } = await clientA
        .from("projects")
        .select("*")
        .eq("org_id", orgB.id);
      expect(data).toEqual([]);
    });

    it("cannot read another org's specific project by id", async () => {
      const { data } = await clientA
        .from("projects")
        .select("*")
        .eq("id", projectB.id);
      expect(data).toEqual([]);
    });

    it("cannot insert a project into another org", async () => {
      const { error } = await clientA
        .from("projects")
        .insert({ org_id: orgB.id, name: "Hostile insert", created_by: userA.id });
      expect(error).not.toBeNull();
    });

    it("cannot update another org's organization row", async () => {
      // Postgres RLS silently filters rows the USING clause excludes rather
      // than raising — zero rows affected is the expected outcome here, not
      // an error.
      const { data, error } = await clientA
        .from("organizations")
        .update({ name: "Renamed by outsider" })
        .eq("id", orgB.id)
        .select();
      expect(data).toEqual([]);
      expect(error).toBeNull();

      const { data: unchanged } = await admin
        .from("organizations")
        .select("name")
        .eq("id", orgB.id)
        .single();
      expect(unchanged?.name).toBe("RLS Test Org B");
    });

    it("cannot delete another org's project", async () => {
      const { data } = await clientA
        .from("projects")
        .delete()
        .eq("id", projectB.id)
        .select();
      expect(data).toEqual([]);

      const { data: stillThere } = await admin
        .from("projects")
        .select("id")
        .eq("id", projectB.id);
      expect(stillThere).toHaveLength(1);
    });

    it("cannot read another org's audit log", async () => {
      const { data } = await clientA
        .from("audit_events")
        .select("*")
        .eq("org_id", orgB.id);
      expect(data).toEqual([]);
    });

    it("cannot forge an audit event as another user", async () => {
      const { error } = await clientA.from("audit_events").insert({
        org_id: orgA.id,
        actor_id: userB.id, // not the caller
        action: "test.forged",
        target_type: "project",
      });
      expect(error).not.toBeNull();
    });

    it("owner can read its own org and projects", async () => {
      const { data: org } = await clientA
        .from("organizations")
        .select("*")
        .eq("id", orgA.id);
      expect(org).toHaveLength(1);

      const { data: projects } = await clientA
        .from("projects")
        .select("*")
        .eq("org_id", orgA.id);
      expect(projects).toHaveLength(1);
      expect((projects?.[0] as Project).id).toBe(projectA.id);
    });
  }
);
