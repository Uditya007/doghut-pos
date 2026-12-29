import type { Role } from '@/types';

export function canManageMenu(role: Role): boolean {
  return role === 'BUSINESS_OWNER' || role === 'SUPER_ADMIN';
}
