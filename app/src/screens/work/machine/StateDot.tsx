// How a machine, or what runs on one, stands at a glance: green running, a quiet pulse while it comes up, a ring when
// it isn't running, red when it failed.
import { cn } from '@/ui/utils';
import type { Tone } from './machineView';

const DOT: Record<Tone, string> = {
    ok: 'bg-emerald-500',
    busy: 'bg-foreground/50 animate-pulse motion-reduce:animate-none',
    off: 'ring-[1.5px] ring-inset ring-foreground/40',
    bad: 'bg-red-500',
};

export function StateDot({ tone, className }: { tone: Tone; className?: string }) {
    return <span aria-hidden className={cn('h-2 w-2 shrink-0 rounded-full', DOT[tone], className)} />;
}
