// Listeners for Work's fake /v1: scripts the account's agents have NoClick run, always on on its machines or every few
// minutes in a sandbox, one in each state a listener can be in. Each is answered as the platform gives it: a trigger
// of kind `listener` with its `listener` block (GET /v1/agents/{id}/triggers), every one with its agent
// (GET /v1/listeners, by machine or agent), and what removing a machine does to them, said in its delete preview's
// lines and as data in its `effects`, in the platform's words (listeners/machines.py `preview`).
type Json = Record<string, unknown>;

const MIN = 60_000;

/** A machine as a listener names it. */
export interface ListenerMachineRef {
    id: string;
    name: string;
    status: string;
}

export interface ListenerFixture {
    id: string;
    name: string;
    agentId: string;
    agentName: string;
    run: 'always_on' | 'recurring';
    state: 'starting' | 'listening' | 'reconnecting' | 'waiting' | 'paused' | 'stopped';
    reason: string | null;
    machine: ListenerMachineRef | null;
    pinnedMachine: ListenerMachineRef | null;
    moved: Json | null;
    lastWokeAt: string | null;
    everyMinutes: number | null;
    lastRun: Json | null;
    restarts: number;
    lines: string[] | null;
    /** Paused on its own (its trigger). */
    paused: boolean;
    message: string;
}

/** Which listeners a world holds: one in each state across two machines (`spread`), or two on the account's one
 *  machine that runs listeners (`last`: ops-box's NoClick agent is older and runs none). */
export type ListenerWorld = 'spread' | 'last';

/** The machines that run listeners in a world (a machined naming `machine_listeners`), by id. */
export const listenerMachines = (world: ListenerWorld): string[] => (world === 'spread' ? ['m-ops-box', 'm-mac-mini'] : ['m-mac-mini']);

/** A machine of the world's, as a listener names it. */
const ref = (m: Json): ListenerMachineRef => ({ id: String(m.id), name: String(m.name), status: String(m.status) });

/** The listeners of a world, on its `machines` (by id), for its agents (`agent(n)`: the n-th agent's id and name). */
export function listenerFixtures(world: ListenerWorld, now: number, machines: Json[], agent: (n: number) => { id: string; name: string }): ListenerFixture[] {
    const ago = (ms: number) => new Date(now - ms).toISOString();
    const on = (id: string) => ref(machines.find((m) => m.id === id)!);
    const infra = agent(4);
    const support = agent(2);
    const base = (over: Partial<ListenerFixture> & Pick<ListenerFixture, 'id' | 'name'>): ListenerFixture => ({
        agentId: infra.id,
        agentName: infra.name,
        run: 'always_on',
        state: 'listening',
        reason: null,
        machine: null,
        pinnedMachine: null,
        moved: null,
        lastWokeAt: null,
        everyMinutes: null,
        lastRun: null,
        restarts: 0,
        lines: null,
        paused: false,
        message: 'Read what changed and act on it.',
        ...over,
    });
    // The support inbox moved here from a Mac that went offline, and hasn't woken its agent since.
    const inbox = base({
        id: 'tl-inbox',
        name: 'inbox',
        agentId: support.id,
        agentName: support.name,
        machine: on(world === 'last' ? 'm-mac-mini' : 'm-ops-box'),
        moved: { from_machine_id: 'm-rowan-mbp', from_machine: 'rowan-mbp', at: ago(3 * MIN), why: 'it went offline' },
        lastWokeAt: ago(40 * MIN),
        message: 'New mail. Sort it, and answer what you can.',
    });
    if (world === 'last')
        return [inbox, base({ id: 'tl-price', name: 'price-stream', machine: on('m-mac-mini'), lastWokeAt: ago(2 * MIN), message: 'Prices moved past a threshold. Say which and by how much.' })];
    const spare: ListenerMachineRef = { id: 'm-spare-box', name: 'spare-box', status: 'stopped' };
    return [
        base({
            id: 'tl-price',
            name: 'price-stream',
            machine: on('m-mac-mini'),
            lastWokeAt: ago(2 * MIN),
            lines: ['BTC 64,180 (+0.2%)', 'BTC 64,912 (+1.1%): past 64,800, woke Infra'],
            message: 'Prices moved past a threshold. Say which and by how much.',
        }),
        base({ id: 'tl-home', name: 'home-assistant', machine: on('m-mac-mini'), pinnedMachine: on('m-mac-mini'), lastWokeAt: ago(5 * MIN), message: 'A sensor at home changed. Tell me if it matters.' }),
        base({ id: 'tl-status', name: 'status-feed', state: 'starting', machine: on('m-ops-box') }),
        base({
            id: 'tl-queue',
            name: 'queue-depth',
            state: 'reconnecting',
            machine: on('m-ops-box'),
            restarts: 2,
            reason: 'It ended (exit 1) and its machine starts it again shortly; it has restarted 2 times.',
            lines: ['ConnectionResetError: [Errno 104] Connection reset by peer'],
            lastWokeAt: ago(26 * 60 * MIN),
        }),
        base({ id: 'tl-uptime', name: 'uptime-probe', state: 'waiting', reason: 'Waiting for a machine: none of yours that it can run on is running listeners. It starts by itself on the next one.' }),
        base({ id: 'tl-disk', name: 'disk-alerts', state: 'paused', machine: spare, reason: "Its machine spare-box is stopped, so it doesn't run until the machine does.", lastWokeAt: ago(3 * 24 * 60 * MIN) }),
        base({
            id: 'tl-mqtt',
            name: 'mqtt-sensors',
            state: 'stopped',
            machine: on('m-ops-box'),
            restarts: 8,
            reason: "It kept ending, so its machine stopped starting it. Its last lines are below; resume it once they're fixed.",
            lines: ['Connecting to mqtt.example.test:8883', 'ssl.SSLCertVerificationError: certificate verify failed: self-signed certificate'],
        }),
        base({
            id: 'tl-hn',
            name: 'hn-mentions',
            run: 'recurring',
            everyMinutes: 15,
            lastWokeAt: ago(2 * 60 * MIN),
            lastRun: { at: ago(4 * MIN), exit_code: 0, duration_s: 3.2, woke: 0 },
            message: 'New posts mention us. Tell the team in one line each.',
        }),
        inbox,
    ];
}

/** A listener's block, as its trigger and GET /v1/listeners carry it. */
export function listenerBlock(l: ListenerFixture, agentPaused: boolean): Json {
    const state = agentPaused || l.paused ? 'paused' : l.state;
    const reason = agentPaused ? "The agent is paused, so it doesn't run until the agent is resumed." : l.paused ? "Paused: it doesn't run until it's resumed." : l.reason;
    return {
        run: l.run,
        state,
        reason,
        machine: l.machine,
        pinned: l.pinnedMachine !== null,
        pinned_machine: l.pinnedMachine,
        moved: l.moved,
        last_woke_at: l.lastWokeAt,
        every_minutes: l.everyMinutes,
        timeout_s: l.run === 'recurring' ? 120 : null,
        wake_limit: { wakes: 20, minutes: 5 },
        next_run_at: null,
        last_run: l.lastRun,
        restarts: l.restarts,
        lines: l.lines,
        started_at: null,
        dict_id: null,
        wake_url: `https://api.noclick.test/v1/listeners/${l.id}/wake`,
        cursor_url: `https://api.noclick.test/v1/listeners/${l.id}/cursor`,
    };
}

/** Its trigger as GET /v1/agents/{id}/triggers reads it: live while it starts, listens or reconnects, paused, or
 *  stopped (waiting for a machine too), as the platform's trigger view makes of its block. */
export function listenerTrigger(l: ListenerFixture, agentPaused: boolean, now: number): Json {
    const block = listenerBlock(l, agentPaused);
    const st = String(block.state);
    const state = agentPaused || l.paused || st === 'paused' ? 'paused' : st === 'waiting' || st === 'stopped' ? 'stopped' : 'live';
    const fix = agentPaused ? { action: 'resume_agent' } : l.paused || st === 'stopped' ? { action: 'resume' } : null;
    return {
        object: 'agent_trigger',
        id: l.id,
        agent_id: l.agentId,
        channel_id: null,
        kind: 'listener',
        spec: { kind: 'listener', name: l.name, run: l.run, command: 'python3 watch.py', files: { 'watch.py': '0f3a…' }, message: l.message, ...(l.everyMinutes ? { every_minutes: l.everyMinutes } : {}) },
        status: state === 'paused' ? 'paused' : state === 'stopped' ? 'error' : 'active',
        url: null,
        next_run: null,
        last_fired_at: l.lastWokeAt,
        error: state === 'stopped' ? block.reason : null,
        created_at: new Date(now - 9 * 24 * 60 * MIN).toISOString(),
        paused: l.paused,
        state,
        reason: state === 'live' ? null : block.reason,
        fix,
        title: null,
        summary: null,
        next_run_at: null,
        set_by: { kind: 'person', agent_id: null },
        read_only: false,
        running: false,
        actions: [...(l.paused || st === 'stopped' ? ['resume'] : []), ...(l.paused ? [] : ['pause']), 'test', 'update', 'remove'],
        listener: block,
    };
}

/** GET /v1/listeners: each with its agent, by the machine it runs on or is pinned to, or its agent. */
export function listenerListing(all: readonly ListenerFixture[], query: URLSearchParams, agentPaused: (id: string) => boolean, now: number): Json[] {
    const machine = query.get('machine_id');
    const agentId = query.get('agent_id');
    return all
        .filter((l) => (!machine || l.machine?.id === machine || l.pinnedMachine?.id === machine) && (!agentId || l.agentId === agentId))
        .map((l) => ({
            object: 'listener',
            id: l.id,
            name: l.name,
            agent: { id: l.agentId, name: l.agentName },
            spec: { kind: 'listener', name: l.name, run: l.run },
            created_at: new Date(now - 9 * 24 * 60 * MIN).toISOString(),
            ...listenerBlock(l, agentPaused(l.agentId)),
        }));
}

const listed = (names: string[]) => (names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

/** What deleting machine `machineId` does to its listeners, as its preview says it: each one placed there moves to
 *  the least loaded other running machine that runs listeners (`runs`, by id), one pinned there stops, and when none
 *  can move one line says they all wait; each line said as data too (`effects`). */
export function listenerDeletion(all: readonly ListenerFixture[], machines: Json[], runs: readonly string[], machineId: string): { lines: string[]; effects: Json[] } {
    const going = all.filter((l) => l.machine?.id === machineId || (!l.machine && l.pinnedMachine?.id === machineId));
    const others = machines.filter((m) => m.id !== machineId && m.status === 'running' && runs.includes(String(m.id)));
    const loads = new Map(others.map((m) => [String(m.id), all.filter((l) => l.machine?.id === m.id).length]));
    const plans = going.map((l) => {
        if (l.pinnedMachine?.id === machineId) return { l, outcome: 'stops', to: null as Json | null };
        const to = [...others].sort((a, b) => loads.get(String(a.id))! - loads.get(String(b.id))! || String(a.name).localeCompare(String(b.name)))[0] ?? null;
        if (to) loads.set(String(to.id), loads.get(String(to.id))! + 1);
        return { l, outcome: to ? 'moves' : 'waits', to };
    });
    const waiting = plans.filter((p) => p.outcome === 'waits');
    const together = waiting.length > 0 && waiting.length === plans.filter((p) => p.outcome !== 'stops').length;
    const lines: string[] = [];
    const effects: Json[] = [];
    const said = (line: string, p: (typeof plans)[number]) =>
        effects.push({ kind: 'listener', id: p.l.id, name: p.l.name, outcome: p.outcome, to: p.to ? { kind: 'machine', id: p.to.id, name: p.to.name } : null, line });
    for (const p of plans) {
        if (together && p.outcome === 'waits') continue;
        const who = `The listener ${p.l.name} (${p.l.agentName}'s)`;
        const line = p.outcome === 'stops' ? `${who} is pinned here, so it stops.` : p.outcome === 'moves' ? `${who} moves to ${String(p.to!.name)}.` : `${who} waits for a machine, and starts by itself on the next one you add.`;
        lines.push(line);
        said(line, p);
    }
    if (together) {
        const one = waiting.length === 1;
        const line = `It's the last machine of yours that runs listeners: ${listed(waiting.map((p) => `${p.l.name} (${p.l.agentName}'s)`))} ${one ? 'waits' : 'wait'} until you add one, then ${one ? 'listens' : 'listen'} again.`;
        lines.push(line);
        for (const p of waiting) said(line, p);
    }
    return { lines, effects };
}
