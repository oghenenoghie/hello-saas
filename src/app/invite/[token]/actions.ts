"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function acceptInviteAction(token: string) {
  const supabase = await createClient();
  const { data: membership, error } = await supabase
    .rpc("accept_invite", { p_token: token })
    .single();

  if (error || !membership) {
    redirect(`/invite/${token}?error=1`);
  }

  const { data: org } = await supabase
    .from("organizations")
    .select("slug")
    .eq("id", (membership as { org_id: string }).org_id)
    .single();

  redirect(`/${org?.slug ?? ""}`);
}
