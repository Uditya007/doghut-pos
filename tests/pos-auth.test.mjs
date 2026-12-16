import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyStaffPinLogin } from '../src/lib/pos-auth.ts';

test('POS staff PIN verification validates operator credentials strictly', () => {
  const users = [
    { id: 'usr-1', name: 'Vikram', role: 'BUSINESS_OWNER', pin: '1111' },
    { id: 'usr-2', name: 'Priya', role: 'CASHIER', pin: '3333' },
  ];

  // Valid login for selected user
  const okRes = verifyStaffPinLogin(users, 'usr-2', '3333');
  assert.equal(okRes.ok, true);
  assert.equal(okRes.user?.name, 'Priya');

  // Wrong PIN for selected user
  const wrongPin = verifyStaffPinLogin(users, 'usr-2', '1111');
  assert.equal(wrongPin.ok, false);

  // Non-4-digit PIN rejected
  const shortPin = verifyStaffPinLogin(users, 'usr-1', '11');
  assert.equal(shortPin.ok, false);

  // Unselected operator falls back to PIN lookup
  const directPin = verifyStaffPinLogin(users, null, '1111');
  assert.equal(directPin.ok, true);
  assert.equal(directPin.user?.id, 'usr-1');
});
