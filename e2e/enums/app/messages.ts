// Reusable Spanish UI strings asserted across specs. The app's UI is Spanish
// (identifiers stay English). Add a string here once it is referenced in 2+
// places; one-test-only strings may stay inline.
export enum Messages {
  // Auth
  LOGIN_TITLE = "Salón Infantil",
  LOGIN_SUBMIT = "Ingresar",
  FORGOT_PASSWORD_LINK = "¿Olvidaste tu contraseña?",
  RESET_SUBMIT = "Cambiar contraseña",
  RESET_SEND_LINK = "Enviar enlace",
  PASSWORD_UPDATED = "tu contraseña fue actualizada",
  PASSWORDS_MISMATCH = "Las contraseñas no coinciden",
  // Personal approval codes (one per ADMIN/SUPERVISOR)
  APPROVAL_INVALID = "Supervisor o código incorrecto",
  APPROVAL_CURRENT_CODE_INVALID = "El código actual no es correcto",
  APPROVAL_CODE_RESET_INVALID = "Email o código de aprobación incorrecto",
  APPROVAL_CODE_TAB = "Código de aprobación",
  CURRENT_PASSWORD_INVALID = "La contraseña actual es incorrecta",
  RESET_EMAIL_SENT = "te enviamos un enlace",
  RESET_LINK_EXPIRED = "El enlace no es válido o ya expiró",
  APPROVAL_CODE_ROTATE = "Cambiar código",
  APPROVAL_CODE_SET = "Guardar código",
  APPROVAL_CODE_UPDATED = "Código actualizado",
  FORGOT_APPROVAL_CODE = "¿Olvidaste el código?",
  APPROVAL_CODE_LINK_SENT = "Te enviamos un enlace a tu email",

  // Global autosave indicator (event edit page)
  SAVED = "Guardado",
  AUTOSAVE_HINT = "Se guarda automáticamente",

  // Event / staff flow
  STAFF_HOURS_MISSING = "Falta registro de empleados",
  STAFF_COST = "Costo personal",
  PAYMENT_PENDING = "Pendiente",
  PAYMENT_PAID = "Pagado",
  PAYMENT_DELETED = "Eliminado",
  PAID_LINE_LOCKED = "Ya está pagado: anulá el pago antes de cambiarlo o quitarlo",
  // Compra settlement badge (feminine: "la compra")
  COMPRA_PAID = "Pagada",
  STAFF_NEEDS_HOURS = "Registrá las horas",
  STAFF_PAYMENT_LABEL = "Pago personal —",
  COBRO_DEFAULT_LABEL = "Cobro —",
  CONSUMOS_DEFAULT_LABEL = "Consumos —",
  MOVEMENT_ANNULLED = "Anulado",
  LOCK_COBRO_EVENTO = "Cobro de un evento",
  // Shown in the delete confirm dialog when an event has linked movements
  // (cobros/pagos) and so is not "clean" enough to remove.
  DELETE_BLOCKED_MOVEMENTS = "tiene movimientos financieros",

  // Users (/usuarios)
  USER_CREATE_SUBMIT = "Crear usuario",
  USER_PASSWORD_RESET_SUBMIT = "Restablecer contraseña",
  USER_PASSWORD_UPDATED = "Contraseña actualizada.",
  USER_SELF_LOCKOUT = "No podés quitarte el rol de administrador",
  USER_EMAIL_TAKEN = "Ya existe una cuenta con el email",
  LOGIN_INVALID = "Credenciales incorrectas",
  NOT_FOUND = "404",

  // Generic
  SAVE_GENERIC = "Guardar cambios",
}

// RBAC role labels as the UI shows them (lib/auth/roles.ts ROLE_LABELS).
export enum RoleLabel {
  ADMIN = "Administrador",
  SUPERVISOR = "Supervisor",
  PERSONAL = "Personal",
}

// Nav item labels (SidebarNav). Used by the sidebar component object.
export enum NavLabel {
  CALENDARIO = "Calendario",
  EVENTOS = "Eventos",
  CLIENTES = "Clientes",
  SERVICIOS = "Servicios",
  TIPOS_EVENTO = "Tipos de evento",
  PRESTADORES = "Prestadores",
  PERSONAL = "Personal",
  PROVEEDORES = "Proveedores",
  INSUMOS = "Insumos",
  COMPRAS = "Compras",
  CUENTAS = "Cuentas",
  MOVIMIENTOS = "Movimientos",
  PAGO_PRESTADORES = "Pago prestadores",
  PAGO_PERSONAL = "Pago personal",
  PAGO_PROVEEDORES = "Pago proveedores",
  REPORTES = "Reportes",
  USUARIOS = "Usuarios",
  AUDITORIA = "Auditoría",
}
