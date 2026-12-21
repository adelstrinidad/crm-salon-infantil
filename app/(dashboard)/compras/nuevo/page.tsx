import { CompraForm } from "@/components/compras/CompraForm";
import { createCompraAction, createProveedorFromCompraAction, createInsumoFromCompraAction } from "../actions";
import { PageHeader } from "@/components/ui/page-header";
import { listProveedores } from "@/lib/proveedores/proveedorService";
import { listInsumos } from "@/lib/insumos/insumoService";
import { listAccounts } from "@/lib/finanzas/finanzasService";

// No "load proveedores/insumos first" gate: the form creates both inline.
export default async function NuevaCompraPage() {
  const [proveedores, insumos, accounts] = await Promise.all([listProveedores(), listInsumos(), listAccounts()]);

  return (
    <div>
      <PageHeader title="Nueva compra" />
      <CompraForm
        onSubmit={createCompraAction}
        proveedores={proveedores}
        insumos={insumos}
        createProveedor={createProveedorFromCompraAction}
        createInsumo={createInsumoFromCompraAction}
        accounts={accounts.map((a) => ({ id: a.id, name: a.name }))}
      />
    </div>
  );
}
