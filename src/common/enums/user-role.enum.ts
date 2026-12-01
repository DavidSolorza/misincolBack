export enum UserRole {
  ROLE_NACIONAL = 'ROLE_NACIONAL',
  ROLE_DIRECTOR_GENERAL = 'ROLE_DIRECTOR_GENERAL',
  ROLE_LIDER = 'ROLE_LIDER',
  ROLE_USUARIO = 'ROLE_USUARIO',
}

const ROLE_ALIAS_MAP: Record<string, UserRole> = {
  role_nacional: UserRole.ROLE_NACIONAL,
  national_director: UserRole.ROLE_NACIONAL,
  coordinador: UserRole.ROLE_NACIONAL,
  role_director_general: UserRole.ROLE_DIRECTOR_GENERAL,
  director_general: UserRole.ROLE_DIRECTOR_GENERAL,
  role_lider: UserRole.ROLE_LIDER,
  team_leader: UserRole.ROLE_LIDER,
  lider: UserRole.ROLE_LIDER,
  role_usuario: UserRole.ROLE_USUARIO,
  team_member: UserRole.ROLE_USUARIO,
  usuario: UserRole.ROLE_USUARIO,
};

export function normalizeUserRole(rawRole?: string): UserRole {
  const key = (rawRole || '').trim().toLowerCase();
  return ROLE_ALIAS_MAP[key] || UserRole.ROLE_USUARIO;
}
