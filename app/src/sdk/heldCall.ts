// A call NoClick holds for the account's owner, as the screen that made it reads it (the gate's 402
// `approval_required`) and words it: where the approval went, how it ended. Plain functions, for the web and a native
// app; following one to its end is held.ts'.
import { ApprovalRequired, type JsonObject } from 'noclick';

/** A held call, as the screen that made it reads it from the 402. */
export interface HeldCall {
    approvalId: string;
    /** The held call itself: NoClick makes it once the owner approves. */
    operationId: string;
    /** Where the owner was sent the link: `whatsapp`, `imessage`, `email`; `web` alone when the card in the chat they
     *  were watching was it; none when it reached nobody. */
    sentTo: string[];
    /** Who else answers it, when the account's settings route it to someone other than the owner. */
    approver: string | null;
    /** What the call does, in the gate's words. */
    summary: string | null;
    /** `awaiting_approval`, or `approved` when it was approved already and runs now. */
    status: string;
}

/** The held call `error` is, or null for any other error (an approval of something else, which has no call to run). */
export function heldCallOf(error: unknown): HeldCall | null {
    if (!(error instanceof ApprovalRequired)) return null;
    const details = error.details as JsonObject;
    const operationId = typeof details.operation_id === 'string' ? details.operation_id : null;
    const approvalId = error.approvalId;
    if (!operationId || !approvalId) return null;
    const approver = details.approver && typeof details.approver === 'object' ? (details.approver as JsonObject) : null;
    return {
        approvalId,
        operationId,
        sentTo: Array.isArray(details.sent_to) ? details.sent_to.filter((app): app is string => typeof app === 'string') : [],
        approver: approver ? String(approver.name ?? approver.kind ?? 'someone the account named') : null,
        summary: typeof details.summary === 'string' ? details.summary : null,
        status: typeof details.status === 'string' ? details.status : 'awaiting_approval',
    };
}

const SENT_ON: Record<string, string> = { whatsapp: 'on WhatsApp', imessage: 'by iMessage', email: 'by email' };

/** Where the approval went, as a person reads it: "Sent to the account's owner to approve, by email." */
export function sentWords(held: HeldCall): string {
    if (held.approver) return `Sent to ${held.approver} to approve.`;
    if (held.sentTo.length === 1 && held.sentTo[0] === 'web') return 'Sent to the account’s owner to approve, on its card in their NoClick chat.';
    const ways = held.sentTo.map((app) => SENT_ON[app] ?? `on ${app}`);
    if (!ways.length) return 'NoClick couldn’t reach the account’s owner, so it waits for them to approve it signed in to NoClick.';
    return `Sent to the account’s owner to approve, ${ways.join(' and ')}.`;
}

export type HeldPhase = 'waiting' | 'running' | 'done' | 'declined' | 'expired' | 'canceled' | 'failed';

export interface HeldState {
    phase: HeldPhase;
    /** Once done: the call's own answer (its HTTP status and body). */
    status?: number;
    response?: unknown;
    /** Once it ended any other way: why, in NoClick's words. */
    message?: string;
}

const ENDED = new Set<HeldPhase>(['done', 'declined', 'expired', 'canceled', 'failed']);

/** Whether `state` is where the call ended. */
export const settled = (state: HeldState | null): boolean => !!state && ENDED.has(state.phase);

export interface HeldWords {
    /** What the call does, as the screen names it ("Buy +1 567 483 3618"). */
    what: string;
    /** Said once it's done ("+1 567 483 3618 is yours"); "<what>: done" by default. */
    done?: string;
}

/** What a screen says of `held` at `state` (null: just held). */
export function heldLines(held: HeldCall, state: HeldState | null, words: HeldWords): { title: string; text?: string } {
    switch (state?.phase ?? 'waiting') {
        case 'waiting':
            return { title: `${words.what}: waiting for approval`, text: `${sentWords(held)} It goes ahead once they approve it.` };
        case 'running':
            return { title: `${words.what}: approved`, text: 'NoClick is doing it now.' };
        case 'done':
            return { title: words.done ?? `${words.what}: done` };
        default:
            return { title: `${words.what}: not done`, text: state?.message };
    }
}
