// A page's start code, as the setup page draws one for a visitor who hasn't signed up (StartCode, keyless): made in the
// copy's click, kept in this browser so a reload follows it, read again each time its room says it went further, and
// the account it made claimed with the person's email. The code is the page's capability, so its reads and claims send
// it and nothing else.
import { useEffect, useMemo, useState } from 'react';
import { NoClick, StartCode, type StartCodeClaim, type StartCodeStatus } from 'noclick';
import { invalidateV1, useV1 } from '@/sdk/useV1';
import type { CodeProgress, CodeSource } from '@/screens/chat/cards/localSetup';

/** Where a start code's calls go (`NOCLICK_API_URL`'s default where none), and a custom fetch (a lab's). */
export interface StartCodeWhere {
    baseUrl?: string;
    fetch?: typeof fetch;
}

/** Follows a start code as it goes further: calls `moved` each time, until the returned function stops it. By default
 *  its room (StartCode.join); a lab follows nothing. */
export type FollowCode = (code: StartCode, moved: () => void) => () => void;

const followRoom: FollowCode = (code, moved) => {
    const stop = new AbortController();
    void code
        .join({ signal: stop.signal })
        .then((room) => room.on('event', moved))
        .catch((err: unknown) => {
            // Read once, still: the page shows where it stood, and a page coming back into view reads it again.
            if (!stop.signal.aborted) console.warn('start code: not following it live', err);
        });
    return () => stop.abort();
};

const progressOf = (status: StartCodeStatus): CodeProgress => ({
    status: status.status,
    expires_at: status.expiresAt?.toISOString() ?? new Date(0).toISOString(),
    redeemed_at: status.redeemedAt?.toISOString() ?? null,
    mcp_reached_at: status.mcpReachedAt?.toISOString() ?? null,
    apps: status.apps,
    claimed_at: status.claimedAt?.toISOString() ?? null,
});

/** A start code for a page's visitor: `visitor` says their analytics id as the code is made (their funnel follows the
 *  code past the copy), and copying the prompt accepts NoClick's Terms, which the page says beside it. */
export function startCodeSource(where: StartCodeWhere, { visitor, follow = followRoom }: { visitor?: () => string | null; follow?: FollowCode } = {}): CodeSource {
    // The reads' cache owner: an anonymous client, never one holding a key.
    const owner = new NoClick({ apiKey: '', baseUrl: where.baseUrl, fetch: where.fetch });
    return {
        kind: 'start',
        mint: async (setup, named) => {
            const made = await StartCode.create({
                ...where,
                source: setup.source,
                page: setup.page ?? undefined,
                harness: setup.client ?? undefined,
                agent: named ?? undefined,
                apps: setup.apps.map((a) => a.integration),
                visitor: visitor?.() ?? undefined,
                acceptTerms: true,
            });
            return { id: made.id, code: made.code, expires_at: made.expiresAt?.toISOString() ?? new Date(0).toISOString() };
        },
        // The page reads a start code by the code itself, so that's what it keeps.
        keep: (made) => made.code,
        useCode: function useStartCode(code) {
            const key = code ? `setup:start_code:${code}` : null;
            useEffect(() => (code ? follow(new StartCode(code, where), () => invalidateV1(`setup:start_code:${code}`)) : undefined), [code]);
            return useV1(key, async () => progressOf(await new StartCode(code!, where).get()), { client: owner });
        },
        useApps: function useCodeApps(apps, read) {
            if (!read?.apps) return undefined;
            const held = read.apps;
            return Object.fromEntries(apps.map((app) => [app, held.some((a) => a.integration === app && a.connected)]));
        },
    };
}

/** Claiming the account a start code made: `send` mails a code to the email, `confirm` takes it back. */
export function useStartCodeClaim(code: string | null, where: StartCodeWhere) {
    const [email, setEmail] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const [claimed, setClaimed] = useState<StartCodeClaim | null>(null);
    const start = useMemo(() => (code ? new StartCode(code, where) : null), [code, where]);
    const run = async (work: () => Promise<void>) => {
        setBusy(true);
        setError(null);
        try {
            await work();
        } catch (err) {
            setError(err);
        } finally {
            setBusy(false);
        }
    };
    return {
        /** Where the code went, once sent. */
        email,
        busy,
        error,
        /** The account claimed: the person's now, or folded into theirs (`merged`), with what it has to start. */
        claimed,
        send: (to: string) =>
            run(async () => {
                if (!start) return;
                const sent = await start.claim(to);
                setEmail(sent.email || to);
            }),
        confirm: (typed: string) =>
            run(async () => {
                if (!start) return;
                setClaimed(await start.confirmClaim(typed));
                if (code) invalidateV1(`setup:start_code:${code}`);
            }),
        /** Another email: the code goes there instead. */
        again: () => {
            setEmail(null);
            setError(null);
        },
    };
}

export type StartCodeClaimer = ReturnType<typeof useStartCodeClaim>;
