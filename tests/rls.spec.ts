import { beforeAll, afterAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  adminClient,
  clientForUser,
  createOrgWithOwner,
  createTestUser,
  deleteOrg,
  deleteTestUser,
} from "./helpers";

/**
 * Cross-tenant isolation proof. Two orgs, each with their own owner.
 * Every query Org A's owner makes against Org B's rows must come back
 * empty or rejected — RLS is the layer of record, not application code.
 */
describe("RLS: cross-tenant isolation", () => {
  const admin = adminClient();

  let orgA: { id: string; slug: string };
  let orgB: { id: string; slug: string };
  let userA: { id: string; email: string };
  let userB: { id: string; email: string };
  let clientA: SupabaseClient;
  let clientB: SupabaseClient;
  let projectA: { id: string };
  let projectB: { id: string };

  beforeAll(async () => {
    const suffix = Date.now();
    userA = await createTestUser(admin, `rls-a-${suffix}@example.com`);
    userB = await createTestUser(admin, `rls-b-${suffix}@example.com`);

    orgA = await createOrgWithOwner(admin, userA.id, {
      name: "Org A",
      slug: `org-a-${suffix}`,
    });
    orgB = await createOrgWithOwner(admin, userB.id, {
      name: "Org B",
      slug: `org-b-${suffix}`,
    });

    const { data: pA } = await admin
      .from("projects")
      .insert({ org_id: orgA.id, name: "A Project", created_by: userA.id })
      .select()
      .single();
    projectA = pA;

    const { data: pB } = await admin
      .from("projects")
      .insert({ org_id: orgB.id, name: "B Project", created_by: userB.id })
      .select()
      .single();
    projectB = pB;

    clientA = await clientForUser(userA.email, "helio-rls-test-password");
    clientB = await clientForUser(userB.email, "helio-rls-test-password");
  }, 30_000);

  afterAll(async () => {
    await deleteOrg(admin, orgA.id);
    await deleteOrg(admin, orgB.id);
    await deleteTestUser(admin, userA.id);
    await deleteTestUser(admin, userB.id);
  });

  it("lets a user read their own org", async () => {
    const { data, error } = await clientA
      .from("organizations")
      .select()
      .eq("id", orgA.id);
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
  });

  it("hides other orgs from an unrelated member", async () => {
    const { data, error } = await clientA
      .from("organizations")
      .select()
      .eq("id", orgB.id);
    expect(error).toBeNull();
    expect(data).toHaveLength(0);
  });

  it("returns only the caller's org projects on an unfiltered select", async () => {
    const { data, error } = await clientA.from("projects").select();
    expect(error).toBeNull();
    expect(data?.map((p) => p.id)).toContain(projectA.id);
    expect(data?.map((p) => p.id)).not.toContain(projectB.id);
  });

  it("blocks reading another org's memberships", async () => {
    const { data, error } = await clientA
      .from("memberships")
      .select()
      .eq("org_id", orgB.id);
    expect(error).toBeNull();
    expect(data).toHaveLength(0);
  });

  it("blocks reading another org's audit events", async () => {
    await admin.from("audit_events").insert({
      org_id: orgB.id,
      actor_id: userB.id,
      action: "project.created",
      target_type: "project",
      target_id: projectB.id,
    });

    const { data, error } = await clientA
      .from("audit_events")
      .select()
      .eq("org_id", orgB.id);
    expect(error).toBeNull();
    expect(data).toHaveLength(0);
  });

  it("blocks inserting a project into another org", async () => {
    const { error } = await clientA
      .from("projects")
      .insert({ org_id: orgB.id, name: "Hostile insert", created_by: userA.id });
    expect(error).not.toBeNull();
  });

  it("blocks updating another org's project", async () => {
    const { data, error } = await clientA
      .from("projects")
      .update({ name: "Renamed by outsider" })
      .eq("id", projectB.id)
      .select();
    expect(error).toBeNull();
    expect(data).toHaveLength(0);

    const { data: unchanged } = await admin
      .from("projects")
      .select("name")
      .eq("id", projectB.id)
      .single();
    expect(unchanged?.name).toBe("B Project");
  });

  it("blocks deleting another org's project", async () => {
    const { data, error } = await clientB
      .from("projects")
      .delete()
      .eq("id", projectA.id)
      .select();
    expect(error).toBeNull();
    expect(data).toHaveLength(0);

    const { data: stillThere } = await admin
      .from("projects")
      .select("id")
      .eq("id", projectA.id)
      .single();
    expect(stillThere?.id).toBe(projectA.id);
  });
});
