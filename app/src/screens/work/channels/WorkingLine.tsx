// The line over a channel's message box that says who is at it, as a quiet pill left-aligned with the messages: an
// agent at work (its face in Work's working ring, its name, what it's doing now in the words Work uses for a step, and
// for how long), one waiting on you (the needs ring, and an Answer pill to its question), and people typing (their
// face with a typing mark), a person first. A tap opens the agent's turn where Work opens it: the thread it answers
// in, else its profile; waiting on you, its question. Several agents share one line, by their newest step.
import type { ReactNode } from 'react';
import type { AccountMenuUser } from '@/ui/accountParts';
import { useNow } from '@/lib/clock';
import { MemberAvatar } from '@/screens/channels/avatars';
import type { ChannelMember } from '@/screens/channels/types';
import { cn } from '@/ui/utils';
import { AgentRing, WorkMotion } from '../agents/AgentRing';
import { elapsed } from '../agents/states';
import { WAITING, type LineTarget, type WorkingLineModel } from './workingLineWords';

export { workingLineOf, type LineTarget, type WorkingLineInput, type WorkingLineModel } from './workingLineWords';

/** Faces overlapped, the first on top. */
function Stack({ children }: { children: ReactNode[] }) {
    return (
        <span className="flex shrink-0 items-center">
            {children.map((child, i) => (
                <span key={i} className={cn('relative inline-flex', i > 0 && '-ml-1.5')} style={{ zIndex: children.length - i }}>
                    {child}
                </span>
            ))}
        </span>
    );
}

/** A person's face with the typing mark: three dots in a small bubble at its corner. */
function TypingFace({ member, user, marked }: { member: ChannelMember; user: AccountMenuUser; marked: boolean }) {
    return (
        <span className="relative inline-flex shrink-0">
            <MemberAvatar member={member} user={user} size={20} className="ring-2 ring-background" />
            {marked && (
                <span aria-hidden data-typing-mark className="absolute -bottom-[5px] -right-[6px] flex h-3 items-center gap-[1.5px] rounded-full bg-secondary px-[3px] ring-2 ring-background">
                    {[0, 160, 320].map((delay) => (
                        <i key={delay} className="work-dot block h-[2.5px] w-[2.5px] rounded-full bg-foreground" style={{ animationDelay: `${delay}ms` }} />
                    ))}
                </span>
            )}
        </span>
    );
}

/** The line, or nothing while nobody is at it. */
export function WorkingLine({ model, user, onOpen }: { model: WorkingLineModel; user: AccountMenuUser; onOpen: (target: LineTarget) => void }) {
    const { typing, agents } = model;
    const now = useNow(agents?.since != null);
    if (!typing && !agents) return null;
    const several = (agents?.faces.length ?? 0) > 1;
    // Said once to a screen reader, without the ticking time.
    const said = [
        typing && `${typing.names} ${typing.verb}`,
        agents && (agents.ring === 'needs' ? `${agents.names} ${WAITING}` : `${agents.names} ${several ? 'are' : 'is'} working: ${agents.doing}`),
    ]
        .filter(Boolean)
        .join('. ');
    const target = agents?.target ?? null;
    const body = (
        <>
            {typing && (
                <span className="flex min-w-0 shrink items-center gap-[7px]" data-testid="channel-typing">
                    <Stack>
                        {typing.faces.map((face, i) => (
                            <TypingFace key={face.id} member={face} user={user} marked={i === typing.faces.length - 1} />
                        ))}
                    </Stack>
                    <span className="ml-0.5 min-w-0 truncate font-medium text-foreground">{typing.names}</span>
                    <span className="shrink-0 whitespace-nowrap">{typing.verb}</span>
                </span>
            )}
            {typing && agents && (
                <span aria-hidden className="shrink-0 text-muted-foreground/60">
                    ·
                </span>
            )}
            {agents && (
                <span className="flex min-w-0 items-center gap-2" data-testid="channel-agents-working">
                    <Stack>
                        {agents.faces.map((face) => (
                            <AgentRing key={face.id} member={face} status={agents.ring} size={20} avatarClassName={several ? 'ring-2 ring-background' : undefined} />
                        ))}
                    </Stack>
                    <span className="ml-0.5 shrink-0 whitespace-nowrap font-medium text-foreground">{agents.names}</span>
                    {agents.ring === 'needs' ? (
                        <span className="shrink-0 whitespace-nowrap">{agents.doing}</span>
                    ) : (
                        // Keyed by the step, so a new one rises in.
                        <span key={agents.doing} className="work-step-in work-shine min-w-0 truncate" data-testid="channel-working-step">
                            {agents.doing}
                        </span>
                    )}
                    {agents.since != null && <span className="shrink-0 tabular-nums">{elapsed(now - agents.since)}</span>}
                    {agents.answer && <span className="ml-0.5 inline-flex h-[22px] shrink-0 items-center rounded-full bg-foreground px-2.5 font-medium text-background">Answer</span>}
                </span>
            )}
        </>
    );
    const pill = 'flex min-w-0 max-w-full items-center gap-2 rounded-full py-1 pl-1 pr-3 text-left text-[12.5px] leading-5 text-muted-foreground';
    return (
        <div className="flex px-4 pb-2" data-testid="channel-working">
            <WorkMotion />
            <span className="sr-only" role="status" aria-live="polite">
                {said}
            </span>
            {target ? (
                <button
                    type="button"
                    onClick={() => onOpen(target)}
                    aria-label={`${said}. ${agents?.answer ? 'Answer' : 'Open its turn'}`}
                    className={cn(pill, 'transition-colors hover:bg-foreground/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring')}
                >
                    {body}
                </button>
            ) : (
                <div aria-hidden className={pill}>
                    {body}
                </div>
            )}
        </div>
    );
}
