// Settings → Workstreams' rules and words: a workstream as the section shows it, what a name may be (said before it's
// sent), what it spent, and what renaming one onto another's name does (it merges there). Free of the DOM, so a native
// app holds names to the same rules as the web.
import type { Workstream } from 'noclick';
import { money } from '@/screens/usage/derive';

/** One workstream as the section shows it. */
export interface WorkstreamRow {
    id: string;
    name: string;
    spentUsd: number;
    archived: boolean;
}

/** A workstream the API reads, as the section shows it. */
export const workstreamRow = (w: Workstream): WorkstreamRow => ({ id: w.id, name: w.name, spentUsd: w.spentUsd, archived: w.archived });

/** The longest name the API keeps (`workstreams.service.MAX_NAME`). */
export const MAX_NAME = 60;

/** A name as the API keeps it: its words one space apart. */
export const keptName = (name: string) => name.split(/\s+/).filter(Boolean).join(' ');

/** What the API would refuse in a name, said before it's sent. */
export function nameError(name: string): string | null {
    if (!name) return 'Give it a name.';
    if (name.length > MAX_NAME) return `A name is at most ${MAX_NAME} characters.`;
    if (name.includes('/')) return 'A name can’t have a slash in it.';
    // eslint-disable-next-line no-control-regex
    if (/[\u0000-\u001f\u007f]/.test(name)) return 'A name is plain words.';
    return null;
}

/** What it spent this month, in a line. */
export const spentLine = (w: Pick<WorkstreamRow, 'spentUsd'>) => (w.spentUsd > 0 ? `${money(w.spentUsd)} this month` : 'Nothing spent this month');

/** A rename as typed, judged before it's sent: the name it keeps, what's wrong with it, the workstream it merges into
 *  (one of `others` of that name, whatever its case), and whether it's the name it has. */
export function judgeRename(workstream: Pick<WorkstreamRow, 'name'>, typed: string, others: readonly WorkstreamRow[]) {
    const next = keptName(typed);
    return {
        next,
        error: nameError(next),
        into: others.find((w) => w.name.toLowerCase() === next.toLowerCase()) ?? null,
        unchanged: next === workstream.name,
    };
}
