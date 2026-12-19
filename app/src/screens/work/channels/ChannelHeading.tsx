// A channel's header as Work shows it on a laptop: its # and name, a chip for its schedules, its topic, and what its
// members button shows. ChannelPane and its members popover draw these; a page that shows a channel with no account
// behind it (the landing's team at work) draws the same.
import { Hash } from 'lucide-react';
import type { AccountMenuUser } from '@/ui/accountParts';
import { Facepile } from '@/screens/channels/avatars';
import { ScheduleChip } from '@/screens/channels/schedules';
import type { ChannelMember, ChannelSchedule } from '@/screens/channels/types';

export function ChannelHeading({ title, topic, schedules }: { title: string; topic: string; schedules: ChannelSchedule[] }) {
    return (
        <>
            <h1 className="flex min-w-0 shrink-0 items-center gap-1 text-[17px] font-semibold tracking-[-0.01em] text-foreground">
                <Hash className="h-[18px] w-[18px] shrink-0 text-muted-foreground" strokeWidth={2} />
                <span className="truncate">{title}</span>
            </h1>
            {schedules.length > 0 && <ScheduleChip schedules={schedules} />}
            <span className="truncate text-xs text-muted-foreground">{topic}</span>
        </>
    );
}

/** The header's members button: who's in the room, three faces and how many. */
export const MEMBERS_PILL =
    'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full py-1 pl-1.5 pr-2.5 max-md:h-10 transition-colors hover:bg-foreground/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70 aria-expanded:bg-foreground/[0.07]';

/** What the members button shows: the room's first three faces (its agents first) and the count. */
export function MembersCount({ faces, total, user }: { faces: ChannelMember[]; total: number; user?: AccountMenuUser }) {
    return (
        <>
            <Facepile members={faces.slice(0, 3)} user={user} size={20} />
            <span className="text-xs font-medium tabular-nums text-muted-foreground">{total}</span>
        </>
    );
}
