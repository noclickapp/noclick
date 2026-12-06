// @vitest-environment happy-dom
// Work's list on a laptop, over the fake /v1 with Work's pane laid out as a browser lays it out (what the list leaves
// of a set width, wider beside the rail): each view's list folds to its rail where what's open needs the room, Agents'
// and DMs' beside an agent's session, Home's only beside a channel too narrow to read. Agents' and DMs' also fold where
// you folded them ("Hide agents", remembered on this device); Home's offers no fold of its own, and a fold chosen in
// Agents waits there across a visit to Home.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { workFixtureClient } from './fixtures/client';
import { WorkClientContext } from './client';
import { fakeWork } from './fixtures/workApi';
import { AGENT_ROOM, CHANNEL_ROOM } from './listRail';
import { LIST_COLUMN } from './ui';
import { WorkLiveContext } from '@/sdk/live';
import { Work } from './Work';

const USER = { email: 'rowan@example.com', display_name: 'Rowan Hale' };
const FOLDED_KEY = 'nc-work-list-folded';

beforeEach(() => localStorage.clear());
afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

/** Lays Work's pane out again, as the browser does once the list beside it changes width. */
let relayout: () => Promise<void> = async () => undefined;

/** Work opened on Home, the pane beside the full list `pane` wide (and so wider by what the list gives up as a rail). */
function openWork(pane: number) {
    const aside = () => document.querySelector<HTMLElement>('[data-testid="work-list"]');
    const full = LIST_COLUMN.initial;
    const paneWidth = () => pane + full - (parseFloat(aside()?.style.width ?? '') || full);
    const isPane = (el: Element) => !!el.previousElementSibling?.matches('[data-testid="work-list"]');
    const measure = HTMLElement.prototype.getBoundingClientRect;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
        return isPane(this) ? DOMRect.fromRect({ width: paneWidth(), height: 800 }) : measure.call(this);
    });
    const watching: Array<{ el: Element; tell: ResizeObserverCallback; observer: ResizeObserver }> = [];
    vi.stubGlobal(
        'ResizeObserver',
        class {
            constructor(private readonly tell: ResizeObserverCallback) {}
            observe(el: Element) {
                watching.push({ el, tell: this.tell, observer: this as unknown as ResizeObserver });
            }
            unobserve() {}
            disconnect() {
                for (let i = watching.length - 1; i >= 0; i--) if (watching[i].observer === (this as unknown as ResizeObserver)) watching.splice(i, 1);
            }
        }
    );
    relayout = async () => {
        // A change of width can change the list's again: settle as the browser would, a frame at a time.
        for (let i = 0; i < 3; i++) {
            await act(async () => {
                for (const w of watching.filter((x) => isPane(x.el))) w.tell([{ contentRect: { width: paneWidth() } } as ResizeObserverEntry], w.observer);
            });
        }
    };
    const fake = fakeWork();
    const client = workFixtureClient(fake.fetch);
    const router = createMemoryRouter([{ path: '/dashboard', element: <Work user={USER} /> }], { initialEntries: ['/dashboard?tab=work'] });
    render(
        <WorkClientContext.Provider value={client}>
            <WorkLiveContext.Provider value={fake.live}>
                    <RouterProvider router={router} />
            </WorkLiveContext.Provider>
        </WorkClientContext.Provider>
    );
}

const list = () => screen.getByRole('navigation', { name: 'The list' });
/** Folded to the rail (true), or the full list docked beside what's open. */
const folded = () => list().getAttribute('data-docked') === 'false';
/** The list's fold and show buttons. */
const foldControls = () => within(list()).queryAllByRole('button', { name: /^(Hide|Show) / });

async function show(view: 'Home' | 'Agents' | 'DMs', testId: string) {
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Views' })).getByRole('button', { name: new RegExp(`${view}$`) }));
    await screen.findByTestId(testId);
}

it('Home keeps its list where Agents’ and DMs’ fold beside an agent’s session, and offers no fold', async () => {
    openWork(AGENT_ROOM.keeps - 200);
    await screen.findByTestId('home-channels');
    expect(folded()).toBe(false);
    expect(foldControls()).toEqual([]);

    await show('Agents', 'agents-list');
    await waitFor(() => expect(folded()).toBe(true));
    await relayout();
    expect(folded()).toBe(true);
    await show('DMs', 'dms-list');
    await waitFor(() => expect(folded()).toBe(true));

    await show('Home', 'home-channels');
    await relayout();
    expect(folded()).toBe(false);
    expect(foldControls()).toEqual([]);
});

it('Home’s list folds where it would leave a channel too narrow, shows over it, and never folds by choice', async () => {
    openWork(CHANNEL_ROOM.keeps - 100);
    await screen.findByTestId('home-channels');
    await waitFor(() => expect(folded()).toBe(true));
    await relayout();
    expect(folded()).toBe(true);
    // Folded for room, it offers to show, never to hide.
    expect(foldControls().map((b) => b.getAttribute('aria-label'))).toEqual(['Show channels']);

    // Shown, it opens over the channel; its own glyph closes it again, choosing nothing.
    fireEvent.click(within(list()).getByRole('button', { name: 'Show channels' }));
    expect(list().getAttribute('data-open')).toBe('click');
    fireEvent.click(within(list()).getByRole('button', { name: 'Hide channels' }));
    expect(list().getAttribute('data-open')).toBeNull();
    expect(folded()).toBe(true);
    expect(localStorage.getItem(FOLDED_KEY)).toBeNull();

    // A channel's face opens it, and the rail stays.
    const incidents = () => within(list()).getByRole('button', { name: /^incidents/ });
    fireEvent.click(incidents());
    await waitFor(() => expect(incidents().getAttribute('aria-current')).toBe('page'));
    expect(folded()).toBe(true);
});

it('a fold chosen in Agents passes over Home, and Agents and DMs are folded again after it', async () => {
    openWork(AGENT_ROOM.opens + 400);
    await screen.findByTestId('home-channels');
    await show('Agents', 'agents-list');
    expect(folded()).toBe(false);
    fireEvent.click(within(list()).getByRole('button', { name: 'Hide agents' }));
    expect(folded()).toBe(true);
    expect(localStorage.getItem(FOLDED_KEY)).toBe('1');

    await show('Home', 'home-channels');
    expect(folded()).toBe(false);
    expect(foldControls()).toEqual([]);
    // Home only passed over the choice: it's still remembered.
    expect(localStorage.getItem(FOLDED_KEY)).toBe('1');

    await show('Agents', 'agents-list');
    expect(folded()).toBe(true);
    await show('DMs', 'dms-list');
    expect(folded()).toBe(true);
    // Shown again where there's room, it docks and the choice is cleared.
    fireEvent.click(within(list()).getByRole('button', { name: 'Show people' }));
    expect(folded()).toBe(false);
    expect(localStorage.getItem(FOLDED_KEY)).toBeNull();
});

it('Home opened with a fold remembered on this device keeps its list', async () => {
    localStorage.setItem(FOLDED_KEY, '1');
    openWork(AGENT_ROOM.opens + 400);
    await screen.findByTestId('home-channels');
    expect(folded()).toBe(false);
    expect(foldControls()).toEqual([]);
    await show('Agents', 'agents-list');
    expect(folded()).toBe(true);
});
