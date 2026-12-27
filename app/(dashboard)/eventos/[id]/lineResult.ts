import { PaidLineError } from "@/lib/events/paidLine";

export type LineResult = { ok: boolean; error?: string };

// Run a line change; a paid line answers with its reason instead of crashing.
export async function lineResult(change: () => Promise<unknown>): Promise<LineResult> {
  try {
    await change();
    return { ok: true };
  } catch (e) {
    if (e instanceof PaidLineError) return { ok: false, error: e.message };
    throw e;
  }
}
