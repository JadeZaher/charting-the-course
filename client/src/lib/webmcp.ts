import { apiFetch } from '@/lib/api-client';

export interface WebMcpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  execute: (args: Record<string, unknown>) => Promise<unknown>;
}

export interface BrowserModelContext {
  registerTool?: (tool: WebMcpToolDefinition) => void;
  unregisterTool?: (name: string) => void;
}

export function getBrowserModelContext(): BrowserModelContext | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & { modelContext?: BrowserModelContext };
  const ctx = nav.modelContext;
  if (!ctx || typeof ctx.registerTool !== 'function' || typeof ctx.unregisterTool !== 'function') return null;
  return ctx;
}

export function isWebMcpSupported(): boolean {
  return getBrowserModelContext() !== null;
}

function clampLimit(raw: unknown, fallback = 20): number {
  const num = typeof raw === 'number' && Number.isFinite(raw) ? Math.floor(raw) : fallback;
  return Math.max(1, Math.min(num, 50));
}

function optionalUuid(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed)
    ? trimmed
    : undefined;
}

export const NEOS_WEBMCP_TOOL_NAMES = [
  'neos_list_ecosystems',
  'neos_crawl_feed',
  'neos_list_notifications',
  'neos_list_calendar',
  'neos_list_automations',
  'neos_list_webhooks',
] as const;

export function buildNeosWebMcpTools(
  fetchImpl: typeof apiFetch = apiFetch,
): WebMcpToolDefinition[] {
  return [
    {
      name: 'neos_list_ecosystems',
      description: 'List NEOS ecosystems accessible to the signed-in member.',
      inputSchema: { type: 'object', properties: {} },
      execute: () => fetchImpl('/api/v1/ecosystems'),
    },
    {
      name: 'neos_crawl_feed',
      description: 'Read recent governance activity and community feed items for the signed-in member.',
      inputSchema: {
        type: 'object',
        properties: {
          ecosystem_id: { type: 'string' },
          limit: { type: 'integer', minimum: 1, maximum: 50 },
        },
      },
      execute: (args) => {
        const params = new URLSearchParams();
        const ecoId = optionalUuid(args?.ecosystem_id);
        if (ecoId) params.set('ecosystem_id', ecoId);
        params.set('limit', String(clampLimit(args?.limit, 20)));
        return fetchImpl(`/api/v1/engagement/activity?${params.toString()}`);
      },
    },
    {
      name: 'neos_list_notifications',
      description: 'List inbox notifications and unread count for the signed-in member.',
      inputSchema: {
        type: 'object',
        properties: {
          unread_only: { type: 'boolean' },
          limit: { type: 'integer', minimum: 1, maximum: 50 },
        },
      },
      execute: (args) => {
        const params = new URLSearchParams();
        if (args?.unread_only === true) params.set('unread', 'true');
        params.set('limit', String(clampLimit(args?.limit, 20)));
        return fetchImpl(`/api/v1/engagement/inbox?${params.toString()}`);
      },
    },
    {
      name: 'neos_list_calendar',
      description: 'List upcoming governance calendar events and consent deadlines.',
      inputSchema: {
        type: 'object',
        properties: {
          ecosystem_id: { type: 'string' },
        },
      },
      execute: (args) => {
        const params = new URLSearchParams();
        const ecoId = optionalUuid(args?.ecosystem_id);
        if (ecoId) params.set('ecosystem_id', ecoId);
        const q = params.toString();
        return fetchImpl(`/api/v1/calendar/items${q ? `?${q}` : ''}`);
      },
    },
    {
      name: 'neos_list_automations',
      description: 'List personal and steward-owned automation rules for the signed-in member.',
      inputSchema: { type: 'object', properties: {} },
      execute: () => fetchImpl('/api/v1/automations/'),
    },
    {
      name: 'neos_list_webhooks',
      description: 'List configured outbound webhook endpoints (secrets omitted).',
      inputSchema: { type: 'object', properties: {} },
      execute: () => fetchImpl('/api/v1/webhooks/'),
    },
  ];
}

export function registerNeosWebMcpTools(
  modelContext: BrowserModelContext | null = getBrowserModelContext(),
  fetchImpl: typeof apiFetch = apiFetch,
): () => void {
  if (!modelContext || typeof modelContext.registerTool !== 'function') {
    return () => {};
  }
  const tools = buildNeosWebMcpTools(fetchImpl);
  const registeredNames: string[] = [];
  for (const tool of tools) {
    try {
      modelContext.registerTool(tool);
      registeredNames.push(tool.name);
    } catch {
      // Ignore partial or strict browser WebMCP registration failures.
    }
  }
  return () => {
    if (typeof modelContext.unregisterTool !== 'function') return;
    for (const toolName of registeredNames) {
      try {
        modelContext.unregisterTool(toolName);
      } catch {
        // Ignore teardown errors if the browser already cleared tools.
      }
    }
  };
}
