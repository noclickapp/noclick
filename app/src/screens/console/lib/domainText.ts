// A domain in words, for the console's domains pages, Resources and a native app: the day it renews or expires, how
// it came to the account, and its status at a glance.
import type { Domain } from 'noclick';
import type { StatusLook } from '@/screens/console/lib/status';

const DAY_MS = 86_400_000;

/** `Sep 1, 2027`: registration dates are days, and a year out needs its year. */
export function dayLabel(value: Date | null | undefined): string {
    if (!value) return '—';
    return value.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

/** `a year`, `2 years`. */
export function yearsLabel(years: number): string {
    return years === 1 ? 'a year' : `${years} years`;
}

/** How often a renewal of `years` comes round: `a year`, `every 2 years`. */
export function everyLabel(years: number): string {
    return years === 1 ? 'a year' : `every ${years} years`;
}

/** Whole days from `now` until `value` (negative once past). */
export function daysUntil(value: Date | null | undefined, now: number): number | null {
    return value ? Math.ceil((value.getTime() - now) / DAY_MS) : null;
}

export function domainLook(domain: Pick<Domain, 'status' | 'source' | 'expiresAt'>, now: number): StatusLook {
    switch (domain.status) {
        case 'awaiting_human':
            return { label: 'Waiting', reason: 'approval', glyph: 'waiting', tone: 'ink' };
        case 'registering':
            return { label: 'Registering', glyph: 'filled', tone: 'ink' };
        case 'transferring_in':
            return { label: 'Transferring in', glyph: 'filled', tone: 'ink' };
        case 'pending_dns':
            // Bought: NoClick is setting its DNS up. Connected: waiting on the person's records.
            return domain.source === 'bought' ? { label: 'Configuring DNS', glyph: 'filled', tone: 'ink' } : { label: 'Pending DNS', glyph: 'waiting', tone: 'ink' };
        case 'active':
            return { label: 'Active', glyph: 'check', tone: 'ink' };
        case 'registrant_unverified':
            return { label: 'Registrant unverified', glyph: 'waiting', tone: 'ink' };
        case 'expiring': {
            const days = daysUntil(domain.expiresAt, now);
            return { label: 'Expiring', reason: days !== null && days >= 0 ? `in ${days}d` : null, glyph: 'waiting', tone: 'ink' };
        }
        case 'expired':
            return { label: 'Expired', glyph: 'muted', tone: 'muted' };
        case 'transferring_out':
            return { label: 'Transferring out', glyph: 'filled', tone: 'ink' };
        case 'failed':
            return { label: 'Failed', glyph: 'cross', tone: 'failure' };
        default:
            return { label: domain.status ?? 'Unknown', glyph: 'filled', tone: 'ink' };
    }
}

export function sourceLabel(domain: Pick<Domain, 'source'>): string {
    return domain.source === 'bought' ? 'Bought' : domain.source === 'transferred' ? 'Transferred' : 'Connected';
}

/** Registered through NoClick (bought or transferred in), so it renews and transfers out here. */
export function registeredHere(domain: Pick<Domain, 'source'>): boolean {
    return domain.source !== 'connected';
}
