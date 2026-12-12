import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readWebMcpEnabled, shouldRegisterWebMcp, writeWebMcpEnabled } from './webmcp-preference';

function memoryStorage() {
  const map = new Map<string, string>();
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) };
}

test('WebMCP is off by default and opt-in is scoped per user', () => {
  const storage = memoryStorage();
  assert.equal(readWebMcpEnabled('a', storage), false);
  writeWebMcpEnabled('a', true, storage);
  assert.equal(readWebMcpEnabled('a', storage), true);
  assert.equal(readWebMcpEnabled('b', storage), false);
  assert.equal(readWebMcpEnabled(undefined, storage), false);
  writeWebMcpEnabled('a', false, storage);
  assert.equal(readWebMcpEnabled('a', storage), false);
});

test('writeWebMcpEnabled reports storage failure', () => {
  const failing = { getItem: () => null, setItem: () => { throw new Error('quota'); } };
  assert.equal(writeWebMcpEnabled('a', true, failing), false);
  assert.equal(writeWebMcpEnabled('a', true, null), false);
});

test('shouldRegisterWebMcp requires every condition', () => {
  const all = { isAuthenticated: true, userId: 'u', enabled: true, heldAtGate: false };
  assert.equal(shouldRegisterWebMcp(all), true);
  assert.equal(shouldRegisterWebMcp({ ...all, isAuthenticated: false }), false);
  assert.equal(shouldRegisterWebMcp({ ...all, userId: undefined }), false);
  assert.equal(shouldRegisterWebMcp({ ...all, enabled: false }), false);
  assert.equal(shouldRegisterWebMcp({ ...all, heldAtGate: true }), false);
});
