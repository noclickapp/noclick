// The setup page an agents page (On your computer) or /mcp opens, in two steps: copy the prompt, shown in full before
// it's copied (its code reads "made when you copy" until the click), then paste it into the person's own coding agent,
// under which the steps follow the agent as it uses it, each app a step as it connects, read live. The page is the
// container: no card around it. Its heading is NoClick's serif in two tones, under the coding agent's own mark; the rest
// is Inter, the prompt included, with no code font anywhere. The prompt, the code and the steps are `useLocalSetup`'s,
// which the chat's card draws too; where the code comes from is the host's `source`: the signed-in account's setup
// code, or a page's start code for a visitor who hasn't signed up, which makes their account as it's used. Done, it
// offers one task to try that only reads, and a start code's page offers keeping the account: a code mailed to the
// person's email, typed back here (or `noclick claim` in their terminal). A code that ran out unused reads as plain,
// never as an error, with a new prompt the one thing to do.
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowUpRight, Check, ChevronDown, Copy } from 'lucide-react';
import type { LocalSetupRef } from '@/lib/agentThread/thread';
import { HARNESS_BRANDS, type HarnessBrand } from '@/lib/harnessBrand';
import { PILL_PRIMARY, PILL_QUIET, StepList } from '@/ui/chat/primitives';
import { McpMark } from '@/ui/codingAgentMarks';
import { PILL_FIELD } from '@/ui/fields';
import type { ClientGuide } from '@/ui/MCPSetupModal';
import { NodeMark } from '@/ui/primitives';
import { DISPLAY } from '@/ui/titles';
import { cn } from '@/ui/utils';
import { chatUrl } from '@/screens/console/lib/site';
import { copyToClipboard } from '@/screens/console/hooks/useSetupCodeCopy';
import { useLocalSetup, type CodeSource } from '@/screens/chat/cards/localSetup';
import { firstTask } from './firstTasks';
import { useStartCodeClaim, type StartCodeWhere } from './startCode';

/** Where the prompt's code goes before the click that makes it. */
const NOT_YET = '\u0000made when you copy\u0000';

/** What a start code's page says of its offer: copying accepts these terms (their names and links), and what an
 *  unclaimed account gets once a new person keeps it (it waits for them as long as it takes). */
export interface StartOffer {
    where: StartCodeWhere;
    terms: Record<string, string>;
    creditUsd: number;
}

export interface LocalSetupPageProps {
    setup: LocalSetupRef;
    source: CodeSource;
    /** NoClick's own site, where the guide the prompt names lives. */
    site: string;
    /** Each app's mark, by its step type; NodeMark's where none. */
    marks?: Record<string, ReactNode>;
    /** A start code's page: what it says of the offer, and its claim. Absent for the signed-in account's setup code. */
    start?: StartOffer;
    /** Back to setup's question. */
    onBack?: () => void;
}

const usd = (amount: number) => (Number.isInteger(amount) ? `$${amount}` : `$${amount.toFixed(2)}`);

/** A soft card the page sets words in (the prompt, a task to try), its one action at its foot on the right. */
const SOFT_CARD = 'relative rounded-[18px] bg-foreground/[0.045] px-4 pt-3.5 text-left shadow-[inset_0_0_0_1px_hsl(var(--foreground)/0.07)]';
const STEP_TITLE = 'mb-2.5 mt-0.5 text-[15px] font-medium leading-snug text-foreground';
const BIG = 'relative h-12 w-full justify-center gap-2 text-[16px] font-semibold transition-transform active:scale-[0.985] motion-reduce:transform-none';
/** How long "Copied" holds on the button before the prompt folds away and step 2 takes the eye. */
const FOLD_AFTER_MS = 900;
/** The check's pop: quick, with a little overshoot, and still where motion is reduced. */
const POP = 'animate-in fade-in zoom-in-50 duration-300 ease-[cubic-bezier(.34,1.56,.64,1)] motion-reduce:animate-none';

export function LocalSetupPage({ setup, source, site, marks, start, onBack }: LocalSetupPageProps) {
    const local = useLocalSetup(setup, source, site, {
        page: true,
        markOf: (app) => marks?.[app.node_type] ?? <NodeMark type={app.node_type} size="sm" />,
    });
    const { guide, named, agent, Agent, apps, copier, current, read, lapsed, redeemed, done, until, steps } = local;
    const task = firstTask(setup.apps);
    // A code made and not run out: its prompt is copied (this visit, or before a reload) and step 2 follows it.
    const copied = !!current && !lapsed;

    // The prompt shows with its code to come until one is made (and again once it ran out), then as copied, dimmed once
    // it's used. After a reload, a code still waiting is followed but its prompt isn't known here, so a new one is
    // offered instead.
    const prompt = copied ? copier.prompt : local.promptFor(NOT_YET);
    // A copy is a moment: the button says Copied with a check, then the prompt folds away so the eye moves to step 2
    // (Show prompt brings it back). A copy the browser blocked keeps the prompt open, to copy by hand; after a reload a
    // code still waiting starts folded, its prompt not known here.
    const [fresh, setFresh] = useState(false);
    const [recopied, setRecopied] = useState(false);
    const [shown, setShown] = useState(false);
    useEffect(() => {
        if (!fresh) return;
        const fold = window.setTimeout(() => setFresh(false), FOLD_AFTER_MS);
        return () => window.clearTimeout(fold);
    }, [fresh]);
    useEffect(() => {
        if (!recopied) return;
        const settle = window.setTimeout(() => setRecopied(false), 1600);
        return () => window.clearTimeout(settle);
    }, [recopied]);
    const blocked = copier.state === 'copy-failed';
    const justCopied = fresh && copier.state === 'copied';
    const folded = copied && !fresh && !blocked;
    const big = redeemed || (copied && !copier.prompt) ? null : (
        <div className="relative">
            <button
                type="button"
                className={cn(PILL_PRIMARY, BIG)}
                onClick={() => void (copied ? copier.again() : copier.copy()).then(() => setFresh(true))}
                disabled={copier.creating}
                data-testid="local-setup-copy"
            >
                {justCopied ? (
                    <span key="copied" className={cn('inline-flex items-center gap-2', POP)}>
                        <Check className="h-5 w-5" strokeWidth={3} aria-hidden="true" />
                        Copied
                    </span>
                ) : (
                    <span key="copy" className="inline-flex items-center gap-2">
                        <Copy className="h-[18px] w-[18px]" aria-hidden="true" />
                        {copier.creating ? 'Making a code…' : current && !copied ? 'Copy a new prompt' : 'Copy prompt'}
                    </span>
                )}
            </button>
            {/* A ring that leaves the button as it copies, once. */}
            {justCopied && (
                <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 animate-ring-out rounded-full shadow-[0_0_0_2px_hsl(var(--foreground)/0.35)] motion-reduce:hidden"
                />
            )}
        </div>
    );
    const again = copier.prompt ? (
        <div className="-ml-3 flex flex-wrap items-center">
            <button type="button" className={PILL_QUIET} onClick={() => setShown((open) => !open)} aria-expanded={shown}>
                <ChevronDown className={cn('h-3.5 w-3.5 transition-transform duration-300', shown && 'rotate-180')} aria-hidden="true" />
                {shown ? 'Hide prompt' : 'Show prompt'}
            </button>
            <button type="button" className={PILL_QUIET} onClick={() => void copier.again().then(() => setRecopied(true))} data-testid="local-setup-copy-again">
                {recopied && copier.state === 'copied' ? <Check className={cn('h-3.5 w-3.5', POP)} strokeWidth={3} aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                {recopied && copier.state === 'copied' ? 'Copied' : 'Copy again'}
            </button>
        </div>
    ) : (
        <button type="button" className={cn(PILL_QUIET, '-ml-3')} onClick={() => void copier.copy()} disabled={copier.creating} data-testid="local-setup-copy">
            <Copy className="h-3.5 w-3.5" />
            {copier.creating ? 'Making a code…' : 'Copy a new prompt'}
        </button>
    );

    const [first, more, line] = done
        ? [`${Agent} is set up`, apps ? `with ${apps}` : 'with NoClick', 'NoClick is in every coding agent on this computer.']
        : lapsed
          ? ['The code ran out', `before ${agent} used it`, 'Each code works once, for 30 minutes. Copy a new prompt to carry on.']
          : ['Paste this prompt', `into ${agent}`, apps ? `${Agent} sets NoClick up and connects ${apps}.` : `${Agent} sets NoClick up on this computer.`];

    return (
        <div className="mx-auto flex w-full max-w-[520px] flex-col items-center gap-4 py-2 text-center" data-testid="local-setup-page">
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-foreground/[0.06] shadow-[inset_0_0_0_1px_hsl(var(--foreground)/0.08)]" aria-hidden="true">
                <AgentMark guide={guide} size={34} />
            </span>
            <h1 className={cn(DISPLAY, 'text-[36px] leading-none text-foreground [text-wrap:balance] sm:text-[44px]')}>
                <span className="block">{first}</span> <span className="block italic text-foreground/45">{more}</span>
            </h1>
            <p className="-mt-1.5 text-[15px] leading-normal text-muted-foreground">{line}</p>

            {done ? (
                <div className="mt-1.5 flex w-full flex-col gap-5 text-left">
                    {task && <FirstTask agent={Agent} task={task} />}
                    {start ? (
                        <Keep code={current} offer={start} site={site} claimed={!!read?.claimed_at} />
                    ) : (
                        <div className="flex justify-center">
                            <a href={chatUrl(site)} className={PILL_QUIET}>
                                Open NoClick
                                <ArrowUpRight className="h-3.5 w-3.5" />
                            </a>
                        </div>
                    )}
                </div>
            ) : (
                <>
                    <ol className="mt-1.5 flex w-full flex-col gap-[18px] text-left">
                        <li className="grid grid-cols-[26px_minmax(0,1fr)] items-start gap-3">
                            <Numbered n={1} done={copied} />
                            <div className="min-w-0">
                                <h2 className={STEP_TITLE}>
                                    {copied ? 'Prompt copied' : 'Copy this prompt'}
                                    {copied && !redeemed && until && <span className="font-normal text-muted-foreground"> · its code works once, until {until}</span>}
                                </h2>
                                {prompt && (
                                    <Fold open={!folded || shown}>
                                        <Prompt text={prompt} used={redeemed} />
                                    </Fold>
                                )}
                                {big && (
                                    <Fold open={!folded}>
                                        <div className="pt-3">{big}</div>
                                    </Fold>
                                )}
                                {copied && !redeemed && (
                                    <Fold open={folded}>
                                        <div className={cn(shown ? 'pt-2' : '-mt-1.5')}>{again}</div>
                                    </Fold>
                                )}
                                {copier.state === 'copy-failed' && (
                                    <p className="mb-0 mt-2.5 text-[13px] text-muted-foreground">Your browser blocked the copy. Select the prompt above and copy it by hand.</p>
                                )}
                                {copier.error !== null && (
                                    <p role="alert" className="mb-0 mt-2.5 text-[13px] text-red-600 dark:text-red-400">
                                        Couldn’t make a code: {copier.error instanceof Error ? copier.error.message : String(copier.error)}
                                    </p>
                                )}
                            </div>
                        </li>
                        <li
                            className={cn(
                                'grid grid-cols-[26px_minmax(0,1fr)] items-start gap-3 transition-opacity duration-500 motion-reduce:transition-none',
                                !copied && !redeemed && 'opacity-[0.55]'
                            )}
                        >
                            <Numbered n={2} done={redeemed} calling={copied && !redeemed} />
                            <div className="min-w-0">
                                <h2 className={STEP_TITLE}>
                                    Paste it into{' '}
                                    {named ? (
                                        <>
                                            <span className="mr-[5px] inline-flex align-[-4px]" aria-hidden="true">
                                                <AgentMark guide={guide} size={20} />
                                            </span>
                                            {named}
                                        </>
                                    ) : (
                                        agent
                                    )}{' '}
                                    and press Enter
                                </h2>
                                <p className="-mt-1 text-[13.5px] leading-normal text-muted-foreground">It asks before each command it runs. Answer Yes.</p>
                                {copied && steps.length > 0 && (
                                    <div className="mt-3.5">
                                        <StepList steps={steps} />
                                    </div>
                                )}
                            </div>
                        </li>
                    </ol>
                    {start && (!current || lapsed) && <FinePrint agent={agent} offer={start} />}
                    {!current && onBack && (
                        <button type="button" className={PILL_QUIET} onClick={onBack}>
                            Back
                        </button>
                    )}
                </>
            )}
        </div>
    );
}

/** Opens and closes its content by its own height (the app's grid-rows fold); closed, it's out of the tab order. */
function Fold({ open, children }: { open: boolean; children: ReactNode }) {
    return (
        <div
            aria-hidden={!open}
            inert={!open}
            className={cn(
                'grid motion-reduce:transition-none',
                open
                    ? 'visible grid-rows-[1fr] opacity-100 [transition:grid-template-rows_.45s_cubic-bezier(.3,.8,.3,1),opacity_.3s_ease]'
                    : 'invisible grid-rows-[0fr] opacity-0 [transition:grid-template-rows_.45s_cubic-bezier(.3,.8,.3,1),opacity_.2s_ease,visibility_0s_.45s]'
            )}
        >
            <div className="min-h-0 overflow-hidden">{children}</div>
        </div>
    );
}

/** The coding agent's own mark, `size` pixels square: a harness's art (lib/harnessBrand), else its client's own mark,
 *  else the protocol's, where the page names no agent. */
function AgentMark({ guide, size }: { guide?: ClientGuide; size: number }) {
    const brand = guide ? (HARNESS_BRANDS as Partial<Record<string, HarnessBrand>>)[guide.key] : undefined;
    if (brand) {
        return (
            <span className="inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
                <img
                    src={brand.markSrc}
                    alt=""
                    className={cn('h-full w-full object-contain', brand.monochrome && 'invert dark:invert-0')}
                    style={brand.inset ? { transform: `scale(${brand.inset})` } : undefined}
                />
            </span>
        );
    }
    const Icon = guide?.BrandIcon ?? McpMark;
    return <Icon size={size} />;
}

/** A step's number in its ring, a tick once it's done. */
function Numbered({ n, done, calling = false }: { n: number; done: boolean; calling?: boolean }) {
    return (
        <span className="relative mt-px grid h-6 w-6 place-items-center" aria-hidden="true">
            {done ? (
                <span key="done" className={cn('grid h-6 w-6 place-items-center rounded-full bg-foreground text-background', POP)}>
                    <Check className="h-3.5 w-3.5" strokeWidth={3.25} />
                </span>
            ) : (
                <span
                    key="n"
                    className={cn(
                        'grid h-6 w-6 place-items-center rounded-full text-[12.5px] font-semibold text-foreground/85 transition-shadow duration-500',
                        calling ? 'shadow-[inset_0_0_0_1.5px_hsl(var(--foreground)/0.7)]' : 'shadow-[inset_0_0_0_1.5px_hsl(var(--foreground)/0.25)]'
                    )}
                >
                    {n}
                </span>
            )}
            {/* Once step 1 is done, step 2's number calls twice, as the prompt folds away. */}
            {calling && (
                <span
                    className="pointer-events-none absolute inset-0 animate-halo rounded-full shadow-[0_0_0_1.5px_hsl(var(--foreground)/0.5)] motion-reduce:hidden"
                />
            )}
        </span>
    );
}

/** The prompt in full, in the page's own type, its code to come drawn as what it is; dimmed once it's been used. */
function Prompt({ text, used }: { text: string; used: boolean }) {
    const parts = text.split(NOT_YET);
    return (
        <div className={cn(SOFT_CARD, 'pb-3.5 transition-opacity', used && 'opacity-[0.55]')}>
            <p data-testid="local-setup-prompt" className="m-0 whitespace-pre-wrap break-words text-[14.5px] leading-[1.65] text-foreground/80">
                {parts.map((part, i) => (
                    <span key={i}>
                        {part}
                        {i < parts.length - 1 && <span className="rounded-md bg-foreground/[0.07] px-1.5 py-px text-muted-foreground">made when you copy</span>}
                    </span>
                ))}
            </p>
        </div>
    );
}

const TERM_NAMES: Record<string, string> = { developer_terms: 'Developer Terms', acceptable_use: 'Acceptable Use Policy' };

/** What a visitor who hasn't signed up is told before they copy, in the small print: their agent makes the account,
 *  which they keep with their email, and copying accepts NoClick's terms. */
function FinePrint({ agent, offer }: { agent: string; offer: StartOffer }) {
    const named = Object.entries(offer.terms).flatMap(([name, url]) => (TERM_NAMES[name] ? [{ name: TERM_NAMES[name], url }] : []));
    return (
        <p className="m-0 text-[12.5px] leading-[1.55] text-muted-foreground" data-testid="local-setup-offer">
            No account needed: {agent} makes one. {offer.creditUsd > 0 ? `Keep it with your email and get ${usd(offer.creditUsd)}.` : 'Keep it with your email.'}
            {named.length > 0 && (
                <>
                    <br />
                    Copying accepts NoClick’s{' '}
                    {named.map((term, i) => (
                        <span key={term.name}>
                            {i > 0 && (i === named.length - 1 ? ' and ' : ', ')}
                            <a
                                href={term.url}
                                target="_blank"
                                rel="noreferrer"
                                className="underline decoration-foreground/30 underline-offset-[3px] hover:text-foreground"
                            >
                                {term.name}
                            </a>
                        </span>
                    ))}
                    .
                </>
            )}
        </p>
    );
}

/** One thing to ask the agent now, to copy. */
function FirstTask({ agent, task }: { agent: string; task: string }) {
    const [copied, setCopied] = useState(false);
    return (
        <section className={cn(SOFT_CARD, 'pb-14')} data-testid="local-setup-first-task">
            <p className="m-0 text-[13px] text-muted-foreground">Try it in {agent}</p>
            <p className="mb-0 mt-1 text-[15px] leading-[1.6] text-foreground/[0.88]">{task}</p>
            <button type="button" className={cn(PILL_PRIMARY, 'absolute bottom-2.5 right-2.5')} onClick={() => void copyToClipboard(task).then(() => setCopied(true))}>
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
            </button>
        </section>
    );
}

/** Keeping the account a start code made: a code to the person's email, typed back here, or `noclick claim` in their
 *  terminal. `claimed`: someone claimed it already (in the terminal, another tab). A form, so no card around it. */
function Keep({ code, offer, site, claimed }: { code: string | null; offer: StartOffer; site: string; claimed: boolean }) {
    const claim = useStartCodeClaim(code, offer.where);
    const [email, setEmail] = useState('');
    const [typed, setTyped] = useState('');
    if (claim.claimed) return <Kept site={site} email={claim.claimed.email} merged={claim.claimed.merged} creditUsd={claim.claimed.creditUsd} />;
    if (claimed) return <Kept site={site} />;
    const send = (e: FormEvent) => {
        e.preventDefault();
        if (email.trim()) void claim.send(email.trim());
    };
    const confirm = (e: FormEvent) => {
        e.preventDefault();
        if (typed.trim()) void claim.confirm(typed.trim());
    };
    return (
        <section className="flex flex-col gap-2.5" data-testid="local-setup-claim">
            <h2 className="m-0 text-[15px] font-medium leading-snug text-foreground">
                {offer.creditUsd > 0 ? `Keep this account and get ${usd(offer.creditUsd)}` : 'Keep this account'}
                {claim.email && <span className="font-normal text-muted-foreground"> · we sent a code to {claim.email}</span>}
            </h2>
            {claim.email ? (
                <form className="flex gap-2.5" onSubmit={confirm}>
                    <input
                        className={cn(PILL_FIELD, 'flex-1 tabular-nums tracking-[0.18em]')}
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        placeholder="123456"
                        aria-label="The code from the email"
                        value={typed}
                        onChange={(e) => setTyped(e.target.value)}
                    />
                    <button type="submit" className={PILL_PRIMARY} disabled={claim.busy || !typed.trim()}>
                        {claim.busy ? 'Checking…' : 'Keep it'}
                    </button>
                </form>
            ) : (
                <form className="flex gap-2.5" onSubmit={send}>
                    <input
                        className={cn(PILL_FIELD, 'flex-1')}
                        type="email"
                        autoComplete="email"
                        placeholder="you@example.com"
                        aria-label="Your email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                    />
                    <button type="submit" className={PILL_PRIMARY} disabled={claim.busy || !email.trim()}>
                        {claim.busy ? 'Sending…' : 'Send code'}
                    </button>
                </form>
            )}
            {claim.error !== null && (
                <p role="alert" className="m-0 text-[13px] text-red-600 dark:text-red-400">
                    {claim.error instanceof Error ? claim.error.message : String(claim.error)}
                </p>
            )}
            <p className="m-0 text-[12.5px] text-muted-foreground">
                {claim.email ? (
                    <button type="button" className="underline decoration-foreground/30 underline-offset-[3px] hover:text-foreground" onClick={claim.again}>
                        Use another email
                    </button>
                ) : (
                    <>
                        Or in your terminal:{' '}
                        <span className="whitespace-nowrap rounded-md bg-foreground/[0.06] px-1.5 py-0.5 text-foreground/80">noclick claim you@example.com</span>
                    </>
                )}
            </p>
        </section>
    );
}

function Kept({ site, email, merged = false, creditUsd = 0 }: { site: string; email?: string; merged?: boolean; creditUsd?: number }) {
    return (
        <section className="flex items-start gap-2.5" data-testid="local-setup-claimed">
            <Check className="mt-[3px] h-4 w-4 shrink-0 text-foreground/75" strokeWidth={2.5} />
            <p className="m-0 text-[14px] leading-relaxed text-foreground/85">
                {merged
                    ? `What was made here moved into your NoClick account, ${email}.`
                    : email
                      ? `It’s yours: you sign in to NoClick with ${email}.${creditUsd > 0 ? ` It has ${usd(creditUsd)} to start.` : ''}`
                      : 'This account is kept.'}{' '}
                <a href={chatUrl(site)} className="font-medium text-foreground underline decoration-foreground/20 underline-offset-2">
                    Open NoClick
                </a>
            </p>
        </section>
    );
}
