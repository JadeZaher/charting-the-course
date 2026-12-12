import { useSyncExternalStore } from 'react';

// Per-user, per-browser opt-in for WebMCP tools. Default off; stored in localStorage keyed by user id.
const KEY_PREFIX = 'neos.webmcp.enabled.';
const CHANGE_EVENT = 'neos:webmcp-preference';

type PreferenceStorage = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStorage(): PreferenceStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function readWebMcpEnabled(userId: string | undefined, storage: PreferenceStorage | null = defaultStorage()): boolean {
  if (!userId || !storage) return false;
  try {
    return storage.getItem(KEY_PREFIX + userId) === '1';
  } catch {
    return false;
  }
}

/** Returns false when the preference could not be persisted. */
export function writeWebMcpEnabled(userId: string, enabled: boolean, storage: PreferenceStorage | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(KEY_PREFIX + userId, enabled ? '1' : '0');
  } catch {
    return false;
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CHANGE_EVENT));
  return true;
}

/** WebMCP tools register only for a signed-in, consented user who opted in. */
export function shouldRegisterWebMcp(input: {
  isAuthenticated: boolean;
  userId: string | undefined;
  enabled: boolean;
  heldAtGate: boolean;
}): boolean {
  return input.isAuthenticated && !!input.userId && input.enabled && !input.heldAtGate;
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

export function useWebMcpEnabled(userId: string | undefined): [boolean, (enabled: boolean) => boolean] {
  const enabled = useSyncExternalStore(
    subscribe,
    () => readWebMcpEnabled(userId),
    () => false,
  );
  return [enabled, (next) => !!userId && writeWebMcpEnabled(userId, next)];
}
