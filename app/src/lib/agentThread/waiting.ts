// What waits in a conversation to reach its agent (agent.waiting): the messages queued behind a turn, and those steered
// into the turn under way that it hasn't taken yet, which the conversation's history doesn't hold until it does. A page
// reads them back as it opens, so what a person queued before they left, or in another tab, stays on its row under the
// box and a steer stays in its turn, beside what the page sent itself: each drawn once.
import type { WaitingMessage } from 'noclick';
import { readMessage } from './messages';
import { authorOf, liveTurn, type Thread, type TurnEntry, type UserEntry } from './thread';

/** A message sent behind the turn under way, until its own turn starts. */
export interface Queued {
    key: string;
    text: string;
    command: { name: string; arguments?: string } | null;
    operationId: string | null;
    /** When NoClick took it (its operation's), or, while it's still sending, when this page sent it (epoch ms): the
     *  rows are in that order. */
    at: number;
    /** NoClick has it waiting for the agent's turn (read back, or what this page sent once the read says so), not
     *  only this page. */
    waiting: boolean;
}

const words = (text: string) => text.trim();

/** What a waiting message's row or bubble shows: a command as its line, else the words without the line naming what
 *  they point at. */
const shownText = (w: WaitingMessage) => (w.command ? `/${w.command.name}${w.command.arguments ? ` ${w.command.arguments}` : ''}` : readMessage(w.text).text);

/** Every person's message the thread shows (its own entries and those in its turns). */
function shownMessages(thread: Thread): UserEntry[] {
    return thread.entries.flatMap((e) => (e.kind === 'user' ? [e] : e.kind === 'turn' ? e.parts.flatMap((p) => (p.kind === 'user' ? [p.entry] : [])) : []));
}

/** `waiting` less those that are what this page is still sending (`sending`: their words, NoClick not having answered
 *  with an operation yet), one each, the newest first: the copy a send just made. */
function lessSending(waiting: readonly WaitingMessage[], sending: readonly string[]): WaitingMessage[] {
    const left = [...sending];
    const theirs = new Set<WaitingMessage>();
    for (const w of [...waiting].reverse()) {
        const at = left.indexOf(words(shownText(w)));
        if (at < 0) continue;
        left.splice(at, 1);
        theirs.add(w);
    }
    return waiting.filter((w) => !theirs.has(w));
}

/** The rows under the box: what this page queued, and what NoClick says waits there (queued before the page opened,
 *  or in another tab or device), each once, oldest first by when NoClick took it (a row still sending, by when it was
 *  sent). One whose turn the thread already shows, or that's being taken back (`dropped`), isn't one. A row is matched
 *  to what's shown by its operation; only one still sending, which has none yet, by its words. */
export function queuedRows(own: readonly Queued[], waiting: readonly WaitingMessage[], thread: Thread, dropped: ReadonlySet<string>): Queued[] {
    const queued = new Map(waiting.filter((w) => w.delivery === 'queue').map((w) => [w.operationId, w]));
    const messages = shownMessages(thread);
    const started = new Set([...messages.flatMap((e) => (e.operationId ? [e.operationId] : [])), ...thread.entries.flatMap((e) => (e.kind === 'turn' && e.operationId ? [e.operationId] : []))]);
    const mine = own.filter((q) => !q.operationId || !dropped.has(q.operationId));
    const ours = new Set(mine.flatMap((q) => (q.operationId ? [q.operationId] : [])));
    const sending = [...mine.filter((q) => !q.operationId).map((q) => words(q.text)), ...messages.filter((e) => e.pending && !e.operationId && !e.steer).map((e) => words(e.text))];
    const read = lessSending(
        [...queued.values()].filter((w) => !dropped.has(w.operationId) && !started.has(w.operationId) && !ours.has(w.operationId)),
        sending
    ).map((w): Queued => ({ key: `waiting:${w.operationId}`, text: shownText(w), command: w.command, operationId: w.operationId, at: w.createdAt?.getTime() ?? 0, waiting: true }));
    const held = (q: Queued) => (q.operationId ? queued.get(q.operationId) : undefined);
    return [...mine.map((q) => (held(q) ? { ...q, waiting: true, at: held(q)!.createdAt?.getTime() ?? q.at } : q)), ...read].sort((a, b) => a.at - b.at);
}

/** The thread as it's drawn: each steer the turn under way hasn't taken yet in that turn, as the page that sent it
 *  draws it, unless the thread already shows it: by its operation (this page's own once NoClick answered, or the
 *  message the turn took it as), or, for one this page is still sending, by its words. */
export function withWaitingSteers(thread: Thread, waiting: readonly WaitingMessage[]): Thread {
    const live = liveTurn(thread);
    const steers = waiting.filter((w) => w.delivery === 'steer');
    if (!live || !steers.length) return thread;
    const messages = shownMessages(thread);
    const shown = new Set(messages.flatMap((e) => (e.steerOperationId ? [e.steerOperationId] : [])));
    const sending = live.parts.flatMap((p) => (p.kind === 'user' && p.entry.pending && !p.entry.steerOperationId ? [words(p.entry.text)] : []));
    const untaken = lessSending(
        steers.filter((w) => !shown.has(w.operationId)),
        sending
    );
    if (!untaken.length) return thread;
    const turn: TurnEntry = { ...live, parts: [...live.parts, ...untaken.map((w) => ({ kind: 'user' as const, entry: steerEntry(w) }))] };
    return { ...thread, entries: thread.entries.map((e) => (e === live ? turn : e)) };
}

function steerEntry(w: WaitingMessage): UserEntry {
    const read = readMessage(w.text);
    return {
        kind: 'user',
        key: `waiting:${w.operationId}`,
        id: null,
        text: read.text,
        references: read.references,
        at: w.createdAt?.getTime() ?? 0,
        files: [],
        operationId: null,
        author: authorOf(w.author),
        via: null,
        trigger: null,
        chat: null,
        command: null,
        subagent: w.subagent,
        channel: null,
        steer: true,
        steerOperationId: w.operationId,
        pending: true,
    };
}
