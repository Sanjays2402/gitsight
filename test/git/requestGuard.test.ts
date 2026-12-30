import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isLocalRequest } from '../../src/shared/requestGuard';

test('isLocalRequest allows direct and same-machine browser requests', () => {
  assert.equal(isLocalRequest({ host: '127.0.0.1:5274' }), true);
  assert.equal(isLocalRequest({ host: 'localhost:5274', origin: 'http://localhost:5274' }), true);
  assert.equal(isLocalRequest({ host: '[::1]:5274', origin: 'http://[::1]:5274' }), true);
  // Vite dev server proxying from its own port.
  assert.equal(isLocalRequest({ host: '127.0.0.1:5274', origin: 'http://localhost:5273' }), true);
});

test('isLocalRequest rejects other origins', () => {
  const host = '127.0.0.1:5274';
  assert.equal(isLocalRequest({ host, origin: 'https://evil.example' }), false);
  assert.equal(isLocalRequest({ host, origin: 'http://localhost.evil.example' }), false);
  assert.equal(isLocalRequest({ host, origin: 'http://127.0.0.1.evil.example' }), false);
  assert.equal(isLocalRequest({ host, origin: 'null' }), false);
  assert.equal(isLocalRequest({ host, origin: '' }), false);
});

test('isLocalRequest rejects a rebound or missing Host', () => {
  assert.equal(isLocalRequest({ host: 'evil.example:5274' }), false);
  assert.equal(isLocalRequest({ host: 'evil.example:5274', origin: 'http://evil.example:5274' }), false);
  assert.equal(isLocalRequest({}), false);
});
