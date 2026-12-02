// @vitest-environment happy-dom
// Where agents stand follows the backend's frames without a read of every agent's state per frame: a burst costs one
// read at once and one when the gap is over, however many views follow it, and it's read again on a slow timer and
// when the page comes back into view, so a frame the stream lost can't leave a state wrong for long.
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { createWorkLive } from '@/sdk/live';
import { followReads } from '@/sdk/useV1';
import { WorkProviders } from './fixtures/providers';
import { fakeWork, id } from './fixtures/workAgents';
import { STATES_GAP_MS, STATES_RECONCILE_MS, useAgentFrames, useAgentStates } from './reads';

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

function Follows() {
    useAgentFrames();
    useAgentStates(null);
    return null;
}

/** Two views following the frames over the fake /v1, its client followed by the change stream (so no view reads again
 *  of its own accord on focus); `reads()` counts the reads of where agents stand. */
async function mount() {
    const fake = fakeWork();
    followReads(fake.client, true);
    const live = createWorkLive();
    const view = render(
        <WorkProviders client={fake.client} live={live}>
            <Follows />
            <Follows />
        </WorkProviders>
    );
    const reads = () => fake.requests.filter((r) => r.method === 'GET' && r.path === '/v1/agents/states').length;
    await waitFor(() => expect(reads()).toBe(1));
    return { live, view, reads };
}

const pause = (ms: number) => act(() => new Promise<void>((done) => setTimeout(done, ms)));

it('frames coming through a gap read where agents stand once at once and once when the gap is over', async () => {
    const { live, reads } = await mount();
    // A working agent's steps, a tenth of the gap apart, and its coding agent's turn.
    for (const change of ['turn', 'step', 'step', 'step', 'step'] as const) {
        act(() => live.deliver('platform:agent', { agent_id: id(1), change }));
        await pause(STATES_GAP_MS / 10);
    }
    act(() => live.deliver('platform:coding_agent', { agent_id: id(1), change: 'turn' }));
    expect(reads()).toBe(2);
    await waitFor(() => expect(reads()).toBe(3), { timeout: STATES_GAP_MS * 2 });
    await pause(200);
    expect(reads()).toBe(3);
});

it('reads them again on a slow timer while shown, and when the page comes back into view', async () => {
    const timers = vi.spyOn(window, 'setInterval');
    const { reads } = await mount();
    const reconcile = timers.mock.calls.filter(([, ms]) => ms === STATES_RECONCILE_MS);
    expect(reconcile).toHaveLength(1);
    act(() => (reconcile[0][0] as () => void)());
    await waitFor(() => expect(reads()).toBe(2));

    await pause(STATES_GAP_MS);
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    await waitFor(() => expect(reads()).toBe(3));
});

it('stops its timer once no view follows the frames', async () => {
    const cleared = vi.spyOn(window, 'clearInterval');
    const timers = vi.spyOn(window, 'setInterval');
    const { view } = await mount();
    const timer = timers.mock.results[timers.mock.calls.findIndex(([, ms]) => ms === STATES_RECONCILE_MS)].value;
    view.unmount();
    expect(cleared).toHaveBeenCalledWith(timer);
});
