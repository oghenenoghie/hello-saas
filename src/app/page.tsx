import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const pillars = [
  {
    title: "Tenant isolation",
    description:
      "Every tenant-scoped table carries org_id and is enforced by Postgres Row-Level Security — not just application code.",
  },
  {
    title: "Seat-based billing",
    description:
      "Stripe webhooks are the source of truth for subscription state, with idempotent processing and seat sync on every membership change.",
  },
  {
    title: "Role-based access",
    description:
      "Owner, admin, member, and viewer roles enforced in three independent layers: database, server action, and UI.",
  },
];

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center px-6 py-24">
      <div className="w-full max-w-3xl text-center">
        <p className="font-mono text-sm text-muted-foreground">Helio</p>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
          A multi-tenant SaaS foundation, built to prove isolation
        </h1>
        <p className="mt-6 text-lg text-muted-foreground text-balance">
          Organizations, seat-based Stripe billing, role-based access
          control, and Postgres row-level security that provably isolates
          tenants.
        </p>
        <div className="mt-8 flex items-center justify-center gap-4">
          <Button asChild size="lg">
            <Link href="/signup">Get started</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/pricing">View pricing</Link>
          </Button>
        </div>
      </div>

      <div className="mt-20 grid w-full max-w-4xl gap-4 sm:grid-cols-3">
        {pillars.map((pillar) => (
          <Card key={pillar.title}>
            <CardHeader>
              <CardTitle>{pillar.title}</CardTitle>
            </CardHeader>
            <CardContent>
              <CardDescription>{pillar.description}</CardDescription>
            </CardContent>
          </Card>
        ))}
      </div>
    </main>
  );
}
