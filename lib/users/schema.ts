import { z } from "zod";
import type { UserRole as PrismaUserRole } from "@/app/generated/prisma/client";
import { USER_ROLES, type UserRole } from "@/lib/auth/roles";
import {
  passwordField,
  passwordsMatch,
  passwordsMatchCheck,
  MAX_EMAIL_LENGTH,
} from "@/lib/auth/schema";

// Compile-time guard: the hand-written role list must match the Prisma enum in
// both directions, or this line stops type-checking.
type SameUnion<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const rolesMatchPrisma: SameUnion<PrismaUserRole, UserRole> = true;
void rolesMatchPrisma;

export const MAX_USER_NAME_LENGTH = 100;

const name = z
  .string()
  .trim()
  .min(1, "El nombre es requerido")
  .max(MAX_USER_NAME_LENGTH, `El nombre no puede superar los ${MAX_USER_NAME_LENGTH} caracteres`);

const email = z
  .string()
  .trim()
  .email("Email inválido")
  .max(MAX_EMAIL_LENGTH, "Email inválido");

const role = z.enum(USER_ROLES, { error: "Elegí un rol" });

// New user: the admin sets the first password and hands it over in person —
// no email infrastructure needed. The user can change it later via /recuperar.
export const createUserSchema = z
  .object({
    name,
    email,
    role,
    password: passwordField,
    confirmPassword: z.string(),
  })
  .refine(passwordsMatchCheck, passwordsMatch);

export const updateUserSchema = z.object({
  name,
  email,
  role,
  active: z.boolean(),
});

// An admin setting someone else's password (forgotten, staff turnover).
export const setUserPasswordSchema = z
  .object({
    password: passwordField,
    confirmPassword: z.string(),
  })
  .refine(passwordsMatchCheck, passwordsMatch);

export type CreateUserInput = z.input<typeof createUserSchema>;
export type CreateUserValues = z.output<typeof createUserSchema>;
export type UpdateUserInput = z.input<typeof updateUserSchema>;
export type UpdateUserValues = z.output<typeof updateUserSchema>;
export type SetUserPasswordInput = z.input<typeof setUserPasswordSchema>;
