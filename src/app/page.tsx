export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
      <span className="rounded-full border border-line px-3 py-1 text-xs uppercase tracking-widest text-muted">
        Multi-tenant SaaS foundation
      </span>
      <h1 className="max-w-2xl font-heading text-4xl font-semibold tracking-tight text-text sm:text-5xl">
        Helio
      </h1>
      <p className="max-w-xl text-lg leading-8 text-muted">
        Organizations, seat-based Stripe billing, role-based access control,
        and Postgres row-level security that provably isolates tenants.
      </p>
    </main>
  );
}
