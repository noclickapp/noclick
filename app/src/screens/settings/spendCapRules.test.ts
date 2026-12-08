// The monthly spending cap's rules, as any screen reads them: what a cap may be, what the row says of it for whoever
// pays and whoever doesn't, its one button, and how a draft is judged before it's saved (a key only lowers it).
import { describe, expect, it } from 'vitest';
import { capAction, capSummary, checkCap, judgeCapDraft, type SpendCapState } from './spendCapRules';

const STATE: SpendCapState = {
    capUsd: 50,
    spentUsd: 12.4,
    periodStart: '2026-11-01T00:00:00Z',
    resetsAt: '2026-12-01T00:00:00Z',
    reached: false,
    payer: { self: true },
};

describe('the spending cap', () => {
    it('takes whole dollars from $1 to $1,000,000', () => {
        expect(checkCap('25')).toEqual({ capUsd: 25 });
        expect(checkCap('1000000')).toEqual({ capUsd: 1_000_000 });
        for (const draft of ['', ' ', '0', '1000001', '2.5']) expect(checkCap(draft)).toEqual({ error: 'Enter whole dollars from $1 to $1,000,000.' });
    });

    it('says what was spent against it, when it resets, and when it was hit', () => {
        expect(capSummary(STATE)).toEqual({ text: '$12.40 of $50 spent this period · resets December 1', warning: false, meter: true });
        expect(capSummary({ ...STATE, capUsd: null })).toEqual({ text: 'No cap. $12.40 spent this period.', warning: false, meter: false });
        expect(capSummary({ ...STATE, spentUsd: 50.2, reached: true })).toEqual({
            text: 'You’ve hit your $50 monthly cap ($50.20 spent). Work that costs money waits until it resets on December 1.',
            warning: true,
            meter: true,
        });
    });

    it('names who sets it where someone else pays, and offers them nothing to change', () => {
        const theirs = { ...STATE, payer: { self: false as const, name: 'Ana Ortiz' } };
        expect(capSummary(theirs).text).toBe('$12.40 of $50 spent this period. Set by Ana Ortiz, who pays for this workspace’s work.');
        expect(capSummary({ ...theirs, capUsd: null })).toMatchObject({ text: 'No cap. Set by Ana Ortiz, who pays for this workspace’s work.', meter: false });
        expect(capAction(theirs, null)).toBeNull();
    });

    it('offers setting, changing or raising it, and one who may only lower it its raise on NoClick once it’s hit', () => {
        expect(capAction({ ...STATE, capUsd: null }, null)).toEqual({ kind: 'edit', label: 'Set a cap', primary: false });
        expect(capAction(STATE, null)).toEqual({ kind: 'edit', label: 'Change', primary: false });
        expect(capAction({ ...STATE, reached: true }, null)).toEqual({ kind: 'edit', label: 'Raise cap', primary: true });
        expect(capAction({ ...STATE, reached: true }, { raiseAt: 'https://noclick.test/billing' })).toEqual({
            kind: 'raise_on_noclick',
            label: 'Raise it on NoClick',
            href: 'https://noclick.test/billing',
        });
    });

    it('judges a draft before it’s saved: a key can’t raise it, and a cap under what’s spent stops work at once', () => {
        expect(judgeCapDraft(STATE, '', false)).toMatchObject({ note: null, canSave: false });
        expect(judgeCapDraft(STATE, '80', false)).toMatchObject({ raises: false, note: null, canSave: true });
        expect(judgeCapDraft(STATE, '80', true)).toMatchObject({
            raises: true,
            canSave: false,
            note: { tone: 'alert', text: 'This app lowers the cap, or sets one where there’s none. The account’s owner raises it on NoClick.' },
        });
        expect(judgeCapDraft(STATE, '10', true)).toMatchObject({
            atOrUnder: true,
            canSave: true,
            note: { tone: 'status', text: 'That’s at or under the $12.40 already spent this period, so work that costs money stops as soon as you save.' },
        });
        expect(judgeCapDraft({ ...STATE, capUsd: null }, '500', true)).toMatchObject({ raises: false, canSave: true });
    });
});
