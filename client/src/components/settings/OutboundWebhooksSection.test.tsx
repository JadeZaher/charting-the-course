import '../../test-dom';
import React from 'react';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { OutboundWebhooksSection } from './OutboundWebhooksSection';

// tsx compiles JSX in classic mode under node --test; expose React globally for UI primitives without touching shared files.
if (!('React' in globalThis)) {
  (globalThis as Record<string, unknown>).React = React;
}

test('OutboundWebhooksSection creates endpoint, reveals signing secret once, and deletes cleanly', async () => {
  const originalFetch = globalThis.fetch;
  const originalSetTimeout = globalThis.setTimeout;
  const scheduledTimers = new Set<ReturnType<typeof setTimeout>>();
  globalThis.setTimeout = ((...args: Parameters<typeof setTimeout>) => {
    const handle = originalSetTimeout(...args);
    if (typeof handle === 'object' && handle !== null && 'unref' in handle) {
      (handle as NodeJS.Timeout).unref();
    }
    scheduledTimers.add(handle);
    return handle;
  }) as typeof setTimeout;
  let storedHooks: Array<{
    id: string;
    owner_user_id: string;
    scope: 'personal' | 'ecosystem';
    ecosystem_id: string | null;
    name: string;
    target_url: string;
    secret_prefix: string;
    event_types: string[];
    active: boolean;
    last_delivered_at: string | null;
    last_failed_at: string | null;
    created_at: string | null;
    updated_at: string | null;
  }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    const method = (init?.method ?? 'GET').toUpperCase();

    if (url.endsWith('/api/v1/webhooks/') && method === 'GET') {
      return new Response(
        JSON.stringify({
          webhooks_supported: true,
          event_catalog: ['notification.created', 'automation.triggered'],
          webhooks: storedHooks,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (url.endsWith('/api/v1/webhooks/') && method === 'POST') {
      const body = JSON.parse(String(init?.body ?? '{}'));
      const created = {
        id: 'wh-1',
        owner_user_id: 'u-1',
        scope: body.scope ?? 'personal',
        ecosystem_id: body.ecosystem_id ?? null,
        name: body.name,
        target_url: body.target_url,
        secret_prefix: 'whsec_test12',
        event_types: body.event_types,
        active: true,
        last_delivered_at: null,
        last_failed_at: null,
        created_at: '2026-12-11T15:00:00Z',
        updated_at: '2026-12-11T15:00:00Z',
      };
      storedHooks = [created];
      return new Response(
        JSON.stringify({ webhook: created, signing_secret: 'whsec_test1234567890_secret' }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (url.endsWith('/api/v1/webhooks/wh-1') && method === 'DELETE') {
      storedHooks = [];
      return new Response(JSON.stringify({ deleted: true, id: 'wh-1' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 });
  }) as typeof fetch;

  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { gcTime: 0 },
    },
  });

  try {
    render(
      <QueryClientProvider client={queryClient}>
        <OutboundWebhooksSection activeEcosystemId="eco-1" isSteward={false} />
      </QueryClientProvider>,
    );

    await screen.findByText('No outbound webhook endpoints yet.');

    await userEvent.type(screen.getByLabelText('Name *'), 'Automation Sink');
    await userEvent.type(screen.getByLabelText('HTTPS URL *'), 'https://hooks.example.com/neos');
    await userEvent.click(screen.getByTestId('button-create-webhook'));

    await screen.findByText('whsec_test1234567890_secret');
    await screen.findByText('Automation Sink');

    await userEvent.click(screen.getByRole('button', { name: 'Delete webhook Automation Sink' }));
    await screen.findByText('Delete webhook Automation Sink?');
    await userEvent.click(screen.getByRole('button', { name: 'Delete endpoint' }));

    await waitFor(() => {
      assert.equal(screen.queryByText('whsec_test1234567890_secret'), null);
      assert.equal(screen.queryByText('Automation Sink'), null);
    });
  } finally {
    cleanup();
    queryClient.clear();
    for (const handle of scheduledTimers) {
      clearTimeout(handle);
    }
    globalThis.setTimeout = originalSetTimeout;
    globalThis.fetch = originalFetch;
  }
});
