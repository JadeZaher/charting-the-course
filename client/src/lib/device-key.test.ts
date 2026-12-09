import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  P256_HALF_ORDER,
  P256_ORDER,
  canonicalBridgeHandoffClaimMessage,
  compressP256PublicKey,
  generateNonExtractableDeviceKey,
  getDeviceKeyThumbprint,
  normalizeP256SignatureLowS,
  p256PublicKeyToDid,
  signWithDeviceKey,
} from './device-key';

test('generateNonExtractableDeviceKey creates a non-extractable P-256 key with did:key:zDn prefix', async () => {
  const key = await generateNonExtractableDeviceKey();
  assert.equal(key.privateKey.extractable, false);
  assert.ok(key.did.startsWith('did:key:zDn'), `expected did:key:zDn..., got ${key.did}`);

  const message = 'neos:touch:thumbs_up:eco-123:1765250000';
  const sigHex = await signWithDeviceKey(key.privateKey, message);
  assert.equal(sigHex.length, 128);

  const sigBytes = new Uint8Array(64);
  for (let i = 0; i < 64; i += 1) {
    sigBytes[i] = parseInt(sigHex.slice(i * 2, i * 2 + 2), 16);
  }
  // Verify low-S invariant
  let s = BigInt(0);
  const base256 = BigInt(256);
  for (let i = 32; i < 64; i += 1) s = s * base256 + BigInt(sigBytes[i]);
  assert.ok(s <= P256_HALF_ORDER, 'signature s must be <= n/2');

  // Verify signature validates with WebCrypto publicKey
  const valid = await crypto.subtle.verify(
    { name: 'ECDSA', hash: 'SHA-256' },
    key.publicKey,
    sigBytes,
    new TextEncoder().encode(message),
  );
  assert.equal(valid, true);
});

test('normalizeP256SignatureLowS flips high-S signatures to n - s and leaves low-S untouched', () => {
  const mask = BigInt(0xff);
  const base256 = BigInt(256);
  const highS = P256_HALF_ORDER + BigInt(5);
  const sig = new Uint8Array(64);
  sig[31] = 0x42; // r = 0x42
  let v = highS;
  for (let i = 63; i >= 32; i -= 1) {
    sig[i] = Number(v & mask);
    v = v / base256;
  }

  const normalized = normalizeP256SignatureLowS(sig);
  assert.equal(normalized[31], 0x42);
  let outS = BigInt(0);
  for (let i = 32; i < 64; i += 1) outS = outS * base256 + BigInt(normalized[i]);
  assert.equal(outS, P256_ORDER - highS);
  assert.ok(outS <= P256_HALF_ORDER);

  // Already low-S stays identical
  const again = normalizeP256SignatureLowS(normalized);
  assert.deepEqual(again, normalized);
});

test('compressP256PublicKey sets 0x02 for even y and 0x03 for odd y and encodes zDn DID', () => {
  const evenUncompressed = new Uint8Array(65);
  evenUncompressed[0] = 0x04;
  evenUncompressed[1] = 0xaa;
  evenUncompressed[64] = 0x08; // even
  const evenCompressed = compressP256PublicKey(evenUncompressed);
  assert.equal(evenCompressed.length, 33);
  assert.equal(evenCompressed[0], 0x02);
  assert.equal(evenCompressed[1], 0xaa);
  assert.ok(p256PublicKeyToDid(evenUncompressed).startsWith('did:key:zDn'));

  const oddUncompressed = new Uint8Array(evenUncompressed);
  oddUncompressed[64] = 0x09; // odd
  const oddCompressed = compressP256PublicKey(oddUncompressed);
  assert.equal(oddCompressed[0], 0x03);
});

test('getDeviceKeyThumbprint computes unpadded RFC 7638 SHA-256 thumbprint and handoff claim message signs cleanly', async () => {
  const key = await generateNonExtractableDeviceKey();
  const thumbprint = await getDeviceKeyThumbprint(key.publicKey);
  assert.match(thumbprint, /^[A-Za-z0-9_-]{43}$/);

  const msg = canonicalBridgeHandoffClaimMessage('  tok_abc123  ');
  assert.equal(msg, 'neos:bridge-handoff-claim:tok_abc123');

  const sigHex = await signWithDeviceKey(key.privateKey, msg);
  assert.equal(sigHex.length, 128);
});
