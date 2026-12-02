// @vitest-environment happy-dom
// The spaces on Work's rail, dragged into your own order over the fake /v1 and the real platform client: a space
// dropped on another's upper half goes above it, on its lower half below it; the order is kept on the server, so
// another device opens the rail as you left it; and a drop where it already is saves nothing.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { WorkClientContext } from './client';
import { workFixtureClient } from './fixtures/client';
import { fakeWork, type FakeWork } from './fixtures/workApi';
import { WorkLiveContext } from '@/sdk/live';
import { Work } from './Work';

const USER = { email: 'rowan@example.com', display_name: 'Rowan Hale' };

beforeEach(() => localStorage.clear());
afterEach(cleanup);

/** Work in the NoClick space, as a fresh device opens it. */
async function openWork(fake: FakeWork) {
    const router = createMemoryRouter([{ path: '/dashboard', element: <Work user={USER} /> }], { initialEntries: ['/dashboard?tab=work&space=ws_noclick'] });
    render(
        <WorkClientContext.Provider value={workFixtureClient(fake.fetch)}>
            <WorkLiveContext.Provider value={fake.live}>
                <RouterProvider router={router} />
            </WorkLiveContext.Provider>
        </WorkClientContext.Provider>
    );
    await waitFor(() => expect(rail().length).toBeGreaterThan(2));
}

const rail = () => within(screen.getByRole('navigation', { name: 'Spaces' })).queryAllByRole('button').flatMap((b) => b.getAttribute('data-space') ?? []);
const tile = (id: string) => document.querySelector(`button[data-space="${id}"]`)!;
const puts = (fake: FakeWork) => fake.requests.filter((r) => r.method === 'PUT' && r.path === '/v1/me/workspaces/order');

/** A drag as the browser sends it, dropped on the upper half of `on` (the test's boxes are 0 tall at 0), or below. */
function drag(from: Element, on: Element, { below = false } = {}) {
    const data = new Map<string, string>();
    const dataTransfer = { setData: (k: string, v: string) => void data.set(k, v), getData: (k: string) => data.get(k) ?? '', effectAllowed: '', dropEffect: '', types: [] };
    fireEvent.dragStart(from, { dataTransfer });
    fireEvent.dragOver(on, { dataTransfer, clientY: below ? 1 : 0 });
    fireEvent.drop(on, { dataTransfer, clientY: below ? 1 : 0 });
    fireEvent.dragEnd(from, { dataTransfer });
}

it('a space dragged above another stays there, on this device and the next, and a drop in place saves nothing', async () => {
    const fake = fakeWork();
    await openWork(fake);
    const before = rail();
    const last = before[before.length - 1]!;

    // The last space onto the first's upper half: first on the rail, and kept on the server in that order.
    drag(tile(last), tile(before[0]!));
    const moved = [last, ...before.slice(0, -1)];
    await waitFor(() => expect(rail()).toEqual(moved));
    await waitFor(() => expect(puts(fake).map((r) => (r.body as { workspace_ids: string[] }).workspace_ids)).toEqual([moved]));

    // Dropped on itself: nothing moves, nothing is saved.
    drag(tile(last), tile(last));
    await new Promise((r) => setTimeout(r, 30));
    expect(puts(fake)).toHaveLength(1);

    // Another device opens the rail as it was left.
    cleanup();
    await openWork(fake);
    expect(rail()).toEqual(moved);
});
