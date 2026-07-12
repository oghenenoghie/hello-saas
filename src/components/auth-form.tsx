"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  signInWithGoogle,
  signInWithMagicLink,
  type AuthActionState,
} from "@/app/auth/actions";

const initialState: AuthActionState = { error: null };

export function AuthForm({
  mode,
  next,
}: {
  mode: "login" | "signup";
  next?: string;
}) {
  const [state, formAction, pending] = useActionState(
    signInWithMagicLink,
    initialState
  );

  if (state.sent) {
    return (
      <p className="text-sm text-muted">
        Check your email for a sign-in link.
      </p>
    );
  }

  return (
    <div className="flex w-full max-w-sm flex-col gap-4">
      <form action={formAction} className="flex flex-col gap-3">
        {next && <input type="hidden" name="next" value={next} />}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            placeholder="you@company.com"
            required
          />
        </div>
        {state.error && (
          <p className="text-sm text-danger">{state.error}</p>
        )}
        <Button type="submit" disabled={pending}>
          {pending
            ? "Sending..."
            : mode === "login"
              ? "Send magic link"
              : "Create account"}
        </Button>
      </form>

      <div className="flex items-center gap-3 text-xs text-muted">
        <span className="h-px flex-1 bg-line" />
        or
        <span className="h-px flex-1 bg-line" />
      </div>

      <form action={signInWithGoogle}>
        {next && <input type="hidden" name="next" value={next} />}
        <Button type="submit" variant="outline" className="w-full">
          Continue with Google
        </Button>
      </form>
    </div>
  );
}
