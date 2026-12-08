// The monthly spending cap's rules and words: the cap as read and how a change is saved, what a cap may be, what the
// row says of it, its button, and how a draft is judged before it's saved. Free of the DOM, so a native app holds the
// cap to the same rules as the web.
import { formatFunds } from '@/lib/formatters';
import { money } from '@/screens/usage/derive';

export const MIN_CAP_USD = 1;
export const MAX_CAP_USD = 1_000_000;

export interface SpendCapState {
    /** Whole dollars a billing period; null where none is set. */
    capUsd: number | null;
    /** Charged so far this period, as Settings → Usage totals it. */
    spentUsd: number;
    periodStart: string;
    resetsAt: string;
    reached: boolean;
    /** Whether this person pays, and so sets it; else who does. */
    payer: { self: true } | { self: false; name: string };
}

/** The cap as its reader read it, and how a change is saved. */
export interface SpendCapControl {
    state: SpendCapState | null;
    loadError: string | null;
    saving: boolean;
    error: string | null;
    setError: (error: string | null) => void;
    /** Whole dollars, or null to remove it. True once saved. */
    save: (capUsd: number | null) => Promise<boolean>;
    refresh: () => Promise<void>;
}

/** Where someone who may only lower the cap (one of the account's keys) raises or removes it: NoClick's own page. */
export interface LowerOnly {
    raiseAt: string;
}

/** The day a period resets, as the cap says it: "December 1". */
export function capDay(iso: string): string {
    return new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
}

/** The draft as a cap the rules allow, or why not. */
export function checkCap(draft: string): { capUsd: number } | { error: string } {
    const capUsd = Number(draft);
    if (!draft.trim() || !Number.isInteger(capUsd) || capUsd < MIN_CAP_USD || capUsd > MAX_CAP_USD) {
        return { error: `Enter whole dollars from ${formatFunds(MIN_CAP_USD)} to ${formatFunds(MAX_CAP_USD)}.` };
    }
    return { capUsd };
}

/** How far this period's spending is toward the cap, from 0 to 1 (0 with no cap). */
export function capShare(state: Pick<SpendCapState, 'capUsd' | 'spentUsd'>): number {
    return state.capUsd ? Math.min(1, state.spentUsd / state.capUsd) : 0;
}

/** What the cap's row says of it: a sentence, whether it's a warning (the payer reached it), and whether a meter of
 *  this period's spending goes under it. */
export function capSummary(state: SpendCapState): { text: string; warning: boolean; meter: boolean } {
    const spent = money(state.spentUsd);
    const of = state.capUsd !== null ? `${spent} of ${formatFunds(state.capUsd)} spent this period` : null;
    if (!state.payer.self) {
        return { text: `${of ? `${of}. ` : 'No cap. '}Set by ${state.payer.name}, who pays for this workspace’s work.`, warning: false, meter: state.capUsd !== null };
    }
    if (state.capUsd === null) return { text: `No cap. ${spent} spent this period.`, warning: false, meter: false };
    if (state.reached) {
        return {
            text: `You’ve hit your ${formatFunds(state.capUsd)} monthly cap (${spent} spent). Work that costs money waits until it resets on ${capDay(state.resetsAt)}.`,
            warning: true,
            meter: true,
        };
    }
    return { text: `${of} · resets ${capDay(state.resetsAt)}`, warning: false, meter: true };
}

/** The row's button: change it here (its words, and whether it leads), raise it on NoClick (one who may only lower it,
 *  once it's reached), or none where someone else pays. */
export function capAction(state: SpendCapState, lowerOnly: LowerOnly | null): { kind: 'edit'; label: string; primary: boolean } | { kind: 'raise_on_noclick'; label: string; href: string } | null {
    if (!state.payer.self) return null;
    if (lowerOnly && state.reached) return { kind: 'raise_on_noclick', label: 'Raise it on NoClick', href: lowerOnly.raiseAt };
    return { kind: 'edit', label: state.capUsd === null ? 'Set a cap' : state.reached ? 'Raise cap' : 'Change', primary: state.reached };
}

/** A draft as the dialog judges it: the cap it makes (or why not), whether it raises a cap that only its owner raises,
 *  whether it's at or under what's already spent, the note that says so, and whether it can be saved. */
export interface CapDraft {
    checked: ReturnType<typeof checkCap>;
    raises: boolean;
    atOrUnder: boolean;
    note: { text: string; tone: 'alert' | 'status' } | null;
    canSave: boolean;
}

export function judgeCapDraft(state: SpendCapState, draft: string, lowerOnly: boolean): CapDraft {
    const checked = checkCap(draft);
    // Above the cap in place: only its owner raises it.
    const raises = lowerOnly && 'capUsd' in checked && state.capUsd !== null && checked.capUsd > state.capUsd;
    const atOrUnder = 'capUsd' in checked && checked.capUsd <= state.spentUsd;
    const note: CapDraft['note'] =
        draft && 'error' in checked
            ? { text: checked.error, tone: 'alert' }
            : raises
              ? { text: 'This app lowers the cap, or sets one where there’s none. The account’s owner raises it on NoClick.', tone: 'alert' }
              : atOrUnder
                ? { text: `That’s at or under the ${money(state.spentUsd)} already spent this period, so work that costs money stops as soon as you save.`, tone: 'status' }
                : null;
    return { checked, raises, atOrUnder, note, canSave: !('error' in checked) && !raises };
}

/** What the dialog says of this period, under the draft. */
export function capFootnote(state: Pick<SpendCapState, 'spentUsd' | 'resetsAt'>): string {
    return `${money(state.spentUsd)} spent so far this period, which resets on ${capDay(state.resetsAt)}. What you already have, like numbers and domains, keeps renewing, and published sites keep serving up to twice the cap.`;
}

/** What the dialog says reaching the cap does. */
export function capConsequence(lowerOnly: boolean): string {
    return lowerOnly
        ? 'Once this period’s spending reaches it, work that costs money stops until the period resets or the account’s owner raises it.'
        : 'Once this period’s spending reaches it, work that costs money stops until the period resets or you raise it.';
}
