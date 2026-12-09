// The MCP clients the app shows steps for (MCP_CLIENTS) and the ones the CLI's `noclick mcp` sets NoClick up in
// (sdk/python/noclick/_cli/spec/mcp_clients.json, both CLIs' table) are one list: each client the table lists is here
// by the same key and name, but those it marks `catalog: false` (the app's Others covers them), and nothing is here
// that the table doesn't know.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MCP_CLIENTS } from './mcpQuickSteps';

interface TableClient {
    key: string;
    label: string;
    catalog?: boolean;
}

const table = JSON.parse(
    readFileSync(new URL('../../../sdk/python/noclick/_cli/spec/mcp_clients.json', import.meta.url), 'utf8')
) as { clients: TableClient[] };

describe('MCP clients', () => {
    it('are the ones the CLI sets up, by the same key and name', () => {
        const app = MCP_CLIENTS.filter((c) => c.key !== 'other').map((c) => [c.key, c.label] as const);
        const cli = table.clients.filter((c) => c.catalog !== false).map((c) => [c.key, c.label] as const);
        expect(new Map(app)).toEqual(new Map(cli));
    });
});
