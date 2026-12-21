import { z } from "zod";
import { parsePesosToCents } from "@/lib/money";
import { pesosString } from "@/lib/validations/money";

export const providerFormInputSchema = z.object({
  name: z.string().min(1, "El nombre es requerido"),
  role: z.string().optional(),
  cost: pesosString(),
});

export type ProviderFormInput = z.infer<typeof providerFormInputSchema>;

export const providerSchema = providerFormInputSchema.transform((data) => ({
  ...data,
  cost: parsePesosToCents(data.cost),
}));

export type ProviderFormValues = z.output<typeof providerSchema>;
