// Contrato de usuario de la API (apps/api/openapi.yaml, esquema User).
export const ROLE_CODES = ['ADMIN', 'MANAGER', 'BIDDER', 'LEGAL_REVIEWER'] as const;

export type RoleCode = (typeof ROLE_CODES)[number];

export type UserStatus = 'ACTIVE' | 'INACTIVE' | 'BLOCKED';

export interface User {
  readonly id: number;
  readonly name: string;
  readonly email: string;
  readonly rut: string | null;
  readonly regionId: number | null;
  readonly regionName: string | null;
  // Solo dígitos con código de país (56912345678); null = sin WhatsApp.
  readonly whatsappPhone: string | null;
  readonly status: UserStatus;
  readonly roles: readonly RoleCode[];
  readonly createdAt: string;
}

export interface UserEnvelope {
  readonly user: User;
}

// Textos visibles centralizados; los nombres coinciden con el catálogo de roles de la base.
export const ROLE_LABELS: Readonly<Record<RoleCode, string>> = {
  ADMIN: 'Administrador',
  MANAGER: 'Gestor de remates',
  BIDDER: 'Responsable de participación',
  LEGAL_REVIEWER: 'Responsable de revisión legal',
};

export const STATUS_LABELS: Readonly<Record<UserStatus, string>> = {
  ACTIVE: 'Activo',
  INACTIVE: 'Inactivo',
  BLOCKED: 'Bloqueado',
};

// «56912345678» → «+56 9 1234 5678»; otros países se muestran con «+» y sin agrupar.
export function formatWhatsappPhone(phone: string | null): string {
  if (!phone) return '';
  const chileanMobile = /^56(9)(\d{4})(\d{4})$/.exec(phone);
  if (chileanMobile) return `+56 ${chileanMobile[1]} ${chileanMobile[2]} ${chileanMobile[3]}`;
  return `+${phone}`;
}

export const WHATSAPP_PHONE_HINT = 'Con código de país, por ejemplo +56 9 1234 5678.';
export const INVALID_WHATSAPP_PHONE_MESSAGE =
  'El número de WhatsApp no es válido. Usa el formato +56 9 1234 5678.';
