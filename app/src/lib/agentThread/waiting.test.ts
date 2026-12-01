// What waits to reach an agent, beside what a page sent itself: each message drawn once, on its row under the box (a
// queued one) or in the turn under way (a steer), until the thread holds it.
import { describe, expect, it } from 'vitest';
import type { WaitingMessage } from 'noclick';
import { liveTurn, runningTurn, sent, started, steered, type Thread } from './thread';
import { queuedRows, withWaitingSteers, type Queued } from './waiting';

const AT = Date.parse('2026-11-14T09:00:00Z');

const waiting = (operationId: string, text: string, delivery: 'queue' | 'steer' = 'queue', s = 0): WaitingMessage => ({
    operationId,
    delivery,
    text,
    command: null,
    subagent: null,
    author: { type: 'account', id: null, name: 'Rowan Hale' },
    createdAt: new Date(AT + s * 1000),
    raw: {},
});

/** A thread whose turn `op-1` is at work. */
const working: Thread = { entries: [runningTurn('op-1', AT)], requests: {} };

const texts = (rows: Queued[]) => rows.map((q) => [q.text, q.operationId, q.waiting]);

describe('queued rows', () => {
    it('draws what NoClick holds once beside what this page queued, oldest first', () => {
        const own: Queued = { key: 'sent:1', text: 'And the customers', command: null, operationId: 'op-3', at: AT + 5000, waiting: false };
        const rows = queuedRows([own], [waiting('op-2', 'Then email the team', 'queue', 1), waiting('op-3', 'And the customers', 'queue', 5)], working, new Set());
        expect(texts(rows)).toEqual([
            ['Then email the team', 'op-2', true],
            ['And the customers', 'op-3', true],
        ]);
    });

    it('leaves out one this page is still sending, one whose turn the thread shows, and one being taken back', () => {
        const sending: Queued = { key: 'sent:1', text: 'And the customers', command: null, operationId: null, at: AT, waiting: false };
        // Sent as a plain message and answered: its entry carries the operation NoClick has waiting.
        const shown = started(sent(working, 'sent:2', 'Run the report', [], AT, {}), 'sent:2', 'op-4');
        const rows = queuedRows([sending], [waiting('op-3', 'And the customers'), waiting('op-4', 'Run the report'), waiting('op-5', 'Never mind')], shown, new Set(['op-5']));
        expect(texts(rows)).toEqual([['And the customers', null, false]]);
    });

    it('matches what’s still sending by its words one for one, the newest first, and keeps a row NoClick holds in its order', () => {
        // This page is sending "Deploy it"; another tab queued the same words before it.
        const sending: Queued = { key: 'sent:1', text: 'Deploy it', command: null, operationId: null, at: AT + 9000, waiting: false };
        const rows = queuedRows([sending], [waiting('op-2', 'Deploy it', 'queue', 1), waiting('op-3', 'Deploy it', 'queue', 4)], working, new Set());
        expect(texts(rows)).toEqual([
            ['Deploy it', 'op-2', true],
            ['Deploy it', null, false],
        ]);
        // Answered, it's ordered by when NoClick took it, not by this browser's clock.
        const answered: Queued = { ...sending, operationId: 'op-3', at: AT + 60_000 };
        const later = queuedRows([answered], [waiting('op-2', 'Deploy it', 'queue', 1), waiting('op-3', 'Deploy it', 'queue', 4), waiting('op-4', 'Then tag it', 'queue', 9)], working, new Set());
        expect(later.map((q) => [q.operationId, q.at - AT])).toEqual([
            ['op-2', 1000],
            ['op-3', 4000],
            ['op-4', 9000],
        ]);
    });

    it('draws a command as its line, and its words without the line naming what they point at', () => {
        const command = { ...waiting('op-2', '/review'), command: { name: 'review', arguments: 'main' } };
        const about = waiting('op-3', 'Why did this fail?\n\n(About the automation “Morning brief” (workflow wf-1).)');
        expect(queuedRows([], [command, about], working, new Set()).map((q) => q.text)).toEqual(['/review main', 'Why did this fail?']);
    });
});

describe('steers the turn hasn’t taken', () => {
    const steersOf = (thread: Thread) => liveTurn(thread)!.parts.flatMap((p) => (p.kind === 'user' ? [[p.entry.text, p.entry.pending, p.entry.steer]] : []));

    it('are drawn in the turn under way until it holds their words', () => {
        const read = [waiting('op-a1', 'Use the staging database', 'steer'), waiting('op-a2', 'And skip the e2e suite', 'steer')];
        expect(steersOf(withWaitingSteers(working, read))).toEqual([
            ['Use the staging database', true, true],
            ['And skip the e2e suite', true, true],
        ]);
        // This page sent one of them itself: it isn't drawn twice.
        const mine = sent(working, 'sent:1', 'Use the staging database', [], AT, { steer: true });
        expect(steersOf(withWaitingSteers(mine, read))).toEqual([
            ['Use the staging database', true, true],
            ['And skip the e2e suite', true, true],
        ]);
        // Two steers in the same words are two; once NoClick answered this page's send, it's matched by its operation.
        const same = [waiting('op-a1', 'yes', 'steer'), waiting('op-a2', 'yes', 'steer')];
        expect(steersOf(withWaitingSteers(working, same))).toEqual([
            ['yes', true, true],
            ['yes', true, true],
        ]);
        const answered = steered(sent(working, 'sent:1', 'yes', [], AT, { steer: true }), 'sent:1', 'op-a2');
        expect(steersOf(withWaitingSteers(answered, same))).toEqual([
            ['yes', true, true],
            ['yes', true, true],
        ]);
        // A queued message is no steer, and with no turn at work there's nothing to steer.
        expect(withWaitingSteers(working, [waiting('op-2', 'Then email the team')])).toBe(working);
        const idle: Thread = { entries: [], requests: {} };
        expect(withWaitingSteers(idle, read)).toBe(idle);
    });
});
