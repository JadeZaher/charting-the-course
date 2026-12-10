import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const worker = readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8');
function harness() {
  const handlers: Record<string, (event: any) => void> = {};
  const shown: { title: string; options: any }[] = [];
  const opened: string[] = [];
  const origin = 'https://neos.example';
  const self = {
    location: { origin }, addEventListener: (name: string, handler: (event: any) => void) => { handlers[name] = handler; },
    registration: { showNotification: async (title: string, options: any) => { shown.push({ title, options }); } },
    clients: { matchAll: async () => [], openWindow: async (url: string) => { opened.push(url); }, claim: async () => {} },
    skipWaiting: async () => {},
  };
  runInNewContext(worker, { self, URL });
  return { handlers, shown, opened };
}
test('push previews never expose incoming private body or title', async () => {
  const h = harness();
  let completed: Promise<unknown> = Promise.resolve();
  h.handlers.push({ data: { json: () => ({ title: 'Private conversation', body: 'Secret message', url: '/updates' }) }, waitUntil: (promise: Promise<unknown>) => { completed = promise; } });
  await completed;
  assert.equal(h.shown[0].title, 'NEOS update');
  assert.equal(h.shown[0].options.body, 'There is a new update in your communities.');
  assert.equal(h.shown[0].options.icon, '/favicon.svg');
});
test('notification clicks reject external and normalized protocol-relative targets', async () => {
  for (const url of [
    'https://evil.example',
    '//evil.example',
    '/.//evil.example',
    '/..//evil.example',
    '/a/../..//evil.example',
    '/./\\evil.example',
    '/\\evil.example',
    'javascript:alert(1)',
    '/\t/evil.example',
    '/foo\nbar',
    '',
    null,
  ]) {
    const h = harness();
    let completed: Promise<unknown> = Promise.resolve();
    h.handlers.notificationclick({ notification: { data: { url }, close() {} }, waitUntil: (promise: Promise<unknown>) => { completed = promise; } });
    await completed;
    assert.equal(h.opened[0], 'https://neos.example/updates');
  }
});
test('notification clicks retain safe internal deep links', async () => {
  const h = harness();
  let completed: Promise<unknown> = Promise.resolve();
  h.handlers.notificationclick({ notification: { data: { url: '/proposals/one?from=update' }, close() {} }, waitUntil: (promise: Promise<unknown>) => { completed = promise; } });
  await completed;
  assert.equal(h.opened[0], 'https://neos.example/proposals/one?from=update');
});
test('notification click falls back to openWindow when client.navigate or focus rejects', async () => {
  for (const client of [
    {
      url: 'https://neos.example/updates',
      navigate: async () => { throw new Error('unloading'); },
    },
    {
      url: 'https://neos.example/updates',
      navigate: async () => ({
        focus: async () => { throw new Error('focus rejected'); },
      }),
    },
  ]) {
    const handlers: Record<string, (event: any) => void> = {};
    const opened: string[] = [];
    const origin = 'https://neos.example';
    const self = {
      location: { origin },
      addEventListener: (name: string, handler: (event: any) => void) => { handlers[name] = handler; },
      registration: { showNotification: async () => {} },
      clients: {
        matchAll: async () => [client],
        openWindow: async (url: string) => { opened.push(url); },
        claim: async () => {},
      },
      skipWaiting: async () => {},
    };
    runInNewContext(worker, { self, URL });
    let completed: Promise<unknown> = Promise.resolve();
    handlers.notificationclick({
      notification: { data: { url: '/proposals/two' }, close() {} },
      waitUntil: (promise: Promise<unknown>) => { completed = promise; },
    });
    await completed;
    assert.deepEqual(opened, ['https://neos.example/proposals/two']);
  }
});
test('service worker is push-only and manifest, web-push, and nginx headers stay aligned', () => {
  assert.equal(/addEventListener\(\s*['"]fetch['"]/.test(worker), false);

  const publicDir = new URL('../../public/', import.meta.url);
  const manifest = JSON.parse(readFileSync(new URL('manifest.json', publicDir), 'utf8'));
  assert.equal(manifest.short_name, 'NEOS');
  assert.equal(manifest.display, 'standalone');
  for (const icon of manifest.icons) {
    const rel = String(icon.src).replace(/^\//, '');
    assert.equal(existsSync(new URL(rel, publicDir)), true);
  }

  const webPushSource = readFileSync(new URL('./web-push.ts', import.meta.url), 'utf8');
  assert.match(webPushSource, /updateViaCache:\s*['"]none['"]/);

  const nginxSource = readFileSync(new URL('../../../nginx.conf', import.meta.url), 'utf8');
  assert.match(nginxSource, /location = \/sw\.js/);
  assert.match(nginxSource, /no-store/);
  assert.match(nginxSource, /Service-Worker-Allowed/);
  assert.match(nginxSource, /nosniff/);
  assert.match(nginxSource, /location = \/manifest\.json/);
  assert.match(nginxSource, /location = \/manifest\.webmanifest/);
  assert.match(nginxSource, /application\/manifest\+json/);
});
