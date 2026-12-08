// What Connections knows of an account beyond its words: what keeps it from working (a check this session counts too),
// what its tile says, what a search finds it by, and what its page offers to whom (only its owner renames, reconnects
// or deletes it). Free of the DOM, so a native app judges accounts the same way.
import { fuzzyFilter } from '@/lib/fuzzySearch';
import { movedFrom, type MovedFrom } from '@/lib/movedFrom';
import { accountSubtitle, problemNote, sharerOf } from './accountWords';
import type { ConnectedAccount } from './model';
import type { ProbeAsk } from './probe';
import { probeRejected, type ConnectionProbe } from './proofWords';

/** What a tile says of an account. */
export interface AccountFacts {
    /** Its app, else its kind of key. */
    app: string;
    /** What tells it apart from another of its app's: its login or email, else its name or when it was added. */
    line: string;
    /** Who shared it, where it's shared with you. */
    sharer?: string | null;
    /** The computer an agent's move brought it from. */
    movedFrom?: MovedFrom | null;
    /** What keeps it from working, when something is known to. */
    problem?: string;
}

/** What keeps it from working: what's known of it, else its provider turning it down when checked this session (as
 *  definitive as a revocation). */
export function accountProblem(account: Pick<ConnectedAccount, 'problem' | 'app'>, probe?: ConnectionProbe): string | undefined {
    return account.problem ?? (probe?.status === 'done' && probe.result.reachable === false ? `${account.app} turned it down` : undefined);
}

/** What a tile says of an account, given its last check this session. One an agent's move brought over says so, so
 *  it's found to take its access away. */
export function accountTileFacts(account: ConnectedAccount, probe?: ConnectionProbe): AccountFacts {
    return {
        app: account.app,
        line: account.line,
        sharer: account.source === 'shared' ? sharerOf(account.credential) : null,
        movedFrom: movedFrom(account.credential.metadata?.moved_from),
        problem: accountProblem(account, probe),
    };
}

/** The line under a working account's app: whose it is, the account, and where it moved from. */
export function accountDetail(facts: Pick<AccountFacts, 'sharer' | 'line' | 'movedFrom'>): string {
    return [facts.sharer, facts.line, facts.movedFrom ? `moved from ${facts.movedFrom.host ?? 'a computer'}` : null].filter(Boolean).join(' · ');
}

/** What a tile opening the account reads aloud. */
export function accountLabel(facts: Pick<AccountFacts, 'app' | 'line'>): string {
    return `${facts.app}, ${facts.line}`;
}

/** How to connect it again: only its owner reconnects an account. */
export function reconnectOf(account: Pick<ConnectedAccount, 'source' | 'reconnect'>): (() => void) | undefined {
    return account.source === 'connected' ? account.reconnect : undefined;
}

/** `accounts` that match `query`, best first, by their app (and its other names), the account, its name and who shared
 *  it; all of them, as they are, for no query. */
export function filterAccounts<A extends Pick<ConnectedAccount, 'app' | 'aliases' | 'line' | 'credential'>>(accounts: A[], query: string): A[] {
    return fuzzyFilter(accounts, query, (a) => [
        { text: a.app.toLowerCase(), weight: 1, fuzzy: true },
        ...(a.aliases ?? []).map((alias) => ({ text: alias.toLowerCase(), weight: 1, fuzzy: true })),
        { text: a.line.toLowerCase(), weight: 0.9, fuzzy: true },
        { text: a.credential.name.toLowerCase(), weight: 0.8, fuzzy: true },
        { text: (sharerOf(a.credential) ?? '').toLowerCase(), weight: 0.5, fuzzy: false },
    ]);
}

/** How its page asks its provider about it: not once it stopped working (nothing can load it at run time then). */
export function accountCheck(account: Pick<ConnectedAccount, 'credential' | 'check'>): ProbeAsk | undefined {
    return account.credential.revoked_at ? undefined : account.check;
}

/** What an account's page offers, and to whom. */
export interface AccountPageFacts {
    /** It's yours: you rename, reconnect and delete it. */
    owner: boolean;
    /** It stopped working: there's nothing to check. */
    revoked: boolean;
    /** Its provider turned it down when last checked. */
    rejected: boolean;
    moved: MovedFrom | null;
    /** The line under its name. */
    subtitle: string;
    /** Connects it again (its owner's alone). */
    reconnect?: () => void;
    /** Where Reconnect stands, once: beside what keeps it from working, beside its provider's refusal, else quietly in
     *  the header; none where it isn't yours to reconnect. */
    reconnectIn: 'problem' | 'proof' | 'header' | null;
    canRename: boolean;
    /** Delete it (and Remove a moved one). */
    canDelete: boolean;
    /** Under what keeps it from working, where something does. */
    problemNote: string | null;
}

/** What `account`'s page offers, given its last check. */
export function accountPageFacts(account: ConnectedAccount, probe?: ConnectionProbe): AccountPageFacts {
    const owner = account.source === 'connected';
    const rejected = probeRejected(probe);
    const reconnect = reconnectOf(account);
    return {
        owner,
        revoked: !!account.credential.revoked_at,
        rejected,
        moved: movedFrom(account.credential.metadata?.moved_from),
        subtitle: accountSubtitle(account),
        reconnect,
        reconnectIn: !reconnect ? null : account.problem ? 'problem' : rejected ? 'proof' : 'header',
        canRename: owner && !!account.rename,
        canDelete: owner && !!account.deletes,
        problemNote: account.problem ? problemNote(owner) : null,
    };
}
