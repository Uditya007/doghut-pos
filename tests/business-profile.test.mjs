import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBusinessProfile,
  migrateDefaultOwnerName,
  parsePosBackupJson,
  updateStaffUser,
} from '../src/lib/business-profile.ts';

test('Commercial white-label profile update, staff PIN management, and backup validation', () => {
  const baseTenant = {
    id: 'ten-1',
    name: 'दोghut',
    legalEntity: 'दोghut',
    gstin: '07DUOPA8562C1ZK',
    currency: 'INR',
    currencySymbol: '₹',
    plan: 'ENTERPRISE',
    planStatus: 'ACTIVE',
    maxOutlets: 10,
    maxStaff: 50,
    createdAt: '2025-01-15T00:00:00.000Z',
  };

  const baseOutlets = [
    {
      id: 'out-1',
      tenantId: 'ten-1',
      name: 'दोghut',
      code: 'DEL-01',
      address: 'Z-326/ TTI road. Jamia nagar, okhla new delhi - 110025',
      city: 'New Delhi',
      state: 'Delhi',
      pincode: '110025',
      phone: '+91 98450 12345',
      email: 'care@doghut.in',
      gstin: '07DUOPA8562C1ZK',
      fssaiLicense: '23326010003129',
      isActive: true,
      taxConfig: { gstType: 'REGULAR', cgstRate: 2.5, sgstRate: 2.5, igstRate: 5, inclusivePricing: false },
      serviceChargePercentage: 5,
      isServiceChargeEnabled: true,
      packagingChargeDineIn: 0,
      packagingChargeTakeaway: 25,
      deliveryCharge: 40,
      roundOffMode: 'NEAREST',
    },
  ];

  // Update branding & tax for a buyer company
  const { tenant, outlets } = applyBusinessProfile(baseTenant, baseOutlets, 'out-1', {
    brandName: 'Spice Villa Cafe',
    legalEntity: 'Spice Villa Foods Pvt Ltd',
    outletName: 'Spice Villa - Connaught Place',
    address: 'B-12 Inner Circle, CP',
    city: 'New Delhi',
    state: 'Delhi',
    pincode: '110001',
    phone: '+91 99110 22334',
    email: 'billing@spicevilla.in',
    gstin: '07aabcs9999c1z2',
    fssaiLicense: '13322001009999',
    cgstRate: 2.5,
    sgstRate: 2.5,
    serviceChargePercentage: 0,
    isServiceChargeEnabled: false,
  });

  test('default owner name migrates without changing custom owner or other staff names', () => {
    const owner = {
      id: 'usr-owner-01',
      name: 'Vikram Malhotra',
      email: 'owner@example.test',
      role: 'BUSINESS_OWNER',
      phone: '9999999999',
      outletId: 'out-1',
      pin: '1234',
    };
    const manager = { ...owner, id: 'usr-mgr-01', name: 'Rajesh Kumar', role: 'OUTLET_MANAGER' };
    const migrated = migrateDefaultOwnerName([owner, manager], owner);

    assert.equal(migrated.users[0].name, 'Mujeeb');
    assert.equal(migrated.currentUser?.name, 'Mujeeb');
    assert.equal(migrated.users[1].name, 'Rajesh Kumar');

    const customOwner = { ...owner, name: 'Custom Owner' };
    assert.equal(migrateDefaultOwnerName([customOwner], customOwner).users[0].name, 'Custom Owner');
  });

  assert.equal(tenant.name, 'Spice Villa Cafe');
  assert.equal(tenant.gstin, '07AABCS9999C1Z2');
  assert.equal(outlets[0].name, 'Spice Villa - Connaught Place');
  assert.equal(outlets[0].fssaiLicense, '13322001009999');
  assert.equal(outlets[0].isServiceChargeEnabled, false);

  // Staff PIN & name update
  const updatedUsers = updateStaffUser(
    [{ id: 'u1', name: 'Owner', email: 'a@b.c', role: 'BUSINESS_OWNER', phone: '999', outletId: 'out-1', pin: '1234' }],
    'u1',
    { name: 'Rohan Sharma', pin: '5678' }
  );
  assert.equal(updatedUsers[0].name, 'Rohan Sharma');
  assert.equal(updatedUsers[0].pin, '5678');

  // Backup validation rejects corrupt files and accepts full snapshots
  assert.equal(parsePosBackupJson('not json').ok, false);
  assert.equal(parsePosBackupJson('{"tenant":{}}').ok, false);
  const validBackup = parsePosBackupJson(
    JSON.stringify({ tenant, outlets, products: [], orders: [], tables: [] })
  );
  assert.equal(validBackup.ok, true);
});
