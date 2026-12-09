// Non-extractable P-256 (ES256) device key in IndexedDB for zero-account graduated engagement.
// Encodes compressed did:key:zDn... (multicodec 0x1200 -> varint [0x80, 0x24]) and normalizes ECDSA s <= n/2.

const DB_NAME = 'neos-device-keys';
const STORE_NAME = 'keys';
const PRIMARY_KEY_ID = 'primary';

const DID_CACHE_KEY = 'neos_device_key_did';
const SAVED_TARGETS_KEY = 'neos_device_saved_targets';

// P-256 multicodec code 0x1200 encoded as unsigned LEB128 varint: [0x80, 0x24]
const P256_MULTICODEC_VARINT = new Uint8Array([0x80, 0x24]);

// NIST P-256 curve order n and half-order floor(n / 2)
export const P256_ORDER = BigInt(
  '0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551',
);
export const P256_HALF_ORDER = P256_ORDER / BigInt(2);

const BASE58_ALPHABET =
  '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

export type DeviceTouchAction =
  | 'thumbs_up'
  | 'bookmark_role'
  | 'bookmark_share'
  | 'bookmark_need'
  | 'orientation_step'
  | 'explore_circle'
  | 'intro_request';

export interface StoredDeviceKey {
  did: string;
  privateKey: CryptoKey;
  publicKey: CryptoKey;
  createdAt: string;
}

export function base58Encode(bytes: Uint8Array): string {
  const zero = BigInt(0);
  const base58 = BigInt(58);
  const base256 = BigInt(256);
  let num = zero;
  for (let i = 0; i < bytes.length; i += 1) {
    num = num * base256 + BigInt(bytes[i]);
  }
  let encoded = '';
  while (num > zero) {
    const rem = Number(num % base58);
    num = num / base58;
    encoded = BASE58_ALPHABET[rem] + encoded;
  }
  for (let i = 0; i < bytes.length; i += 1) {
    if (bytes[i] === 0) encoded = '1' + encoded;
    else break;
  }
  return encoded;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function bytesToBigInt(bytes: Uint8Array): bigint {
  const base256 = BigInt(256);
  let out = BigInt(0);
  for (let i = 0; i < bytes.length; i += 1) {
    out = out * base256 + BigInt(bytes[i]);
  }
  return out;
}

function bigIntToBytes32(value: bigint): Uint8Array {
  const mask = BigInt(0xff);
  const base256 = BigInt(256);
  const out = new Uint8Array(32);
  let v = value;
  for (let i = 31; i >= 0; i -= 1) {
    out[i] = Number(v & mask);
    v = v / base256;
  }
  return out;
}

/** Compress a 65-byte uncompressed SEC1 P-256 public key (0x04 || x || y) to 33 bytes. */
export function compressP256PublicKey(rawUncompressed: Uint8Array): Uint8Array {
  if (rawUncompressed.length === 33 && (rawUncompressed[0] === 0x02 || rawUncompressed[0] === 0x03)) {
    return rawUncompressed;
  }
  if (rawUncompressed.length !== 65 || rawUncompressed[0] !== 0x04) {
    throw new Error('Expected 65-byte uncompressed P-256 public key.');
  }
  const compressed = new Uint8Array(33);
  const yLastByte = rawUncompressed[64];
  compressed[0] = (yLastByte & 1) === 1 ? 0x03 : 0x02;
  compressed.set(rawUncompressed.subarray(1, 33), 1);
  return compressed;
}

/** Encode a raw P-256 public key (65-byte uncompressed or 33-byte compressed) as did:key:zDn... */
export function p256PublicKeyToDid(rawPublicKey: Uint8Array): string {
  const compressed = compressP256PublicKey(rawPublicKey);
  const prefixed = new Uint8Array(P256_MULTICODEC_VARINT.length + compressed.length);
  prefixed.set(P256_MULTICODEC_VARINT, 0);
  prefixed.set(compressed, P256_MULTICODEC_VARINT.length);
  return `did:key:z${base58Encode(prefixed)}`;
}

/** Normalize a 64-byte IEEE P1363 ECDSA P-256 signature (r || s) to low-S form (s <= n / 2). */
export function normalizeP256SignatureLowS(signature: Uint8Array): Uint8Array {
  if (signature.length !== 64) {
    throw new Error(`Expected 64-byte P-256 raw signature, got ${signature.length} bytes.`);
  }
  const r = signature.subarray(0, 32);
  const s = bytesToBigInt(signature.subarray(32, 64));
  const normalizedS = s > P256_HALF_ORDER ? P256_ORDER - s : s;
  const out = new Uint8Array(64);
  out.set(r, 0);
  out.set(bigIntToBytes32(normalizedS), 32);
  return out;
}

/** Generate a non-extractable P-256 ECDSA keypair and derive its compressed did:key:zDn... */
export async function generateNonExtractableDeviceKey(): Promise<StoredDeviceKey> {
  const keyPair = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign', 'verify'],
  );
  const rawPub = new Uint8Array(await crypto.subtle.exportKey('raw', keyPair.publicKey));
  const did = p256PublicKeyToDid(rawPub);
  return {
    did,
    privateKey: keyPair.privateKey,
    publicKey: keyPair.publicKey,
    createdAt: new Date().toISOString(),
  };
}

/** Sign a UTF-8 message with a P-256 private CryptoKey and return low-S hex signature. */
export async function signWithDeviceKey(privateKey: CryptoKey, message: string): Promise<string> {
  const data = new TextEncoder().encode(message);
  const rawSig = new Uint8Array(
    await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, privateKey, data),
  );
  return bytesToHex(normalizeP256SignatureLowS(rawSig));
}

function openKeyDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser context.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open device key database.'));
  });
}

async function readStoredKey(): Promise<StoredDeviceKey | null> {
  const db = await openKeyDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(PRIMARY_KEY_ID);
    req.onsuccess = () => resolve((req.result as StoredDeviceKey | undefined) ?? null);
    req.onerror = () => reject(req.error ?? new Error('Failed to read device key.'));
    tx.oncomplete = () => db.close();
  });
}

async function writeStoredKey(record: StoredDeviceKey): Promise<void> {
  const db = await openKeyDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record, PRIMARY_KEY_ID);
    tx.oncomplete = () => {
      db.close();
      try {
        localStorage.setItem(DID_CACHE_KEY, record.did);
      } catch {
        // Ignore storage quota errors
      }
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to store device key.'));
    };
  });
}

export async function getOrCreateDeviceKey(): Promise<StoredDeviceKey> {
  const existing = await readStoredKey();
  if (existing) {
    try {
      localStorage.setItem(DID_CACHE_KEY, existing.did);
    } catch {
      // ignore
    }
    return existing;
  }
  const created = await generateNonExtractableDeviceKey();
  await writeStoredKey(created);
  return created;
}

export function getCachedDeviceDid(): string | null {
  try {
    return localStorage.getItem(DID_CACHE_KEY);
  } catch {
    return null;
  }
}

export function getSavedJourneyTargets(): string[] {
  try {
    const raw = localStorage.getItem(SAVED_TARGETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function rememberSavedTarget(targetId: string): string[] {
  const current = new Set(getSavedJourneyTargets());
  current.add(targetId);
  const list = Array.from(current);
  try {
    localStorage.setItem(SAVED_TARGETS_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
  return list;
}

export function clearSavedJourneyTargets(): void {
  try {
    localStorage.removeItem(SAVED_TARGETS_KEY);
  } catch {
    // ignore
  }
}

export async function recordDeviceTouch(input: {
  action_kind: DeviceTouchAction;
  target_id: string;
  ecosystem_id?: string;
  metadata?: Record<string, unknown>;
}) {
  const { apiFetch } = await import('./api-client');
  const key = await getOrCreateDeviceKey();
  const timestamp = Math.floor(Date.now() / 1000);
  const message = `neos:touch:${input.action_kind}:${input.target_id}:${timestamp}`;
  const signature = await signWithDeviceKey(key.privateKey, message);

  const res = await apiFetch<{
    journey: {
      id: string;
      pubkey_did: string;
      micro_action_count: number;
    };
  }>('/api/v1/journey-device/touch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      pubkey_did: key.did,
      action_kind: input.action_kind,
      target_id: input.target_id,
      timestamp,
      signature,
      ...(input.ecosystem_id ? { ecosystem_id: input.ecosystem_id } : {}),
      ...(input.metadata ? { metadata: input.metadata } : {}),
    }),
  });

  rememberSavedTarget(input.target_id);
  return res;
}

export async function claimDeviceJourney(displayName?: string, label = 'Browser device') {
  const { apiFetch } = await import('./api-client');
  const key = await getOrCreateDeviceKey();
  const { challenge } = await apiFetch<{ challenge: string }>('/api/v1/journey-device/challenge', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pubkey_did: key.did }),
  });
  const signature = await signWithDeviceKey(key.privateKey, challenge);
  const res = await apiFetch<{
    user: { id: string; did: string; display_name: string };
    session_id: string;
  }>('/api/v1/journey-device/claim', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      pubkey_did: key.did,
      challenge,
      signature,
      ...(displayName?.trim() ? { display_name: displayName.trim() } : {}),
      label,
      is_non_extractable: true,
    }),
  });
  clearSavedJourneyTargets();
  return res;
}

export async function loginWithDeviceKey() {
  const { apiFetch } = await import('./api-client');
  const key = await readStoredKey();
  if (!key) {
    throw new Error('No saved device key found in this browser.');
  }
  const { challenge } = await apiFetch<{ challenge: string }>('/api/v1/journey-device/challenge', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ did: key.did }),
  });
  const signature = await signWithDeviceKey(key.privateKey, challenge);
  return apiFetch<{
    success: boolean;
    user: { id: string; did: string; display_name: string };
    session_id: string;
  }>('/api/v1/journey-device/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      did: key.did,
      challenge,
      signature,
    }),
  });
}

export function canonicalBridgeHandoffClaimMessage(token: string): string {
  return `neos:bridge-handoff-claim:${token.trim()}`;
}

/** Compute RFC 7638 SHA-256 JWK thumbprint (base64url, unpadded) for a P-256 public CryptoKey. */
export async function getDeviceKeyThumbprint(publicKey: CryptoKey): Promise<string> {
  const jwk = await crypto.subtle.exportKey('jwk', publicKey);
  if (jwk.kty !== 'EC' || jwk.crv !== 'P-256' || !jwk.x || !jwk.y) {
    throw new Error('Expected a P-256 EC public key.');
  }
  const canonical = JSON.stringify({ crv: 'P-256', kty: 'EC', x: jwk.x, y: jwk.y });
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical));
  const bytes = new Uint8Array(digest);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

/** Sign a key-bound Bridge onboarding handoff claim using the stored browser P-256 device key, if present. */
export async function signBridgeHandoffClaim(
  token: string,
): Promise<{ key_did: string; key_proof_signature: string } | null> {
  let key: StoredDeviceKey | null = null;
  try {
    key = await readStoredKey();
  } catch {
    return null;
  }
  if (!key) return null;
  const message = canonicalBridgeHandoffClaimMessage(token);
  const key_proof_signature = await signWithDeviceKey(key.privateKey, message);
  return { key_did: key.did, key_proof_signature };
}
