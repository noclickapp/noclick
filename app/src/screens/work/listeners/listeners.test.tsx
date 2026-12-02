// @vitest-environment happy-dom
// A listener as Work shows it over the fake /v1 (fixtures/listeners.ts): a row of its agent's Triggers with a dot and
// one line in each state (green only while it listens, red only stopped with an error), its last lines a click away, a
// move off a machine that went offline said until it next wakes its agent; "Listening here" on the machine it runs
// on, opening the listener in its agent's Triggers; and a machine's delete, which sets the listeners pinned there apart
// as "These stop" and, where none can move, says they wait with the way to get a machine, never refusing. Each reads
// again on the frames the platform sends when a listener moves, never on a timer.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Agent } from 'noclick';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createWorkLive } from '@/sdk/live';
import { recordingNav, WorkProviders } from '../agents/fixtures/providers';
import { fakeWork, id, NOW } from '../agents/fixtures/workAgents';
import type { ListenerWorld } from '../fixtures/listeners';
import { MachineDetail } from '../machine/MachineDetail';
import { TriggersTab } from '../triggers/TriggersTab';

// xterm.js needs a real browser; the machine page's shell drawer isn't what these look at.
vi.mock('@/ui/terminal/LiveTerminal', () => ({ LiveTerminal: () => <div data-testid="live-terminal" /> }));

beforeEach(() => {
    // Times read as the fixtures' clock has them; timers stay real.
    vi.useFakeTimers({ toFake: ['Date'], now: NOW });
});
afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

const INFRA = id(4);
const SUPPORT = id(2);

async function triggers(agentId: string, { world = 'spread', openId = null }: { world?: ListenerWorld; openId?: string | null } = {}) {
    const fake = fakeWork({ listeners: world });
    const live = createWorkLive();
    const agent = await Agent.get(agentId, { client: fake.client });
    render(
        <WorkProviders client={fake.client} live={live}>
            <TriggersTab agent={agent} name={agent.name} phone={false} openId={openId} onOpen={() => undefined} adding={null} onAdding={() => undefined} />
        </WorkProviders>
    );
    await screen.findAllByText(/^(Listening|Moved)/);
    return { fake, live };
}

/** A listener's row: its line's words and its dot's tone. */
function row(id: string) {
    const el = document.querySelector<HTMLElement>(`[data-trigger="${id}"]`)!;
    const line = el.querySelector<HTMLElement>('[data-listener-line]')!;
    return { el, text: line.textContent, tone: line.dataset.tone, red: line.className.includes('text-red-600') };
}

describe('a listener in its agent’s Triggers', () => {
    it('says how it runs in one line, green only listening and red only stopped with an error', async () => {
        await triggers(INFRA);
        expect(row('tl-price')).toMatchObject({ text: 'Listening on mac-mini · woke it 2m ago', tone: 'ok', red: false });
        expect(row('tl-status')).toMatchObject({ text: 'Starting on ops-box', tone: 'busy' });
        expect(row('tl-queue')).toMatchObject({ text: 'Reconnecting · restarted twice', tone: 'busy' });
        expect(row('tl-uptime')).toMatchObject({ text: 'Waiting for a machine', tone: 'off', red: false });
        expect(row('tl-disk')).toMatchObject({ text: 'Paused · spare-box is stopped', tone: 'off' });
        expect(row('tl-mqtt')).toMatchObject({ text: 'Stopped · ssl.SSLCertVerificationError: certificate verify failed: self-signed certificate', tone: 'bad', red: true });
        expect(row('tl-hn')).toMatchObject({ text: 'Listening · every 15 min · woke it 2h ago', tone: 'ok' });
        // Its name heads the row, and its line is its status: nothing more on the right but the fix a stopped one has.
        expect(row('tl-price').el.querySelector('[data-sentence]')!.textContent).toBe('price-stream');
        expect(row('tl-price').el.querySelector('[data-status]')!.textContent).toBe('');
        expect(within(row('tl-mqtt').el).getByRole('button', { name: 'Resume' })).toBeTruthy();
        // Grouped by its trigger's state: one waiting for a machine needs you, as one that stopped does.
        const needs = document.querySelector('[data-group="needs"]')!;
        expect(needs.querySelector('[data-trigger="tl-uptime"]') && needs.querySelector('[data-trigger="tl-mqtt"]')).toBeTruthy();
        expect(document.querySelector('[data-group="paused"] [data-trigger="tl-disk"]')).toBeTruthy();
    });

    it('opened, says where it runs and shows its last lines', async () => {
        await triggers(INFRA, { openId: 'tl-mqtt' });
        const facts = await screen.findByTestId('listener-facts');
        expect(facts.textContent).toContain('RunsOn ops-box');
        expect(within(facts).getByTestId('listener-lines').textContent).toBe(
            'Connecting to mqtt.example.test:8883\nssl.SSLCertVerificationError: certificate verify failed: self-signed certificate'
        );
    });

    it('opened while it listens, shows the last lines it printed too', async () => {
        await triggers(INFRA, { openId: 'tl-price' });
        const facts = await screen.findByTestId('listener-facts');
        expect(within(facts).getByTestId('listener-lines').textContent).toBe('BTC 64,180 (+0.2%)\nBTC 64,912 (+1.1%): past 64,800, woke Infra');
        expect(row('tl-price')).toMatchObject({ text: 'Listening on mac-mini · woke it 2m ago', tone: 'ok', red: false });
    });

    it('offers no Try it now: a test would hand its agent an empty wake', async () => {
        await triggers(INFRA, { openId: 'tl-price' });
        await screen.findByTestId('listener-facts');
        const listener = row('tl-price').el;
        expect(within(listener).queryByRole('button', { name: /Try it now/ })).toBeNull();
        // Its agent's other triggers keep theirs.
        const tries = screen.getAllByRole('button', { name: /Try it now/ });
        expect(tries.length).toBeGreaterThan(0);
        expect(tries.every((b) => !b.closest('[data-trigger^="tl-"]'))).toBe(true);
    });

    it('says a move off a machine that went offline until it next wakes its agent', async () => {
        const { fake, live } = await triggers(SUPPORT);
        expect(row('tl-inbox')).toMatchObject({ text: 'Moved from rowan-mbp 3m ago: it went offline', tone: 'ok' });
        // It wakes Support: its trigger's frame reads it again, and it's back to listening where it runs now.
        fake.listeners.find((l) => l.id === 'tl-inbox')!.lastWokeAt = new Date(NOW).toISOString();
        live.deliver('platform:resource', { kind: 'trigger', id: 'tl-inbox', status: 'live', parent_id: SUPPORT });
        await waitFor(() => expect(row('tl-inbox').text).toBe('Listening on ops-box · woke it just now'));
    });
});

async function machinePage(machineId: string, world: ListenerWorld) {
    const fake = fakeWork({ listeners: world });
    const live = createWorkLive();
    const visited = recordingNav();
    render(
        <WorkProviders client={fake.client} live={live} nav={visited.nav}>
            <MachineDetail id={machineId} now={NOW} onDeleted={() => undefined} />
        </WorkProviders>
    );
    await screen.findByTestId('machine-sections');
    return { fake, live, went: visited.went };
}

describe('Listening here, on a machine’s page', () => {
    it('lists what it runs, whom each wakes, and which is pinned there; a row opens it in its agent’s Triggers', async () => {
        const { went } = await machinePage('m-mac-mini', 'spread');
        const section = await screen.findByTestId('machine-listeners');
        expect(screen.getByText('Listening here').parentElement!.textContent).toContain('2 listeners');
        const rows = [...section.querySelectorAll<HTMLElement>('[data-listener]')];
        expect(rows.map((r) => [r.querySelector('.font-medium')!.textContent, r.querySelector('[data-listener-line]')!.textContent])).toEqual([
            ['price-stream', 'Listening · woke Infra 2m ago'],
            ['home-assistant', 'Listening · woke Infra 5m ago'],
        ]);
        expect(rows.map((r) => !!r.querySelector('[data-pinned]'))).toEqual([false, true]);
        fireEvent.click(within(rows[0]).getByText('price-stream'));
        expect(went).toContainEqual({ to: 'openProfile', args: [INFRA, { tab: 'triggers', trigger: 'tl-price' }] });
    });

    it('reads again when a listener moves here, and shows nothing on a machine with none', async () => {
        const { fake, live } = await machinePage('m-mac-mini', 'spread');
        await screen.findByTestId('machine-listeners');
        const status = fake.listeners.find((l) => l.id === 'tl-status')!;
        status.machine = { id: 'm-mac-mini', name: 'mac-mini', status: 'running' };
        live.deliver('platform:resource', { kind: 'machine', id: 'm-mac-mini', status: 'running' });
        await waitFor(() => expect(screen.getByTestId('machine-listeners').querySelectorAll('[data-listener]')).toHaveLength(3));
        expect(screen.getByText('Starting · wakes Infra')).toBeTruthy();
        cleanup();

        await machinePage('m-ops-box', 'last');
        await screen.findByText('On it');
        expect(screen.queryByText('Listening here')).toBeNull();
    });
});

async function removing(world: ListenerWorld) {
    const page = await machinePage('m-mac-mini', world);
    fireEvent.click(await screen.findByRole('button', { name: 'Remove…' }));
    const dialog = await screen.findByTestId('delete-machine');
    await waitFor(() => expect(dialog.textContent).toContain('What happens'));
    const group = (label: string) => [...dialog.querySelectorAll('p')].find((p) => p.textContent === label)?.parentElement ?? null;
    const items = (label: string) => [...(group(label)?.querySelectorAll('li') ?? [])].map((li) => li.textContent);
    return { ...page, dialog, items };
}

describe('removing a machine that runs listeners', () => {
    it('says where each moves, and the ones pinned there in a group of their own', async () => {
        const { items, dialog } = await removing('spread');
        expect(items('What happens')).toEqual(["The listener price-stream (Infra's) moves to ops-box."]);
        expect(items('These stop')).toEqual(["The listener home-assistant (Infra's) is pinned here, so it stops."]);
        expect(within(dialog).queryByTestId('get-a-machine')).toBeNull();
    });

    it('warns that its listeners wait when it’s the last one, with the way to get a machine, and never blocks', async () => {
        const { items, dialog, fake } = await removing('last');
        expect(items('What happens')).toEqual([
            "It's the last machine of yours that runs listeners: inbox (Support's) and price-stream (Infra's) wait until you add one, then listen again.",
        ]);
        expect(items('These stop')).toEqual([]);
        expect((within(dialog).getByRole('button', { name: 'Remove mac-mini' }) as HTMLButtonElement).disabled).toBe(false);
        fireEvent.click(within(dialog).getByTestId('get-a-machine'));
        expect(await screen.findByTestId('add-machine')).toBeTruthy();
        expect(screen.queryByTestId('delete-machine')).toBeNull();
        expect(fake.requests.filter((r) => r.method === 'DELETE')).toEqual([]);
    });
});
