export type UserRole = 'user' | 'superadmin';

export const ROOT_SUPERADMIN_USERNAMES = ['mmahbubbillah'] as const;

export function isRootSuperadminUsername(username: string | null | undefined): boolean {
  if (!username) return false;
  const clean = username.trim().toLowerCase();
  return (ROOT_SUPERADMIN_USERNAMES as readonly string[]).includes(clean);
}

export function resolveUserRole(
  user: { username?: string | null; role?: string | null } | null | undefined
): UserRole {
  if (!user) return 'user';
  if (isRootSuperadminUsername(user.username)) return 'superadmin';
  if (user.role === 'superadmin') return 'superadmin';
  return 'user';
}

export function isSuperadmin(
  user: { username?: string | null; role?: string | null } | null | undefined
): boolean {
  return resolveUserRole(user) === 'superadmin';
}

export function isAccountDisabled(
  user: { username?: string | null; is_disabled?: boolean | number | null } | null | undefined
): boolean {
  if (!user) return false;
  if (isRootSuperadminUsername(user.username)) return false;
  return Boolean(user.is_disabled);
}
