// @vitest-environment happy-dom
// Where agents stand follows the backend's frames without a read of every agent's state per frame: a frame carrying an
// agent's state patches that agent's row, and the rest cost one read at once and one when the gap is over, however
// many views follow them; it's read again on a slow timer and when the page comes back into view, so a frame the
// stream lost can't leave a state wrong for long.
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { createWorkLive } from '@/sdk/live';
import { followReads, peekV1 } from '@/sdk/useV1';
import { WorkProviders } from './fixtures/providers';
import { fakeWork, id } from './fixtures/workAgents';
import { STATES_GAP_MS, STATES_RECONCILE_MS, statesKey, useAgentFrames, useAgentStates } from './reads';
import type { AgentState } from './states';

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

function Follows() {
    useAgentFrames();
    useAgentStates(null);
    return null;
}

/** What the first agent's row says it runs now. */
function Line() {
    return <output>{useAgentStates(null).data?.find((s) => s.agentId === id(1))?.now?.line}</output>;
}

/** Two views following the frames over the fake /v1, its client followed by the change stream (so no view reads again
 *  of its own accord on focus); `reads()` counts the reads of where agents stand. A read of them waits on `held`. */
async function mount() {
    const held: { until?: Promise<void> } = {};
    const fake = fakeWork({ answerAfter: (_method, path) => (path === '/v1/agents/states' ? held.until : undefined) });
    followReads(fake.client, true);
    const live = createWorkLive();
    const view = render(
        <WorkProviders client={fake.client} live={live}>
            <Follows />
            <Follows />
            <Line />
        </WorkProviders>
    );
    const reads = () => fake.requests.filter((r) => r.method === 'GET' && r.path === '/v1/agents/states').length;
    await waitFor(() => expect(reads()).toBe(1));
    const line = () => view.container.querySelector('output')?.textContent;
    await waitFor(() => expect(line()).toBe('bash: pytest tests/test_retries.py'));
    /** The first agent's row as read, running `running` now. */
    const moved = (running: string): AgentState => {
        const row = peekV1<AgentState[]>(fake.client, statesKey(null))!.find((s) => s.agentId === id(1))!;
        return { ...row, now: { ...row.now!, line: running } };
    };
    return { live, view, reads, line, moved, held };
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

it("a frame carrying an agent's state patches its row, and reads nothing", async () => {
    const { live, reads, line, moved } = await mount();
    act(() => live.deliver('platform:agent', { agent_id: id(1), change: 'step', state: moved('bash: pytest -k retries') }));
    expect(line()).toBe('bash: pytest -k retries');
    // One the list doesn't hold changes nothing in it.
    act(() => live.deliver('platform:agent', { agent_id: id(9), change: 'turn', state: { ...moved('x'), agentId: id(9) } }));
    await pause(STATES_GAP_MS / 4);
    expect([reads(), line()]).toEqual([1, 'bash: pytest -k retries']);
});

it("a read under way when an agent's state comes lands with that state", async () => {
    const { live, reads, line, moved, held } = await mount();
    let release = () => undefined as void;
    held.until = new Promise<void>((done) => (release = done));
    act(() => live.deliver('platform:agent', { agent_id: id(2), change: 'turn' }));
    await waitFor(() => expect(reads()).toBe(2));
    act(() => live.deliver('platform:agent', { agent_id: id(1), change: 'step', state: moved('edit app/retries.py') }));
    expect(line()).toBe('edit app/retries.py');
    await act(async () => release());
    await pause(50);
    expect(line()).toBe('edit app/retries.py');
});

it('a frame without a state, a definition and a change to a space read where agents stand again', async () => {
    const { live, reads, line, moved } = await mount();
    act(() => live.deliver('platform:agent', { agent_id: id(1), change: 'definition', state: moved('renamed') }));
    expect(line()).toBe('renamed');
    await waitFor(() => expect(reads()).toBe(2));
    await pause(STATES_GAP_MS);
    act(() => live.deliver('platform:channel', { kind: 'workspace', workspace_id: 'sp-noclick' }));
    await waitFor(() => expect(reads()).toBe(3));
    await pause(STATES_GAP_MS);
    act(() => live.deliver('platform:coding_agent', { agent_id: id(1), change: 'place' }));
    await waitFor(() => expect(reads()).toBe(4));
});
