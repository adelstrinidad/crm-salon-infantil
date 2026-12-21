"use server";

import { revalidatePath } from "next/cache";
import { compraSchema, type CompraFormInput } from "@/lib/compras/schema";
import { createCompra, deleteCompra } from "@/lib/compras/compraService";
import { requirePermission } from "@/lib/auth/session";
import { proveedorSchema, type ProveedorFormValues } from "@/lib/proveedores/schema";
import { createProveedor } from "@/lib/proveedores/proveedorService";
import { insumoQuickSchema, type InsumoQuickFormInput } from "@/lib/insumos/schema";
import { createInsumo } from "@/lib/insumos/insumoService";
import type { CreateOptionResult } from "@/components/compras/NuevoProveedorModal";

type ActionResult = { ok: true } | { ok: false; error: string };

export async function createCompraAction(data: CompraFormInput): Promise<ActionResult> {
  await requirePermission("compra.gestionar");
  const parsed = compraSchema.safeParse(data);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  // "Ya está pagada" also posts the payment, so it needs the pay permission.
  if (parsed.data.paidFromAccountId) await requirePermission("pago.compra");
  try {
    await createCompra(parsed.data);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "No se pudo registrar la compra" };
  }
  revalidatePath("/compras");
  revalidatePath("/insumos"); // stock changed
  if (parsed.data.paidFromAccountId) {
    revalidatePath("/pagos/proveedores");
    revalidatePath("/finanzas");
    revalidatePath("/finanzas/movimientos");
  }
  return { ok: true };
}

export async function deleteCompraAction(id: string): Promise<ActionResult> {
  await requirePermission("compra.gestionar");
  try {
    await deleteCompra(id);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "No se pudo eliminar" };
  }
  revalidatePath("/compras");
  revalidatePath("/insumos"); // stock reversed
  return { ok: true };
}

// "Nuevo proveedor" / "Nuevo insumo" from the purchase form: create it and hand
// back {id, name} so the form can select it without leaving the page.
export async function createProveedorFromCompraAction(data: ProveedorFormValues): Promise<CreateOptionResult> {
  await requirePermission("catalogo.editar");
  const parsed = proveedorSchema.safeParse(data);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const proveedor = await createProveedor(parsed.data);
  revalidatePath("/proveedores");
  return { ok: true, created: { id: proveedor.id, name: proveedor.name } };
}

export async function createInsumoFromCompraAction(data: InsumoQuickFormInput): Promise<CreateOptionResult> {
  await requirePermission("insumo.editar");
  const parsed = insumoQuickSchema.safeParse(data);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const insumo = await createInsumo(parsed.data);
  revalidatePath("/insumos");
  return { ok: true, created: { id: insumo.id, name: insumo.name } };
}
