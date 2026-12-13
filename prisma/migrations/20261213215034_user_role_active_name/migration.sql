-- RBAC phase 0: roles, soft delete and display name on User.
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'PERSONAL',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
-- Every user that exists before RBAC is the venue owner (the app was
-- single-account), so they become ADMIN. The name is required from now on;
-- existing rows get a neutral placeholder the owner can edit in /usuarios.
INSERT INTO "new_User" ("createdAt", "email", "id", "name", "passwordHash", "role", "active", "updatedAt") SELECT "createdAt", "email", "id", 'Administrador', "passwordHash", 'ADMIN', true, "updatedAt" FROM "User";
DROP TABLE "User";
ALTER TABLE "new_User" RENAME TO "User";
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
