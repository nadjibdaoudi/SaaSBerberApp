import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hashToken,
  isOnSlotGrid,
  isOverlapError,
  isSafeText,
  isValidEmail,
  isValidPhone,
  phoneKey,
  referenceFor,
} from './_rules.js';

test('phoneKey treats local and international Algerian numbers as one client', () => {
  assert.equal(phoneKey('0664603307'), '664603307');
  assert.equal(phoneKey('+213 664 60 33 07'), '664603307');
  assert.equal(phoneKey('00213-664-60-33-07'), '664603307');
  assert.equal(phoneKey('1234567'), '1234567');
  assert.equal(phoneKey(''), null);
});

test('phone validation rejects too-short numbers and accepts real formats', () => {
  assert.equal(isValidPhone('123'), false);
  assert.equal(isValidPhone('0664603307'), true);
  assert.equal(isValidPhone('+213 664 60 33 07'), true);
  assert.equal(isValidPhone('+1234567890123456'), false);
});

test('email validation rejects PostgREST-style filter payloads', () => {
  assert.equal(isValidEmail('nadjib@example.com'), true);
  assert.equal(isValidEmail(''), true);
  assert.equal(isValidEmail('x,id.not.is.null'), false);
  assert.equal(isValidEmail('x@y'), false);
  assert.equal(isValidEmail('a b@example.com'), false);
});

test('safe text rejects control characters and oversized values', () => {
  assert.equal(isSafeText('Ramzi', 120), true);
  assert.equal(isSafeText('a\u0000b', 120), false);
  assert.equal(isSafeText('x'.repeat(121), 120), false);
});

test('slot grid rejects off-grid starts', () => {
  assert.equal(isOnSlotGrid('09:45', '08:00', 15), true);
  assert.equal(isOnSlotGrid('09:07', '08:00', 15), false);
  assert.equal(isOnSlotGrid('09:45', '09:00', 30), false);
  assert.equal(isOnSlotGrid('10:00', '09:00', 30), true);
  assert.equal(isOnSlotGrid('07:45', '08:00', 15), false);
});

test('reference codes stay short and stable', () => {
  assert.match(referenceFor('42a45519-c910-4725-be80-7acdc3448f1b'), /^CB-[A-Z0-9]{1,6}$/);
  assert.equal(referenceFor('42a45519-c910-4725-be80-7acdc3448f1b'), referenceFor('42a45519-c910-4725-be80-7acdc3448f1b'));
});

test('cancellation tokens are hashed deterministically and are not reversible', () => {
  const token = 'abc123';
  assert.equal(hashToken(token), hashToken(token));
  assert.notEqual(hashToken(token), token);
  assert.equal(hashToken('abc123').length, 64);
});

test('overlap errors are recognised by code or message', () => {
  assert.equal(isOverlapError({ code: '23P01' }), true);
  assert.equal(isOverlapError({ message: 'This appointment overlaps another booking' }), true);
  assert.equal(isOverlapError({ code: 'P0001', message: 'nope' }), false);
});
