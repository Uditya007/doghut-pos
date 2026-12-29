import test from 'node:test';
import assert from 'node:assert/strict';
import { canManageMenu } from '../src/lib/menu-permissions.ts';
import { validateMenuImageFile } from '../src/lib/menu-image.ts';

test('only business owners and super admins can manage menu items', () => {
  assert.equal(canManageMenu('BUSINESS_OWNER'), true);
  assert.equal(canManageMenu('SUPER_ADMIN'), true);
  assert.equal(canManageMenu('OUTLET_MANAGER'), false);
  assert.equal(canManageMenu('CASHIER'), false);
});

test('menu image upload accepts supported formats under the file size limit', () => {
  assert.doesNotThrow(() => validateMenuImageFile({ type: 'image/png', size: 1024 }));
  assert.throws(
    () => validateMenuImageFile({ type: 'image/gif', size: 1024 }),
    /Choose a JPG, PNG, or WebP image/
  );
  assert.throws(
    () => validateMenuImageFile({ type: 'image/jpeg', size: 9 * 1024 * 1024 }),
    /smaller than 8 MB/
  );
});
