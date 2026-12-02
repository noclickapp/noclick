// @vitest-environment happy-dom
// A build's card reads its automation's graph once, and while the build goes on again on each of its `workflow`
// changes (every graph write tells one) or a reset: never on a timer.
import { act, cleanup, renderHook } from '@testing-library/react';
import { DEFAULT_BASE_URL, NoClick } from 'noclick';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClientProvider } from '@/sdk/client';
import { createWorkLive, WorkLiveContext, type WorkLive } from '@/sdk/live';
import { useBuiltWorkflow } from './useBuiltWorkflow';

let reads = 0;
let live: WorkLive;
const client = new NoClick({
    apiKey: 'a-fixture-holds-no-key',
    baseUrl: DEFAULT_BASE_URL,
    maxRetries: 0,
    fetch: async (input) => {
        const path = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url).pathname;
        if (path !== '/v1/workflows/wf/graph') return Response.json({ error: { type: 'not_found', message: path } }, { status: 404 });
        reads += 1;
        return Response.json({ object: 'workflow_graph', workflow_id: 'wf', version: reads, graph: { nodes: [], edges: [] } });
    },
});
const wrapper = ({ children }: { children: ReactNode }) => (
    <ClientProvider client={client}>
        <WorkLiveContext.Provider value={live}>{children}</WorkLiveContext.Provider>
    </ClientProvider>
);
const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const written = (id: string) => act(async () => live.deliver('platform:resource', { kind: 'workflow', id, status: 'active', parent_id: null, version: 2 }));

beforeEach(() => {
    vi.useFakeTimers();
    reads = 0;
    live = createWorkLive();
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

describe('useBuiltWorkflow', () => {
    it('while the build goes on, reads again on its workflow’s change and on a reset, never on a timer', async () => {
        const { result } = renderHook(() => useBuiltWorkflow('wf', true), { wrapper });
        await wait(0);
        expect(reads).toBe(1);
        expect(result.current.graph).not.toBeNull();
        await wait(60_000);
        expect(reads).toBe(1);
        await written('wf');
        await wait(0);
        expect(reads).toBe(2);
        await written('another');
        await wait(0);
        expect(reads).toBe(2);
        await act(async () => live.deliver('reset', { why: 'stream' }));
        await wait(0);
        expect(reads).toBe(3);
    });

    it('once the build is done, reads once more and then follows nothing', async () => {
        const { rerender } = renderHook(({ follow }) => useBuiltWorkflow('wf', follow), { wrapper, initialProps: { follow: true } });
        await wait(0);
        rerender({ follow: false });
        await wait(0);
        expect(reads).toBe(2);
        await written('wf');
        await wait(0);
        expect(reads).toBe(2);
    });
});
