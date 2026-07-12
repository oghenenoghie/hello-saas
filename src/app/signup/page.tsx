import Link from "next/link";
import { AuthForm } from "@/components/auth-form";

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6">
      <div className="flex flex-col items-center gap-1 text-center">
        <h1 className="font-heading text-2xl font-semibold text-text">
          Create your Helio account
        </h1>
        <p className="text-sm text-muted">
          Already have one?{" "}
          <Link href="/login" className="text-iris hover:underline">
            Sign in
          </Link>
        </p>
      </div>
      <AuthForm mode="signup" next={next} />
    </main>
  );
}
