// @vitest-environment happy-dom
// The card for an agent the coordinator made reads it again every few seconds while its turn settles, but only while
// the page is in view: hidden, it asks nothing, and reads at once when looked at again. Settled, it reads again on the
// frames that say what it shows moved, never on a channel's messages.
import { act, cleanup, renderHook } from '@testing-library/react';
import { DEFAULT_BASE_URL, NoClick } from 'noclick';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClientProvider } from '@/sdk/client';
import { createWorkLive, WorkLiveContext } from '@/sdk/live';
import { FOLLOW_READ_MS, useAgentCard } from './useTeamCards';

let reads = 0;
const client = new NoClick({
    apiKey: 'a-fixture-holds-no-key',
    baseUrl: DEFAULT_BASE_URL,
    maxRetries: 0,
    fetch: async (input) => {
        const path = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url).pathname;
        if (path === '/v1/agents/a1') return Response.json({ object: 'agent', id: 'a1', name: 'Ana' });
        // One per read of the card.
        if (path === '/v1/agents/a1/triggers') reads += 1;
        return Response.json({ object: 'list', data: [], has_more: false });
    },
});
const live = createWorkLive();
const wrapper = ({ children }: { children: ReactNode }) => (
    <ClientProvider client={client}>
        <WorkLiveContext.Provider value={live}>{children}</WorkLiveContext.Provider>
    </ClientProvider>
);
const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

function show(state: 'visible' | 'hidden') {
    Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(() => {
    vi.useFakeTimers();
    show('visible');
    reads = 0;
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

describe('useAgentCard while its turn settles', () => {
    it('reads again every few seconds in view, nothing while hidden, and at once when looked at again', async () => {
        renderHook(() => useAgentCard('a1', true), { wrapper });
        await wait(0);
        expect(reads).toBe(1);
        await wait(2 * FOLLOW_READ_MS);
        expect(reads).toBe(3);
        show('hidden');
        await wait(10 * FOLLOW_READ_MS);
        expect(reads).toBe(3);
        show('visible');
        await wait(0);
        expect(reads).toBe(4);
    });

    it('settled, reads only on the frames that say what it shows moved', async () => {
        renderHook(() => useAgentCard('a1', false), { wrapper });
        await wait(10 * FOLLOW_READ_MS);
        expect(reads).toBe(1);
        const after = async (deliver: () => void) => {
            await act(async () => deliver());
            await wait(0);
            return reads;
        };
        // A channel's messages, another agent's change or trigger, its own turn: nothing it shows.
        expect(await after(() => live.deliver('platform:channel', { kind: 'message', channel_id: 'c1' }))).toBe(1);
        expect(await after(() => live.deliver('platform:channel', { kind: 'thread', channel_id: 'c1', thread_id: 'm1' }))).toBe(1);
        expect(await after(() => live.deliver('platform:agent', { agent_id: 'a2', change: 'definition' }))).toBe(1);
        expect(await after(() => live.deliver('platform:agent', { agent_id: 'a1', change: 'turn' }))).toBe(1);
        expect(await after(() => live.deliver('platform:resource', { kind: 'trigger', id: 't9', status: 'live', parent_id: 'a2' }))).toBe(1);
        // A channel's members, settings or schedules, a workspace, the agent itself, one of its triggers.
        expect(await after(() => live.deliver('platform:channel', { kind: 'channel', channel_id: 'c1' }))).toBe(2);
        expect(await after(() => live.deliver('platform:channel', { kind: 'workspace', workspace_id: 'w1' }))).toBe(3);
        expect(await after(() => live.deliver('platform:agent', { agent_id: 'a1', change: 'definition' }))).toBe(4);
        expect(await after(() => live.deliver('platform:resource', { kind: 'trigger', id: 't1', status: null, parent_id: 'a1' }))).toBe(5);
    });
});
