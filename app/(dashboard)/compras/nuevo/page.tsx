import { CompraForm } from "@/components/compras/CompraForm";
import { createCompraAction, createProveedorFromCompraAction, createInsumoFromCompraAction } from "../actions";
import { PageHeader } from "@/components/ui/page-header";
import { listProveedores } from "@/lib/proveedores/proveedorService";
import { listInsumos } from "@/lib/insumos/insumoService";

// No "load proveedores/insumos first" gate: the form creates both inline.
export default async function NuevaCompraPage() {
  const [proveedores, insumos] = await Promise.all([listProveedores(), listInsumos()]);

  return (
    <div>
      <PageHeader title="Nueva compra" />
      <CompraForm
        onSubmit={createCompraAction}
        proveedores={proveedores}
        insumos={insumos}
        createProveedor={createProveedorFromCompraAction}
        createInsumo={createInsumoFromCompraAction}
      />
    </div>
  );
}
