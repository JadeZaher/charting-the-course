import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const nginx = readFileSync(path.join(root, 'nginx.conf'), 'utf8');
const dockerfile = readFileSync(path.join(root, 'Dockerfile'), 'utf8');

function blockAfter(source: string, marker: string): string {
  const start = source.indexOf(marker);
  assert.ok(start >= 0, marker);
  const rest = source.slice(start);
  const end = rest.search(/\r?\n    \}/);
  assert.ok(end > 0, marker);
  return rest.slice(0, end);
}

test('production nginx proxies /api and the messaging socket to the NEOS API', () => {
  const api = blockAfter(nginx, 'location ^~ /api/');
  const ws = blockAfter(nginx, 'location ^~ /messaging/ws');
  const mcp = blockAfter(nginx, 'location ^~ /mcp');
  for (const block of [api, ws, mcp]) {
    assert.match(block, /proxy_pass \$\{BACKEND_URL\};/);
    assert.match(block, /proxy_set_header Host \$\{BACKEND_HOST\};/);
    assert.match(block, /proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;/);
    assert.match(block, /proxy_set_header X-Forwarded-Proto \$neos_forwarded_proto;/);
    assert.match(block, /proxy_set_header X-Forwarded-Host \$neos_forwarded_host;/);
    assert.match(block, /proxy_ssl_server_name on;/);
    for (const header of [
      'Strict-Transport-Security',
      'X-Content-Type-Options',
      'X-Frame-Options',
      'Content-Security-Policy',
      'Referrer-Policy',
    ]) {
      assert.match(block, new RegExp(`proxy_hide_header ${header};`), `missing proxy_hide_header ${header}`);
    }
  }
  assert.match(ws, /proxy_http_version 1\.1;/);
  assert.match(ws, /proxy_set_header Upgrade \$http_upgrade;/);
  assert.match(ws, /proxy_set_header Connection "upgrade";/);
  assert.match(ws, /proxy_buffering off;/);
  assert.equal(api.includes('proxy_buffering'), false);
  assert.match(nginx, /map \$http_x_forwarded_proto \$neos_forwarded_proto/);
  assert.equal(nginx.includes('proxy_cookie_domain'), false);
});

test('contact and llms.txt are files, not the signed-in shell', () => {
  assert.match(nginx, /location = \/contact \{ try_files \/contact\/index\.html =404; \}/);
  const llms = blockAfter(nginx, 'location = /llms.txt');
  assert.match(llms, /default_type text\/plain;/);
  assert.match(llms, /try_files \/llms\.txt =404;/);
  assert.equal(llms.includes('index.html'), false);
});

test('the image defaults the upstream and lets an env var override it', () => {
  assert.match(dockerfile, /ENV BACKEND_URL=https:\/\/neos-operating-system-production\.up\.railway\.app\r?\n/);
  assert.match(dockerfile, /ENV BACKEND_HOST=neos-operating-system-production\.up\.railway\.app\r?\n/);
  assert.match(dockerfile, /envsubst '\\\$PORT \\\$BACKEND_URL \\\$BACKEND_HOST'/);
  assert.equal(dockerfile.includes('ENV BACKEND_URL=https://neos-operating-system-production.up.railway.app/'), false);
});

test('nginx sets all 6 security headers at server level and preserves them in PWA locations with custom add_header', () => {
  const hstsMatch = nginx.match(
    /map \$neos_forwarded_proto \$neos_hsts \{\r?\n\s+([^\s]+)\s+"max-age=31536000; includeSubDomains";\r?\n\s+default\s+"";\r?\n\}/,
  );
  assert.ok(hstsMatch, 'missing map $neos_forwarded_proto $neos_hsts');
  const hstsKey = hstsMatch[1];
  assert.equal(hstsKey, '~*^https(\\s*,|$)');
  const hstsRegex = new RegExp(hstsKey.slice(2), 'i');
  assert.equal(hstsRegex.test('https'), true);
  assert.equal(hstsRegex.test('HTTPS'), true);
  assert.equal(hstsRegex.test('https, http'), true);
  assert.equal(hstsRegex.test('http, https'), false);
  assert.equal(hstsRegex.test('http'), false);
  const serverStart = nginx.indexOf('index index.html;');
  const firstLocation = nginx.indexOf('location ^~ /api/');
  assert.ok(serverStart >= 0 && firstLocation > serverStart);
  const serverTop = nginx.slice(serverStart, firstLocation);
  const blocks = [
    ['server', serverTop],
    ['sw.js', blockAfter(nginx, 'location = /sw.js')],
    ['manifest.json', blockAfter(nginx, 'location = /manifest.json')],
    ['manifest.webmanifest', blockAfter(nginx, 'location = /manifest.webmanifest')],
  ] as const;

  const expectedDirectives = [
    /add_header Strict-Transport-Security \$neos_hsts always;/,
    /add_header X-Content-Type-Options "nosniff" always;/,
    /add_header X-Frame-Options "DENY" always;/,
    /add_header Content-Security-Policy "frame-ancestors 'none'" always;/,
    /add_header Referrer-Policy "strict-origin-when-cross-origin" always;/,
    /add_header Permissions-Policy "camera=\(\), microphone=\(\), geolocation=\(\), payment=\(\), usb=\(\)" always;/,
  ];
  for (const [name, block] of blocks) {
    for (const pattern of expectedDirectives) {
      assert.match(block, pattern, `${name} missing ${pattern}`);
    }
    const nosniffMatches = block.match(/add_header X-Content-Type-Options\b/g) ?? [];
    assert.equal(nosniffMatches.length, 1, `${name} should emit X-Content-Type-Options once`);
  }
});
