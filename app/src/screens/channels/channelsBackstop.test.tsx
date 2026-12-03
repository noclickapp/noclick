// @vitest-environment happy-dom
// The channels' backstop: the lists and the open channel are read again on its timer while the page is shown, every
// minute by default and as slowly as the page asks (Work: five minutes while the change stream follows its client).
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ChannelsTransport } from './transport';
import { CHANNELS_BACKSTOP_MS, CHANNELS_RECONCILE_MS, useChannels } from './useChannels';

afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

function transport() {
    const workspaces = vi.fn(async () => []);
    const t = {
        workspaces,
        channels: vi.fn(async () => []),
        agents: vi.fn(async () => []),
        subscribe: () => () => {},
    } as unknown as ChannelsTransport;
    return { t, workspaces };
}

describe('the channels backstop', () => {
    it.each([
        ['by default', undefined, CHANNELS_BACKSTOP_MS],
        ['as slowly as asked', CHANNELS_RECONCILE_MS, CHANNELS_RECONCILE_MS],
    ])('reads the lists again on its timer, %s', async (_, asked, every) => {
        vi.useFakeTimers({ shouldAdvanceTime: true });
        const { t, workspaces } = transport();
        renderHook(() => useChannels(t, null, asked));
        await waitFor(() => expect(workspaces).toHaveBeenCalledTimes(1));

        await vi.advanceTimersByTimeAsync(every - 1000);
        expect(workspaces).toHaveBeenCalledTimes(1);
        await vi.advanceTimersByTimeAsync(1000);
        await waitFor(() => expect(workspaces).toHaveBeenCalledTimes(2));
    });
});
