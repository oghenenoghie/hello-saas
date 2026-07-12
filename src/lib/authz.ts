import type { MembershipRole } from "@/lib/org";

export const ROLE_GROUPS = {
  ANY: ["owner", "admin", "member", "viewer"] as MembershipRole[],
  EDITORS: ["owner", "admin", "member"] as MembershipRole[],
  MANAGERS: ["owner", "admin"] as MembershipRole[],
  OWNER_ONLY: ["owner"] as MembershipRole[],
};

export class ForbiddenError extends Error {
  constructor(message = "You don't have permission to do that.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

// UI-layer and server-action gate. The database RLS policies and RPCs are
// the layer of record — this exists so mistakes fail fast with a clear
// message instead of a confusing empty result from Postgres.
export function assertRole(role: MembershipRole, allowed: MembershipRole[]) {
  if (!allowed.includes(role)) {
    throw new ForbiddenError();
  }
}
