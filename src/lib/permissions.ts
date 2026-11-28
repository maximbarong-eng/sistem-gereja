/** Peran di tingkat gereja.
 *
 * - owner/pendeta = setara owner (Pendeta/Gembala memakai hak owner)
 * - admin        = Pengurus Gereja
 * - member       = Jemaat; hanya melihat informasi dan chat (read-only)
 */
export const CHURCH_ROLES = [
  'owner',
  'pendeta',
  'admin',
  'sekretariat',
  'bendahara',
  'pelayan',
  'member',
] as const;

/** Hak setara owner, termasuk mengelola tim, profil, dan audit. */
export const OWNER_ROLES = ['owner', 'pendeta'] as const;

/** Owner + Pendeta/Gembala + Pengurus Gereja. */
export const ADMIN_ROLES = ['owner', 'pendeta', 'admin'] as const;

/** Semua peran pengelola (bukan jemaat). */
export const STAFF_ROLES = [
  'owner',
  'pendeta',
  'admin',
  'sekretariat',
  'bendahara',
  'pelayan',
] as const;

export const CONTENT_MANAGER_ROLES = [
  'owner',
  'pendeta',
  'admin',
  'sekretariat',
  'pelayan',
] as const;
export const CONTENT_DELETER_ROLES = ADMIN_ROLES;
export const LETTER_SUBMITTER_ROLES = STAFF_ROLES;
export const LETTER_APPROVER_ROLES = [
  'owner',
  'pendeta',
  'admin',
  'sekretariat',
] as const;
export const FINANCE_ROLES = ['owner', 'pendeta', 'admin', 'bendahara'] as const;
export const REPORT_VIEWER_ROLES = ['owner', 'pendeta', 'admin', 'bendahara'] as const;
export const AUDIT_VIEWER_ROLES = ADMIN_ROLES;
export const ASSET_MANAGER_ROLES = [
  'owner',
  'pendeta',
  'admin',
  'sekretariat',
] as const;
export function hasAnyRole(
  role: string | null,
  allowed: readonly string[],
): boolean {
  return role !== null && allowed.includes(role);
}

/** Jemaat hanya boleh melihat informasi dan memakai chat. */
export function isReadOnlyMember(role: string | null): boolean {
  return role === 'member';
}

export function roleLabel(role: string | null): string {
  if (!role) return '-';
  const labels: Record<string, string> = {
    owner: 'Owner',
    pendeta: 'Pendeta / Gembala',
    admin: 'Pengurus Gereja',
    sekretariat: 'Sekretariat',
    bendahara: 'Bendahara',
    pelayan: 'Pelayan',
    member: 'Jemaat',
  };
  return labels[role] ?? role;
}
