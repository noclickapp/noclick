// What a provider said when asked about one account, on its page: its own things as it sees them (your channels,
// your repositories), who it signs in as, or its refusal in its own words. A check that didn't go through says
// nothing about the account, and says so. What it says is proofWords.ts's.
import type { ReactNode } from 'react';
import { ChevronRight, Loader2 } from 'lucide-react';
import { Surface } from '@/screens/resources/ui';
import { BUTTON_PRIMARY } from '@/ui/buttons';
import { cn } from '@/ui/utils';
import { proofWords, type ConnectionProbe, type ProofTone } from './proofWords';

function Dot({ tone }: { tone: ProofTone }) {
    return (
        <span
            aria-hidden
            className={cn('h-2 w-2 shrink-0 rounded-full', tone === 'ok' ? 'bg-emerald-500' : tone === 'bad' ? 'bg-red-500' : 'bg-muted-foreground/50')}
        />
    );
}

function ProofShell({ tone, title, children, className }: { tone: ProofTone; title: string; children?: ReactNode; className?: string }) {
    return (
        <Surface className={cn('px-4 py-4 sm:px-5', className)}>
            <p className="flex items-center gap-2.5 text-[14px] font-medium text-foreground">
                <Dot tone={tone} />
                {title}
            </p>
            {children}
        </Surface>
    );
}

/** What `provider` said when asked about this account. `canCheck` is false where NoClick can't ask it on its own;
 *  `onReconnect` offers Reconnect beside a refusal. */
export function Proof({ provider, probe, canCheck, onReconnect }: { provider: string; probe?: ConnectionProbe; canCheck: boolean; onReconnect?: () => void }) {
    const said = proofWords(provider, probe, canCheck);
    switch (said.state) {
        case 'cannot':
            return <p className="text-[14px] leading-relaxed text-muted-foreground">{said.text}</p>;
        case 'checking':
            return (
                <Surface className="flex items-center gap-2.5 px-4 py-4 text-[14px] text-muted-foreground sm:px-5">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {said.text}
                </Surface>
            );
        case 'failed':
        case 'unverified':
            return (
                <ProofShell tone={said.tone} title={said.title}>
                    <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted-foreground">{said.text}</p>
                </ProofShell>
            );
        case 'rejected':
            return (
                <ProofShell tone={said.tone} title={said.title} className="border-red-500/25 dark:border-red-500/25">
                    {said.hint ? (
                        <>
                            <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted-foreground">{said.hint}</p>
                            {said.reply && (
                                <details className="group mt-2.5">
                                    <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-[12.5px] text-muted-foreground transition-colors hover:text-foreground [&::-webkit-details-marker]:hidden">
                                        <ChevronRight className="h-3.5 w-3.5 transition-transform group-open:rotate-90" />
                                        {said.replyLabel}
                                    </summary>
                                    <p className="mt-2 break-words font-mono text-[12px] leading-relaxed text-red-600 dark:text-red-400">{said.reply}</p>
                                </details>
                            )}
                        </>
                    ) : (
                        said.reply && <p className="mt-2 break-words font-mono text-[12px] leading-relaxed text-red-600 dark:text-red-400">{said.reply}</p>
                    )}
                    {onReconnect && (
                        <button type="button" onClick={onReconnect} className={cn(BUTTON_PRIMARY, 'mt-4')}>
                            Reconnect
                        </button>
                    )}
                </ProofShell>
            );
        case 'working':
            return (
                <ProofShell tone={said.tone} title={said.title}>
                    {said.samples.length > 0 ? (
                        <>
                            <p className="mt-3 text-[12.5px] text-muted-foreground">{said.samplesLabel}</p>
                            <div className="mt-2 flex flex-wrap gap-1.5" data-testid="connection-evidence">
                                {said.samples.map((sample) => (
                                    <span key={sample.value ?? sample.label} className="inline-flex h-7 max-w-full items-center truncate rounded-full bg-secondary px-3 text-[13px] text-foreground dark:bg-foreground/[0.07]">
                                        {sample.label}
                                    </span>
                                ))}
                                {said.more > 0 && <span className="inline-flex h-7 items-center px-1.5 text-[13px] text-muted-foreground">+{said.more} more</span>}
                            </div>
                            {said.signedInAs && <p className="mt-3 text-[12.5px] text-muted-foreground">Signed in as {said.signedInAs}</p>}
                        </>
                    ) : (
                        <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted-foreground">{said.text}</p>
                    )}
                </ProofShell>
            );
    }
}
