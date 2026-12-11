import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildNeosWebMcpTools,
  NEOS_WEBMCP_TOOL_NAMES,
  registerNeosWebMcpTools,
  type WebMcpToolDefinition,
} from './webmcp';
import { describeAutomationRule } from './calendar';

test('buildNeosWebMcpTools exposes expected names and clamps inputs cleanly', async () => {
  const calls: string[] = [];
  const fakeFetch = async <T>(path: string): Promise<T> => {
    calls.push(path);
    return {} as T;
  };

  const tools = buildNeosWebMcpTools(fakeFetch);
  assert.deepEqual(
    tools.map((t) => t.name),
    [...NEOS_WEBMCP_TOOL_NAMES],
  );

  const feed = tools.find((t) => t.name === 'neos_crawl_feed')!;
  await feed.execute({ ecosystem_id: 'not-a-uuid', limit: 999 });
  assert.equal(calls[0], '/api/v1/engagement/activity?limit=50');

  const validEco = '11111111-2222-3333-4444-555555555555';
  await feed.execute({ ecosystem_id: validEco, limit: 0 });
  assert.equal(calls[1], `/api/v1/engagement/activity?ecosystem_id=${validEco}&limit=1`);

  const inbox = tools.find((t) => t.name === 'neos_list_notifications')!;
  await inbox.execute({ unread_only: true, limit: 15 });
  assert.equal(calls[2], '/api/v1/engagement/inbox?unread=true&limit=15');

  const webhooks = tools.find((t) => t.name === 'neos_list_webhooks')!;
  await webhooks.execute({});
  assert.equal(calls[3], '/api/v1/webhooks/');
});

test('registerNeosWebMcpTools registers and unregisters tools on cleanup, and no-ops when unsupported', () => {
  const noopCleanup = registerNeosWebMcpTools(null);
  assert.doesNotThrow(() => noopCleanup());

  const registered: WebMcpToolDefinition[] = [];
  const unregistered: string[] = [];
  const cleanup = registerNeosWebMcpTools({
    registerTool: (tool) => registered.push(tool),
    unregisterTool: (name) => unregistered.push(name),
  });

  assert.equal(registered.length, NEOS_WEBMCP_TOOL_NAMES.length);
  cleanup();
  assert.deepEqual(unregistered, [...NEOS_WEBMCP_TOOL_NAMES]);
});

test('describeAutomationRule renders outbound_webhook label', () => {
  const label = describeAutomationRule({
    trigger_type: 'proposal_entered_consent',
    action_type: 'outbound_webhook',
    trigger_config: { lead_minutes: 1440 },
  });
  assert.equal(label, 'When a proposal is in Consent -> send outbound webhook');
});
