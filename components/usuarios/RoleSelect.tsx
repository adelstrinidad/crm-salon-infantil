"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { USER_ROLES, ROLE_LABELS, type UserRole } from "@/lib/auth/roles";

// What each role is for, shown under the picker so the admin chooses with the
// consequence in view.
export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  ADMIN: "Ve y hace todo, incluida la plata y los usuarios.",
  SUPERVISOR: "Opera el salón y autoriza lo sensible. No toca la contabilidad ni los usuarios.",
  PERSONAL: "Solo el evento del día: carga consumos y cobra a los invitados.",
};

export function RoleSelect({
  id,
  value,
  onChange,
}: {
  id: string;
  value: UserRole;
  onChange: (role: UserRole) => void;
}) {
  return (
    <div className="space-y-1">
      <Select
        items={ROLE_LABELS}
        value={value}
        onValueChange={(v) => {
          if (v) onChange(v as UserRole);
        }}
      >
        <SelectTrigger id={id} className="w-full" aria-label="Rol">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {USER_ROLES.map((role) => (
            <SelectItem key={role} value={role}>
              {ROLE_LABELS[role]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground">{ROLE_DESCRIPTIONS[value]}</p>
    </div>
  );
}
