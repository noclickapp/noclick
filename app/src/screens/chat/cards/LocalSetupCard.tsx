// The card under the note an agents page's own-computer pick, or the MCP page, leaves: one Copy prompt, the prompt
// carrying a one-time setup code made in the click (POST /v1/cli/setup_codes, named for the coding agent it's for and
// recording where it was picked), which has the person's own coding agent read NoClick's setup guide (/setup.md) and
// follow it: install NoClick's CLI, sign in with the code, add NoClick's MCP server to every coding agent on the
// computer, connect the page's apps. It follows the code (GET /v1/cli/setup_codes/{id}, again on its setup_code frames
// and as the page comes back into view) as its key signs in and reaches NoClick's MCP server, and the account's
// connections as each app lands, which it also connects here; a code that lapsed unused offers a new prompt. The
// code's id is kept in this browser under the note's own id, so after a reload the card picks up where it was. Done,
// it folds to a line, as it does under a newer card about the same setup. A key makes no code: it says the account's
// owner copies the prompt, in NoClick's chat.
import { useEffect, useState } from 'react';
import { ArrowUpRight, Copy } from 'lucide-react';
import { NotFound } from 'noclick';
import type { LocalSetupRef } from '@/lib/agentThread/thread';
import { useNow } from '@/lib/clock';
import { useClient } from '@/sdk/client';
import { useWorkFrames } from '@/sdk/live';
import { createSetupCode, getSetupCode } from '@/sdk/owner';
import { invalidateV1, useV1 } from '@/sdk/useV1';
import { InlineCard, PILL_PRIMARY, PILL_QUIET, Receipt, Row, Rows, Status, StepList, listOf, type Step } from '@/ui/chat/primitives';
import { NodeMark } from '@/ui/primitives';
import { cn } from '@/ui/utils';
import { useConsole } from '@/screens/console/hooks/useConsole';
import { useSetupCodeCopy } from '@/screens/console/hooks/useSetupCodeCopy';
import { chatUrl, setupGuideUrl } from '@/screens/console/lib/site';
import { localSetupPrompt } from '@/screens/console/lib/snippets';
import { ownerOnlyWhy, useOwnerOnly } from '@/screens/console/ownerOnly';
import { useAppAccounts } from '@/screens/work/agents/needs';
import { ClientTile, guideFor, useFolded } from './McpConnectSteps';

/** Where this browser keeps the code a setup's card made last, by the setup's own id. */
export const KEPT_CODE = 'noclick:local-setup:';

function keptCode(setupId: string): string | null {
    try {
        return localStorage.getItem(KEPT_CODE + setupId);
    } catch {
        return null;
    }
}

function keepCode(setupId: string, codeId: string): void {
    try {
        localStorage.setItem(KEPT_CODE + setupId, codeId);
    } catch {
        // Followed for this visit still; after a reload the card offers a new prompt.
    }
}

const at = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : undefined);

/** How far `codeId` went, read again as its key moves (its frames) and as the page comes back into view. */
function useSetupCode(codeId: string | null) {
    const client = useClient();
    const key = codeId ? `chat:setup_codes/${codeId}` : null;
    useWorkFrames('platform:resource', (frame) => {
        if (key && frame.kind === 'setup_code' && frame.id === codeId) invalidateV1(key);
    });
    return useV1(key, () => getSetupCode(client, codeId!), { client });
}

export function LocalSetupCard({ setup, folded: replaced }: { setup: LocalSetupRef; folded: boolean }) {
    const client = useClient();
    const { site } = useConsole();
    const mayMint = useOwnerOnly()('setupCode');
    const guide = guideFor(setup.client);
    const named = guide && guide.key !== 'other' ? guide.label : null;
    const agent = named ?? 'your coding agent';
    const Agent = named ?? 'Your coding agent';
    const apps = listOf(setup.apps.map((a) => a.label));
    // The prompt is pasted elsewhere, so it names the guide on this site in full.
    const origin = site || (typeof window === 'undefined' ? '' : window.location.origin);
    const copier = useSetupCodeCopy(
        () => createSetupCode(client, { name: `${named ?? 'Coding agent'} on your computer`, source: setup.source, page: setup.page ?? undefined }),
        (code) => localSetupPrompt(code, { guide: setupGuideUrl(origin), apps: setup.apps })
    );
    const made = copier.setup?.id ?? null;
    const [kept] = useState(() => keptCode(setup.id));
    useEffect(() => {
        if (made) keepCode(setup.id, made);
    }, [made, setup.id]);
    const code = useSetupCode(made ?? kept);
    // A code this browser kept that the account doesn't hold (another account's, one long gone) is none.
    const current = code.error instanceof NotFound ? null : (made ?? kept);
    const accounts = useAppAccounts(
        setup.apps.map((a) => ({ ...a, description: `${Agent} connects it from your computer` })),
        Agent
    );

    const read = current ? code.data : undefined;
    const now = useNow(read?.status === 'waiting');
    const lapsed = !!read && (read.status === 'expired' || (read.status === 'waiting' && Date.parse(read.expires_at) <= now));
    const redeemed = !!read?.redeemed_at;
    const reached = !!read?.mcp_reached_at;
    const done = redeemed && reached && accounts.rows.every((r) => r.connected);
    const [shown, setShown] = useState(false);
    const [folded, setFolded] = useFolded((!current || read !== undefined) && accounts.known, done);

    if (replaced && !shown) {
        return (
            <Receipt
                tone="info"
                action={
                    <button type="button" className={cn(PILL_QUIET, 'h-7')} onClick={() => setShown(true)}>
                        Show
                    </button>
                }
            >
                An earlier prompt for {agent}
            </Receipt>
        );
    }
    if (folded) {
        return (
            <Receipt
                action={
                    <button type="button" className={cn(PILL_QUIET, 'h-7')} onClick={() => setFolded(false)}>
                        Show
                    </button>
                }
            >
                NoClick is set up in {agent}
                {apps ? `, with ${apps}` : ''}
            </Receipt>
        );
    }

    const until = at(read?.expires_at ?? copier.setup?.expires_at);
    const signingIn = !redeemed && !lapsed;
    const loading = redeemed && !reached;
    const steps: Step[] = current
        ? [
              lapsed
                  ? { label: 'Its code lapsed before it was used', detail: 'each works once, for 30 minutes', state: 'failed' }
                  : { label: 'Prompt copied', detail: !redeemed && until ? `its code works once, until ${until}` : undefined, state: 'done' },
              {
                  label: `${Agent} signed in`,
                  doing: signingIn ? `Waiting for ${agent} to use the prompt` : undefined,
                  detail: at(read?.redeemed_at),
                  state: redeemed ? 'done' : signingIn ? 'active' : 'queued',
              },
              {
                  label: 'NoClick added to the coding agents on your computer',
                  doing: loading ? `Restart ${agent}, or start a new session there, to load NoClick` : undefined,
                  detail: at(read?.mcp_reached_at),
                  state: reached ? 'done' : loading ? 'active' : 'queued',
              },
          ]
        : [];

    // A prompt still to be used is copied again as it was (its words in memory) or, after a reload, made again; quietly,
    // since the one copied may be on its way. None to copy once its code is spent.
    const live = !!current && !lapsed;
    const copy =
        !mayMint || redeemed ? null : live && copier.prompt ? (
            <button type="button" className={cn(PILL_QUIET, '-ml-3')} onClick={() => void copier.again()} data-testid="local-setup-copy-again">
                <Copy className="h-3.5 w-3.5" />
                Copy again
            </button>
        ) : (
            <button type="button" className={live ? cn(PILL_QUIET, '-ml-3') : PILL_PRIMARY} onClick={() => void copier.copy()} disabled={copier.creating} data-testid="local-setup-copy">
                <Copy className="h-3.5 w-3.5" />
                {copier.creating ? 'Making a code…' : current ? 'Copy a new prompt' : 'Copy prompt'}
            </button>
        );

    return (
        <InlineCard
            lead={<ClientTile guide={guide} />}
            title={`Set NoClick up in ${agent}`}
            meta={`Paste the prompt into ${agent} on your computer. It installs NoClick’s CLI, signs in with a one-time code, adds NoClick to every coding agent there${apps ? ` and connects ${apps}` : ''}.`}
            aside={done ? <Status state="done">Ready</Status> : undefined}
            actions={copy}
        >
            <div className="space-y-3" data-testid="local-setup-card">
                {steps.length > 0 && <StepList steps={steps} />}
                {copier.state === 'copy-failed' && copier.prompt && (
                    <>
                        <p className="m-0 text-[13px] text-muted-foreground">Your browser blocked the copy. Copy the prompt by hand:</p>
                        <pre aria-label="Prompt" className="m-0 max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-foreground/[0.04] px-3 py-2.5 font-mono text-[12px] leading-[1.65] text-foreground/75">
                            {copier.prompt}
                        </pre>
                    </>
                )}
                {copier.error !== null && (
                    <p role="alert" className="m-0 text-[13px] text-red-600 dark:text-red-400">
                        Couldn’t make a setup code: {copier.error instanceof Error ? copier.error.message : String(copier.error)}
                    </p>
                )}
                {!mayMint && !current && (
                    <p className="m-0 text-[13px] leading-relaxed text-muted-foreground">
                        {ownerOnlyWhy('setupCode')}{' '}
                        <a href={chatUrl(origin)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 whitespace-nowrap font-medium text-foreground hover:underline">
                            Copy it in NoClick’s chat <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
                        </a>
                    </p>
                )}
                {accounts.rows.length > 0 && (
                    <Rows className="-my-1">
                        {accounts.rows.map((row) => (
                            <Row
                                key={row.key}
                                testId={`local-setup-app-${row.key}`}
                                lead={<NodeMark type={row.nodeType ?? 'mcp-server'} size="md" />}
                                title={row.title}
                                detail={row.line}
                                aside={
                                    row.connected ? (
                                        <Status state="done">Connected</Status>
                                    ) : (
                                        <button type="button" className={PILL_QUIET} disabled={!row.ready} onClick={row.connect} aria-label={`Connect ${row.title} here`}>
                                            Connect here
                                        </button>
                                    )
                                }
                            />
                        ))}
                    </Rows>
                )}
            </div>
            {accounts.dialog}
        </InlineCard>
    );
}
