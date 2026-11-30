// A listener's dot and its one line, under its name in a trigger's row or a machine's (model.ts says what it reads).
import { cn } from '@/ui/utils';
import { StateDot } from '../machine/StateDot';
import type { ListenerLine as Line } from './model';

export function ListenerLine({ line, className }: { line: Line; className?: string }) {
    return (
        <span
            data-listener-line
            data-tone={line.tone}
            className={cn('flex min-w-0 items-center gap-1.5 text-[12px] leading-snug', line.bad ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground', className)}
        >
            <StateDot tone={line.tone} className="h-1.5 w-1.5" />
            <span className="min-w-0 truncate">{line.text}</span>
        </span>
    );
}
