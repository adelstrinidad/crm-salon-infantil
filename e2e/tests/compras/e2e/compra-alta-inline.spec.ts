import { test, expect } from "../../../fixtures/pom/test-options";
import { generateProveedor } from "../../../test-data/factories/proveedores/proveedor.factory";
import { generateInsumo } from "../../../test-data/factories/insumos/insumo.factory";
import { generateCompraLine } from "../../../test-data/factories/compras/compra-line.factory";

test.describe("Compras — alta de proveedor e insumo desde la compra", () => {
  test(
    "register a new supplier and supply inline, then record the purchase",
    { tag: "@e2e" },
    async ({ compraFormPage, comprasListPage, insumosListPage }) => {
      const proveedor = generateProveedor();
      // minStock 0 keeps the stock cell the only one that can show the bought qty.
      const insumo = generateInsumo({ minStock: 0 });
      const line = generateCompraLine(insumo.name);

      await test.step("Given the new-purchase form is open", async () => {
        await compraFormPage.openNew();
      });

      await test.step("When a supplier is created from the form", async () => {
        await compraFormPage.createProveedorInline(proveedor);
      });

      await test.step("Then it is already selected", async () => {
        await expect(compraFormPage.proveedorTrigger).toContainText(proveedor.name);
      });

      await test.step("When a supply is created from the form", async () => {
        await compraFormPage.createInsumoInline(insumo);
      });

      await test.step("Then it fills the empty line", async () => {
        await expect(compraFormPage.insumoTrigger(0)).toContainText(insumo.name);
      });

      await test.step("When the purchase is recorded", async () => {
        await compraFormPage.fillLine(0, line);
        await compraFormPage.submit();
      });

      await test.step("Then it is listed for the new supplier", async () => {
        await comprasListPage.search(proveedor.name);
        await expect(comprasListPage.rowByText(proveedor.name)).toBeVisible();
      });

      await test.step("And the new supply's stock is exactly what was bought", async () => {
        await insumosListPage.open();
        await insumosListPage.search(insumo.name);
        const row = insumosListPage.row(insumo.name);
        await expect(row.getByRole("cell", { name: String(line.qty), exact: true })).toBeVisible();
      });
    },
  );
});
