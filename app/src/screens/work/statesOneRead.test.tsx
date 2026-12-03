// @vitest-environment happy-dom
// A space's channel shows who's at work from the space's own read of where agents stand, the one Work's space view
// makes: every agent in a space's channel is a member of the space, so an agent's frame reads where they stand once,
// not once for the space and again for every agent of the account.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { workFixtureClient } from './fixtures/client';
import { WorkClientContext } from './client';
import { fakeWork } from './fixtures/workApi';
import { WorkLiveContext } from '@/sdk/live';
import { STATES_GAP_MS } from './agents/reads';
import { Work } from './Work';

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

it("an agent's frame reads where a space's agents stand once, as the space reads it", async () => {
    const fake = fakeWork();
    const router = createMemoryRouter([{ path: '/dashboard', element: <Work user={{ email: 'rowan@example.com', display_name: 'Rowan Hale' }} /> }], {
        initialEntries: ['/dashboard?tab=work&space=ws_noclick&channel=ch_launch'],
    });
    render(
        <WorkClientContext.Provider value={workFixtureClient(fake.fetch)}>
            <WorkLiveContext.Provider value={fake.live}>
                <RouterProvider router={router} />
            </WorkLiveContext.Provider>
        </WorkClientContext.Provider>
    );
    await screen.findByText(/ship the new pricing Thursday/);
    const states = () => fake.requests.filter((r) => r.method === 'GET' && r.path === '/v1/agents/states');
    await waitFor(() => expect(states().length).toBeGreaterThan(0));
    await new Promise((done) => setTimeout(done, STATES_GAP_MS + 100));
    const before = states().length;

    act(() => fake.live.deliver('platform:agent', { agent_id: 'agt_growth', change: 'turn', conversation: null }));
    await waitFor(() => expect(states().length).toBe(before + 1));
    await new Promise((done) => setTimeout(done, 300));
    expect(states().length).toBe(before + 1);
    expect(states().map((r) => r.query.get('workspace_id'))).toEqual(states().map(() => 'ws_noclick'));
});
