// Settings → Plan and billing, in words: the account's spending cap as the account reads it, and what's left to spend.
// Free of the DOM, so a native app reads the plan and balance the same way.
import type { AccountCap } from 'noclick';
import type { AccountView } from '@/sdk/owner';
import { money } from '@/screens/usage/derive';
import type { SpendCapState } from './spendCapRules';

/** The cap as the account reads it: its own period where one is set, else the period the account's month is. */
export function capStateOf(cap: AccountCap | null, month: AccountView['month']): SpendCapState {
    const capUsd = cap?.capUsd ?? null;
    return {
        capUsd,
        spentUsd: cap?.spentUsd ?? month.spent_usd,
        periodStart: cap?.periodStart?.toISOString() ?? month.period_start,
        resetsAt: cap?.resetsAt?.toISOString() ?? month.resets_at,
        reached: capUsd !== null && cap?.reached === true,
        payer: { self: true },
    };
}

/** What's left to spend: the balance as the account reads it, and the parts of it that were added and that are
 *  NoClick's credit (the one every account starts with). */
export function balanceLine(balance: AccountView['balance']): string {
    if (balance.unlimited) return 'No limit on this account.';
    if (balance.remaining_usd === null) return 'Not known right now.';
    const added = balance.funds_usd ? ` · ${money(balance.funds_usd)} of it added` : '';
    const credit = balance.credit_usd ? ` · ${money(balance.credit_usd)} of it credit from NoClick` : '';
    return `${money(balance.remaining_usd)} left${added}${credit}`;
}
