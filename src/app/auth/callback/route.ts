import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Handles both the magic-link redirect and the Google OAuth redirect —
// Supabase issues a `code` in both cases that must be exchanged server-side
// so the session cookie is set via the SSR client.
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/onboarding";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
