// "Listening here" on a machine's page: each always-on listener it runs or is pinned to, by name, with its dot and one
// line saying how it runs and whom it wakes, and "Pinned" on one that stays here. A row opens the listener in its
// agent's Triggers, where it's changed, resumed or removed; its menu does that, and pauses one that runs. Shown only on
// a machine that has any.
import { useContext } from 'react';
import { toast } from 'sonner';
import { MoreHorizontal, Pin, RadioTower } from 'lucide-react';
import { Agent, type ListenerItem } from 'noclick';
import { invalidateV1 } from '@/sdk/useV1';
import { Section, Surface } from '@/screens/resources/ui';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/ui/tooltip';
import { cn } from '@/ui/utils';
import { errorText } from '@/screens/console/pages/resources/shared';
import { useWorkClient } from '../client';
import { WorkNavContext } from '../nav';
import { rereadAgent } from '../profile/reads';
import type { MachineView } from '../machine/machineView';
import { ListenerLine } from './ListenerLine';
import { listenerLine } from './model';
import { machineListenersKey, useMachineListeners } from './reads';

const MENU_ITEM = 'gap-2.5 rounded-lg px-2.5 py-2 text-[14px]';

export function MachineListeners({ view }: { view: MachineView }) {
    const read = useMachineListeners(view.id, view.userId);
    const here = read.data ?? [];
    if (!here.length) return null;
    return (
        <Section title="Listening here" meta={`${here.length} ${here.length === 1 ? 'listener' : 'listeners'}`}>
            <div data-testid="machine-listeners">
                <Surface>
                    {here.map((l) => (
                        <ListenerRow key={l.id} item={l} machine={view} />
                    ))}
                </Surface>
            </div>
        </Section>
    );
}

function ListenerRow({ item, machine }: { item: ListenerItem; machine: MachineView }) {
    const client = useWorkClient();
    const nav = useContext(WorkNavContext);
    const agent = item.agentName ?? 'its agent';
    const line = listenerLine(item.status, { on: 'machine', agent });
    const pinnedHere = item.status.pinned && (item.status.pinnedMachine?.id ?? item.status.machine?.id) === machine.id;
    const open = nav ? () => nav.openProfile(item.agentId, { tab: 'triggers', trigger: item.id }) : null;
    const paused = item.status.state === 'paused';
    const runs = ['starting', 'listening', 'reconnecting'].includes(item.status.state);
    const pause = async () => {
        try {
            await Agent.fromId(item.agentId, { client, ...(machine.userId ? { user: machine.userId } : {}) }).pauseTrigger(item.id);
            toast('Paused', { description: `${item.name}, which wakes ${agent}` });
        } catch (error) {
            toast('Couldn’t pause it', { description: errorText(error) });
        } finally {
            invalidateV1(machineListenersKey(machine.id));
            rereadAgent(item.agentId);
        }
    };
    const body = (
        <>
            <span className={cn('grid h-7 w-7 shrink-0 place-items-center rounded-full bg-foreground/[0.06]', paused && 'opacity-60')}>
                <RadioTower className="h-4 w-4 text-foreground/75" strokeWidth={1.8} />
            </span>
            <span className={cn('min-w-0 flex-1', paused && 'opacity-60')}>
                <span className="block truncate text-[14px] font-medium">{item.name}</span>
                <ListenerLine line={line} />
            </span>
        </>
    );
    return (
        <div data-listener={item.id} data-state={item.status.state} className="flex items-center gap-3 border-b border-border px-4 py-3 last:border-0 dark:border-foreground/[0.06]">
            {open ? (
                <button type="button" onClick={open} className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-none">
                    {body}
                </button>
            ) : (
                <span className="flex min-w-0 flex-1 items-center gap-3">{body}</span>
            )}
            {pinnedHere && (
                <Tooltip>
                    <TooltipTrigger asChild>
                        <span data-pinned className="inline-flex shrink-0 items-center gap-1 text-[12px] text-muted-foreground">
                            <Pin className="h-3.5 w-3.5" strokeWidth={1.8} />
                            Pinned
                        </span>
                    </TooltipTrigger>
                    <TooltipContent side="top">Stays on {machine.name}: removing it stops this listener</TooltipContent>
                </Tooltip>
            )}
            {(open || runs) && (
                <DropdownMenu>
                    <DropdownMenuTrigger
                        aria-label={`More for ${item.name}`}
                        className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/[0.07] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-foreground/[0.08] data-[state=open]:text-foreground max-md:h-10 max-md:w-10"
                    >
                        <MoreHorizontal className="h-4 w-4" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" sideOffset={4} className="min-w-[220px] rounded-xl p-1">
                        {open && (
                            <DropdownMenuItem onSelect={open} className={MENU_ITEM}>
                                Open in {agent}’s triggers
                            </DropdownMenuItem>
                        )}
                        {runs && (
                            <DropdownMenuItem onSelect={() => void pause()} className={MENU_ITEM}>
                                Pause
                            </DropdownMenuItem>
                        )}
                    </DropdownMenuContent>
                </DropdownMenu>
            )}
        </div>
    );
}
