import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { acceptInviteAction } from "./actions";

export default async function InvitePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { token } = await params;
  const { error } = await searchParams;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(`/login?next=${encodeURIComponent(`/invite/${token}`)}`);
  }

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="font-heading text-2xl font-semibold text-text">
        You&apos;ve been invited
      </h1>
      <p className="max-w-sm text-sm text-muted">
        Signed in as {user.email}. Accept to join the organization.
      </p>
      {error && (
        <p className="text-sm text-danger">
          That invite is invalid, expired, or was sent to a different email
          address.
        </p>
      )}
      <form action={acceptInviteAction.bind(null, token)}>
        <Button type="submit">Accept invite</Button>
      </form>
    </main>
  );
}
