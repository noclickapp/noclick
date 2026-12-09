// Setting NoClick up in a coding agent on someone's own computer, as one implementation the chat's card
// (LocalSetupCard) and the setup page an agents page or /mcp opens (screens/setup/LocalSetupPage) both draw: the prompt,
// which names NoClick's setup guide and carries a one-time code made in the copy's click; the code followed as its key
// signs in and reaches NoClick's MCP server, and the apps as each connects; and the steps saying how far it went. Where
// the code comes from is a `CodeSource`: the signed-in account's setup codes (`setupCodeSource`), or a page's start code
// for a visitor who hasn't signed up, which makes their account as their agent uses it (screens/setup/startCode). The
// code this browser made last is kept under the setup's own id, so after a reload it's followed where it was.
import { useEffect, useState, type ReactNode } from 'react';
import { NotFound, type NoClick } from 'noclick';
import type { LocalSetupApp, LocalSetupRef } from '@/lib/agentThread/thread';
import { useNow } from '@/lib/clock';
import { useWorkFrames } from '@/sdk/live';
import { createSetupCode, getSetupCode } from '@/sdk/owner';
import { invalidateV1, useV1 } from '@/sdk/useV1';
import { listOf, type Step } from '@/ui/chat/primitives';
import { useSetupCodeCopy } from '@/screens/console/hooks/useSetupCodeCopy';
import { setupGuideUrl } from '@/screens/console/lib/site';
import { localSetupPrompt } from '@/screens/console/lib/snippets';
import { useConnections } from '@/screens/work/newAgent/catalog';
import { guideFor } from './McpConnectSteps';

/** Where this browser keeps the code a setup made last, by the setup's own id. */
export const KEPT_CODE = 'noclick:local-setup:';

/** A code as it's made: what this browser keeps of it, the code the prompt carries (shown once), when it lapses. */
export interface MadeCode {
    id: string;
    code: string;
    expires_at: string;
}

/** How far a code went, as either kind's read answers it: waiting to be used, used or lapsed, when its key was handed
 *  over and first reached NoClick's MCP server. A page's start code also says which of its apps its account holds and
 *  when a person claimed that account. */
export interface CodeProgress {
    status: 'waiting' | 'used' | 'expired';
    expires_at: string;
    redeemed_at: string | null;
    mcp_reached_at: string | null;
    apps?: { integration: string; connected: boolean }[];
    claimed_at?: string | null;
}

/** Where a setup's code comes from, and how it's followed. */
export interface CodeSource {
    /** A `setup` code signs in to the account that made it; a `start` code makes the person's account. */
    kind: 'setup' | 'start';
    /** Makes a code, inside the copy's click; `named` is the coding agent it's for, as the page names it. */
    mint(setup: LocalSetupRef, named: string | null): Promise<MadeCode>;
    /** What this browser keeps of a code it made, to follow it after a reload: a setup code's id, or a start code itself
     *  (the page's only way to read one). */
    keep(made: MadeCode): string;
    /** How far the kept code went, read again as it moves. A hook. */
    useCode(kept: string | null): { data?: CodeProgress; error?: unknown };
    /** Whether the code's account holds an account of each app (by the name `noclick connect` takes), read live;
     *  undefined until known. A hook. */
    useApps(apps: readonly string[], read: CodeProgress | undefined): Record<string, boolean> | undefined;
}

function keptCode(setupId: string): string | null {
    try {
        return localStorage.getItem(KEPT_CODE + setupId);
    } catch {
        return null;
    }
}

function keepCode(setupId: string, kept: string): void {
    try {
        localStorage.setItem(KEPT_CODE + setupId, kept);
    } catch {
        // Followed for this visit still; after a reload it offers a new prompt.
    }
}

export const at = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : undefined);

/** The signed-in account's setup codes (POST /v1/cli/setup_codes), each named for the coding agent it's for and recording
 *  where it was picked, read again on their `setup_code` frames and as the page comes back into view; its apps are the
 *  account's own connections, as Work reads them (again on their frames). */
export function setupCodeSource(client: NoClick): CodeSource {
    return {
        kind: 'setup',
        mint: (setup, named) =>
            createSetupCode(client, { name: `${named ?? 'Coding agent'} on your computer`, source: setup.source, page: setup.page ?? undefined }),
        keep: (made) => made.id,
        useCode: function useSetupCode(codeId) {
            const key = codeId ? `chat:setup_codes/${codeId}` : null;
            useWorkFrames('platform:resource', (frame) => {
                if (key && frame.kind === 'setup_code' && frame.id === codeId) invalidateV1(key);
            });
            return useV1(key, () => getSetupCode(client, codeId!), { client });
        },
        useApps: function useAccountApps(apps) {
            const connections = useConnections().data;
            if (!connections) return undefined;
            return Object.fromEntries(apps.map((app) => [app, connections.some((c) => c.connected && c.userId == null && c.integration === app)]));
        },
    };
}

export interface LocalSetupOptions {
    /** The setup page's own steps, the ones under its paste step: each app a step of its own (the card lists them as rows
     *  it connects). The copy is a step of the page's own, so it isn't among them. */
    page?: boolean;
    /** An app's mark, for its step. */
    markOf?: (app: LocalSetupApp) => ReactNode;
}

/** A setup's prompt, its code followed, its apps, and the steps that say how far it went. `site` is NoClick's own,
 *  where the guide the prompt names lives (the page's own origin where it's served from it). */
export function useLocalSetup(setup: LocalSetupRef, source: CodeSource, site: string, { page = false, markOf }: LocalSetupOptions = {}) {
    const guide = guideFor(setup.client);
    const named = guide && guide.key !== 'other' ? guide.label : null;
    const agent = named ?? 'your coding agent';
    const Agent = named ?? 'Your coding agent';
    const apps = listOf(setup.apps.map((a) => a.label));
    // The prompt is pasted elsewhere, so it names the guide on this site in full.
    const origin = site || (typeof window === 'undefined' ? '' : window.location.origin);
    const promptFor = (code: string) => localSetupPrompt(code, { guide: setupGuideUrl(origin), apps: setup.apps });
    const copier = useSetupCodeCopy(() => source.mint(setup, named), promptFor);
    const made = copier.setup ? source.keep(copier.setup) : null;
    const [kept] = useState(() => keptCode(setup.id));
    useEffect(() => {
        if (made) keepCode(setup.id, made);
    }, [made, setup.id]);
    const code = source.useCode(made ?? kept);
    // A code this browser kept that NoClick doesn't hold (another account's, one long gone) is none.
    const current = code.error instanceof NotFound ? null : (made ?? kept);

    const read = current ? code.data : undefined;
    const connected = source.useApps(
        setup.apps.map((a) => a.integration),
        read
    );
    const appsIn = setup.apps.every((a) => connected?.[a.integration]);
    const now = useNow(read?.status === 'waiting');
    const lapsed = !!read && (read.status === 'expired' || (read.status === 'waiting' && Date.parse(read.expires_at) <= now));
    const redeemed = !!read?.redeemed_at;
    const reached = !!read?.mcp_reached_at;
    const done = redeemed && reached && appsIn;
    const until = at(read?.expires_at ?? copier.setup?.expires_at);
    const signingIn = !redeemed && !lapsed;
    // On the page, the restart that loads NoClick in the agent is asked for once its apps are in, the last thing it does.
    const loading = redeemed && !reached && (!page || appsIn);
    const connecting = redeemed ? setup.apps.findIndex((a) => !connected?.[a.integration]) : -1;
    const appSteps: Step[] = page
        ? setup.apps.map((app, i) => ({
              label: `${app.label} connected`,
              doing: i === connecting ? `Connecting ${app.label}: its sign-in opens in your browser` : undefined,
              mark: markOf?.(app),
              state: connected?.[app.integration] ? 'done' : i === connecting ? 'active' : 'queued',
          }))
        : [];
    const copied: Step = lapsed
        ? { label: 'Its code lapsed before it was used', detail: 'each works once, for 30 minutes', state: 'failed' }
        : { label: 'Prompt copied', detail: !redeemed && until ? `its code works once, until ${until}` : undefined, state: 'done' };
    const steps: Step[] = current
        ? [
              ...(page ? [] : [copied]),
              {
                  label: source.kind === 'start' ? `${Agent} made your NoClick account` : `${Agent} signed in`,
                  doing: signingIn ? `Waiting for ${agent} to use the prompt` : undefined,
                  detail: at(read?.redeemed_at),
                  state: redeemed ? 'done' : signingIn ? 'active' : 'queued',
              },
              ...appSteps,
              {
                  label: 'NoClick added to the coding agents on your computer',
                  doing: loading ? `Restart ${agent}, or start a new session there, to load NoClick` : undefined,
                  detail: at(read?.mcp_reached_at),
                  state: reached ? 'done' : loading ? 'active' : 'queued',
              },
          ]
        : [];
    // A prompt still to be used is copied again as it was, or after a reload made again; none once its code is spent.
    const live = !!current && !lapsed;
    return { guide, named, agent, Agent, apps, origin, promptFor, copier, current, read, connected, appsIn, lapsed, redeemed, reached, done, until, signingIn, steps, live };
}

export type LocalSetup = ReturnType<typeof useLocalSetup>;
