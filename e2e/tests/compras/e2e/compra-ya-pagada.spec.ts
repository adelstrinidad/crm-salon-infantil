import { test, expect } from "../../../fixtures/pom/test-options";
import { Messages } from "../../../enums/app/messages";
import { generateCuenta } from "../../../test-data/factories/finanzas/cuenta.factory";
import { generateProveedor } from "../../../test-data/factories/proveedores/proveedor.factory";
import { generateInsumo } from "../../../test-data/factories/insumos/insumo.factory";
import { generateCompraLine } from "../../../test-data/factories/compras/compra-line.factory";

test.describe("Compras — registrar una compra ya pagada", () => {
  test(
    "record a purchase as already paid: it is Pagada at once and needs no later payment",
    { tag: "@e2e" },
    async ({ cuentaFormPage, compraFormPage, comprasListPage, pagoProveedoresPage }) => {
      const cuenta = generateCuenta();
      const proveedor = generateProveedor();
      const insumo = generateInsumo();

      await test.step("Given an account to pay from exists", async () => {
        await cuentaFormPage.openNew();
        await cuentaFormPage.fill(cuenta);
        await cuentaFormPage.submit();
      });

      await test.step("When a purchase is recorded with 'Ya está pagada' from that account", async () => {
        await compraFormPage.openNew();
        await compraFormPage.createProveedorInline(proveedor);
        await compraFormPage.createInsumoInline(insumo);
        await compraFormPage.fillLine(0, generateCompraLine(insumo.name));
        await compraFormPage.markAlreadyPaid(cuenta.name);
        await compraFormPage.submit();
      });

      await test.step("Then the purchase is listed as Pagada", async () => {
        await comprasListPage.search(proveedor.name);
        await expect(comprasListPage.rowByText(proveedor.name).getByText(Messages.COMPRA_PAID)).toBeVisible();
      });

      await test.step("And Pago a proveedores offers no payment for it", async () => {
        await pagoProveedoresPage.open();
        const row = pagoProveedoresPage.rowByText(proveedor.name);
        await expect(row.getByText(Messages.COMPRA_PAID)).toBeVisible();
        await expect(row.getByRole("button", { name: "Pagar" })).toHaveCount(0);
      });
    },
  );
});
