import Link from "next/link";
import { AuthForm } from "@/components/auth-form";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6">
      <div className="flex flex-col items-center gap-1 text-center">
        <h1 className="font-heading text-2xl font-semibold text-text">
          Sign in to Helio
        </h1>
        <p className="text-sm text-muted">
          No account?{" "}
          <Link href="/signup" className="text-iris hover:underline">
            Create one
          </Link>
        </p>
      </div>
      <AuthForm mode="login" next={next} />
    </main>
  );
}
