import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { SectionTitle } from "@/components/ui/section-title";
import { requireSession } from "@/lib/auth/session";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { canHoldApprovalCode, hasApprovalCode } from "@/lib/auth/approval";
import { CambiarCodigoForm } from "./CambiarCodigoForm";

export default async function CuentaPage() {
  const user = await requireSession();
  const canApprove = canHoldApprovalCode(user.role);
  const hasCode = canApprove && (await hasApprovalCode(user.id));

  return (
    <div className="space-y-6">
      <PageHeader title="Mi cuenta" />
      <Card className="p-6 space-y-2">
        <SectionTitle>Datos de acceso</SectionTitle>
        <p className="text-sm font-medium">{user.name}</p>
        <p className="text-sm text-muted-foreground">{user.email}</p>
        <p className="text-sm text-muted-foreground">
          Rol: {ROLE_LABELS[user.role]}
        </p>
        <p className="text-sm text-muted-foreground">
          La contraseña se cambia desde{" "}
          <Link href="/recuperar" className="underline hover:text-foreground">
            recuperar contraseña
          </Link>
          , en la pantalla de login — un solo camino para elegir una nueva.
        </p>
      </Card>

      {/* Each ADMIN/SUPERVISOR manages their own code; PERSONAL has none. */}
      {canApprove && (
        <Card className="p-6 space-y-4">
          <div className="space-y-1">
            <SectionTitle>Código de aprobación</SectionTitle>
            <p className="text-sm text-muted-foreground">
              Tu código personal: autoriza anulaciones de consumos y de pagos
              (en cualquier evento, aunque esté a cargo de otro supervisor) y
              te permite recuperar tu contraseña.{" "}
              {hasCode
                ? "Para cambiarlo hay que saber el actual; si lo olvidaste, pedí un enlace a tu email."
                : "Todavía no tenés uno: elegilo para poder autorizar."}
            </p>
          </div>
          <CambiarCodigoForm hasCode={hasCode} />
        </Card>
      )}
    </div>
  );
}
