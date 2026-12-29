import test from 'node:test';
import assert from 'node:assert/strict';
import { canManageMenu } from '../src/lib/menu-permissions.ts';
import { validateMenuImageFile } from '../src/lib/menu-image.ts';
import { mergeSeedMenuProducts, removeMenuProduct } from '../src/lib/menu-products.ts';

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

test('removing a menu item leaves other products unchanged and preserves source list', () => {
  const products = [{ id: 'one' }, { id: 'two' }, { id: 'three' }];
  const updated = removeMenuProduct(products, 'two');

  assert.deepEqual(updated, [{ id: 'one' }, { id: 'three' }]);
  assert.equal(products.length, 3);
  assert.deepEqual(removeMenuProduct(products, 'missing'), products);
});

test('a removed seeded item is not restored when missing menu items are merged', () => {
  const existing = [{ id: 'custom-item' }, { id: 'kept-seed' }];
  const seedItems = [{ id: 'kept-seed' }, { id: 'removed-seed' }];

  assert.deepEqual(
    mergeSeedMenuProducts(existing, seedItems, new Set(['removed-seed'])),
    existing
  );
});
