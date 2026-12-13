// Last-resort reset of a personal approval code, for when it is lost and the
// emailed link is not an option (the UI at /cuenta asks for the current one).
// Needs shell access to the server.
//
// Usage: npm run set-manager-code -- 'nuevo-codigo' [email]
// Without an email it targets the owner (the oldest ADMIN).
import "dotenv/config";
import { setApprovalCode } from "@/lib/auth/approval";
import { getPrimaryAdmin, findUserByEmail } from "@/lib/auth/userService";
import { MIN_APPROVAL_CODE_LENGTH } from "@/lib/auth/schema";
import { prisma } from "@/lib/prisma";

async function main() {
  const code = process.argv[2];
  const email = process.argv[3];
  if (!code) {
    console.error("Usage: npm run set-manager-code -- '<nuevo-codigo>' [email]");
    process.exit(1);
  }
  if (code.length < MIN_APPROVAL_CODE_LENGTH) {
    console.error(`El código debe tener al menos ${MIN_APPROVAL_CODE_LENGTH} caracteres.`);
    process.exit(1);
  }

  const user = email ? await findUserByEmail(email) : await getPrimaryAdmin();
  if (!user) {
    console.error(email ? `No hay una cuenta con el email ${email}.` : "No hay ningún ADMIN.");
    process.exit(1);
  }

  await setApprovalCode(user.id, code);
  console.log(`Código de aprobación de ${user.email} actualizado.`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
