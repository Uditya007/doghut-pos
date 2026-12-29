import type { Outlet, Tenant, User } from '../types';

export interface BusinessProfileInput {
  brandName: string;
  legalEntity?: string;
  outletName: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  email: string;
  gstin: string;
  fssaiLicense: string;
  currencySymbol?: string;
  cgstRate?: number;
  sgstRate?: number;
  serviceChargePercentage?: number;
  isServiceChargeEnabled?: boolean;
}

/**
 * Applies commercial buyer business details cleanly to the tenant and active outlet.
 */
export function applyBusinessProfile(
  tenant: Tenant,
  outlets: Outlet[],
  currentOutletId: string,
  input: BusinessProfileInput
): { tenant: Tenant; outlets: Outlet[] } {
  const cleanBrand = input.brandName.trim() || tenant.name;
  const cleanLegal = (input.legalEntity ?? '').trim() || cleanBrand;
  const cleanOutletName = input.outletName.trim() || cleanBrand;
  const cleanGstin = input.gstin.trim().toUpperCase();
  const cleanFssai = input.fssaiLicense.trim();
  const currencySym = (input.currencySymbol || tenant.currencySymbol || '₹').trim() || '₹';

  const nextTenant: Tenant = {
    ...tenant,
    name: cleanBrand,
    legalEntity: cleanLegal,
    gstin: cleanGstin,
    currencySymbol: currencySym,
    currency: currencySym === '₹' ? 'INR' : tenant.currency,
  };

  const cgst = typeof input.cgstRate === 'number' && !Number.isNaN(input.cgstRate) ? Math.max(0, input.cgstRate) : undefined;
  const sgst = typeof input.sgstRate === 'number' && !Number.isNaN(input.sgstRate) ? Math.max(0, input.sgstRate) : undefined;
  const svcPct =
    typeof input.serviceChargePercentage === 'number' && !Number.isNaN(input.serviceChargePercentage)
      ? Math.max(0, input.serviceChargePercentage)
      : undefined;

  const nextOutlets = outlets.map((o) => {
    if (o.id !== currentOutletId && outlets.length > 1) {
      return o;
    }
    return {
      ...o,
      name: cleanOutletName,
      address: input.address.trim() || o.address,
      city: input.city.trim() || o.city,
      state: input.state.trim() || o.state,
      pincode: input.pincode.trim() || o.pincode,
      phone: input.phone.trim() || o.phone,
      email: input.email.trim() || o.email,
      gstin: cleanGstin,
      fssaiLicense: cleanFssai,
      serviceChargePercentage: svcPct ?? o.serviceChargePercentage,
      isServiceChargeEnabled:
        typeof input.isServiceChargeEnabled === 'boolean' ? input.isServiceChargeEnabled : o.isServiceChargeEnabled,
      taxConfig: {
        ...o.taxConfig,
        cgstRate: cgst ?? o.taxConfig.cgstRate,
        sgstRate: sgst ?? o.taxConfig.sgstRate,
        igstRate:
          cgst !== undefined || sgst !== undefined
            ? (cgst ?? o.taxConfig.cgstRate) + (sgst ?? o.taxConfig.sgstRate)
            : o.taxConfig.igstRate,
      },
    };
  });

  return { tenant: nextTenant, outlets: nextOutlets };
}

/**
 * Updates a staff member's display name or 4-digit passcode safely.
 */
export function updateStaffUser(
  users: User[],
  userId: string,
  updates: { name?: string; pin?: string; phone?: string }
): User[] {
  return users.map((u) => {
    if (u.id !== userId) return u;
    const cleanedPin = updates.pin !== undefined ? updates.pin.replace(/\D/g, '').slice(0, 4) : u.pin;
    return {
      ...u,
      name: updates.name?.trim() || u.name,
      phone: updates.phone?.trim() || u.phone,
      pin: cleanedPin.length === 4 ? cleanedPin : u.pin,
    };
  });
}

export function migrateDefaultOwnerName(
  users: User[],
  currentUser?: User
): { users: User[]; currentUser?: User } {
  const isDefaultOwner = (user: User) =>
    user.id === 'usr-owner-01' &&
    user.role === 'BUSINESS_OWNER' &&
    user.name === 'Vikram Malhotra';

  return {
    users: users.map((user) => (isDefaultOwner(user) ? { ...user, name: 'Mujeeb' } : user)),
    currentUser:
      currentUser && isDefaultOwner(currentUser)
        ? { ...currentUser, name: 'Mujeeb' }
        : currentUser,
  };
}

export interface BackupValidationResult {
  ok: boolean;
  error?: string;
  parsed?: Record<string, any>;
}

/**
 * Validates an exported PC backup JSON payload before restoring store state.
 */
export function parsePosBackupJson(rawJson: string): BackupValidationResult {
  try {
    const parsed = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Backup file is empty or malformed.' };
    }
    if (!parsed.tenant || !Array.isArray(parsed.outlets) || parsed.outlets.length === 0) {
      return { ok: false, error: 'Backup missing company tenant or outlet records.' };
    }
    if (!Array.isArray(parsed.products) || !Array.isArray(parsed.orders) || !Array.isArray(parsed.tables)) {
      return { ok: false, error: 'Backup missing menu, orders, or table configuration.' };
    }
    return { ok: true, parsed };
  } catch {
    return { ok: false, error: 'Invalid JSON backup file.' };
  }
}
