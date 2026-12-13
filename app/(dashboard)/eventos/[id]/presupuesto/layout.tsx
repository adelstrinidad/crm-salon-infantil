import { requireRouteAccess } from "@/lib/auth/session";

// The proxy gates this section by the token's role; this re-checks it against
// the DB role so a demotion applies on the next request (lib/auth/routeAccess).
export default async function SectionLayout({ children }: { children: React.ReactNode }) {
  await requireRouteAccess("/eventos/[id]/presupuesto");
  return children;
}
