// How a listener says how it runs: a dot and one short line, the same wherever it's shown. On its agent's Triggers it
// names where it runs; on a machine's page, whom it wakes. Green only while it listens, red only when it stopped with
// an error, a quiet dot otherwise. A move off a machine that went away is said until it next wakes its agent.
import type { ListenerMove, ListenerStatus } from 'noclick';
import { agoText } from '../agents/states';
import type { Tone } from '../machine/machineView';

export interface ListenerLine {
    tone: Tone;
    text: string;
    /** It stopped with an error: the line reads in red. */
    bad: boolean;
}

/** Where the line is read: its agent's Triggers (knowing whether the agent or the trigger itself is paused), or the
 *  machine it runs on (naming the agent it wakes). */
export type ListenerPlace = { on: 'agent'; agentPaused?: boolean; pausedItself?: boolean } | { on: 'machine'; agent: string };

const lowerFirst = (s: string) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);
const stripDot = (s: string) => s.trim().replace(/[.!]+$/, '');
const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

/** How often a recurring one runs, as its line says it: "every 15 min", "every hour", "every 6 hours". */
export function everyWords(minutes: number): string {
    if (minutes % 60 === 0) return minutes === 60 ? 'every hour' : `every ${minutes / 60} hours`;
    return minutes === 1 ? 'every minute' : `every ${minutes} min`;
}

/** Its last move, while it hasn't woken its agent since: what its line says until it does. */
export function freshMove(s: ListenerStatus): ListenerMove | null {
    const moved = s.moved;
    if (!moved?.at || (s.state !== 'listening' && s.state !== 'starting')) return null;
    return s.lastWokeAt && s.lastWokeAt.getTime() >= moved.at.getTime() ? null : moved;
}

/** Why it's paused, in a few words: its agent, itself, its machine, or the account's funds for its runs. */
function pausedWhy(s: ListenerStatus, place: ListenerPlace): string | null {
    if (place.on === 'agent' && place.agentPaused) return 'with its agent';
    if (place.on === 'agent' && place.pausedItself) return null;
    if (s.machine && s.machine.status !== 'running') return s.machine.status === 'stopped' ? `${s.machine.name} is stopped` : `${s.machine.name} isn’t running`;
    if (s.run === 'recurring' && place.on === 'agent') return 'out of funds for its runs';
    return null;
}

export function listenerLine(s: ListenerStatus, place: ListenerPlace, now = Date.now()): ListenerLine {
    const ago = (d: Date) => agoText(now - d.getTime());
    const where = s.machine?.name ?? null;
    const onIt = place.on === 'agent' && where ? ` on ${where}` : '';
    const quiet = (text: string): ListenerLine => ({ tone: 'off', text, bad: false });
    switch (s.state) {
        case 'listening':
        case 'starting': {
            const tone: Tone = s.state === 'listening' ? 'ok' : 'busy';
            const moved = freshMove(s);
            if (moved) return { tone, text: `${place.on === 'machine' ? 'Moved here' : 'Moved'} from ${moved.fromMachine ?? 'another machine'} ${ago(moved.at!)}: ${moved.why ?? 'it moved'}`, bad: false };
            if (s.state === 'starting') return { tone, text: place.on === 'machine' ? `Starting · wakes ${place.agent}` : `Starting${onIt}`, bad: false };
            const parts = [`Listening${onIt}`];
            if (s.run === 'recurring' && s.everyMinutes) parts.push(everyWords(s.everyMinutes));
            // A recurring one whose last run failed listens on, saying so.
            if (s.reason) parts.push(lowerFirst(stripDot(s.reason)));
            else if (place.on === 'machine') parts.push(s.lastWokeAt ? `woke ${place.agent} ${ago(s.lastWokeAt)}` : `wakes ${place.agent}`);
            else if (s.lastWokeAt) parts.push(`woke it ${ago(s.lastWokeAt)}`);
            return { tone, text: parts.join(' · '), bad: false };
        }
        case 'reconnecting': {
            const why = s.machine?.status === 'offline' ? `${s.machine.name} stopped answering` : s.restarts > 0 ? `restarted ${times(s.restarts)}` : null;
            return { tone: 'busy', text: why ? `Reconnecting · ${why}` : `Reconnecting${onIt}`, bad: false };
        }
        case 'waiting':
            return quiet('Waiting for a machine');
        case 'paused': {
            const why = pausedWhy(s, place);
            return quiet(why ? `Paused · ${why}` : 'Paused');
        }
        case 'stopped': {
            const said = s.lines?.length ? s.lines[s.lines.length - 1] : s.reason ? lowerFirst(stripDot(s.reason)) : null;
            return { tone: 'bad', text: said ? `Stopped · ${said}` : 'Stopped', bad: true };
        }
    }
}

/** Where it runs, in words: a NoClick sandbox now and then, a machine (pinned there or not), or none yet. */
export function whereWords(s: ListenerStatus): string {
    if (s.run === 'recurring') return `In a NoClick sandbox, ${s.everyMinutes ? everyWords(s.everyMinutes) : 'on a schedule'}${s.timeoutS ? `, up to ${s.timeoutS} s a run` : ''}`;
    if (s.pinned) return `On ${s.pinnedMachine?.name ?? s.machine?.name ?? 'its machine'}, pinned there`;
    return s.machine ? `On ${s.machine.name}` : 'On none of your machines yet';
}
