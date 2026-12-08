// A repo as Resources' code browser reads it (the platform's repos API through items.ts' `repoReader`, or a test's
// fake), and the words its history and diffs show, for the web's browser and a native one alike.
export interface RepoEntry {
    /** From the repo root: "app/routes/checkout.tsx". */
    path: string;
    dir: boolean;
    size: number | null;
    /** A symbolic link someone committed: one entry, whatever it points to, and never followed. */
    link?: boolean;
}

export interface RepoCommit {
    sha: string;
    message: string;
    author: string | null;
    /** ISO time. */
    at: string | null;
}

/** A page of a branch's history, newest first; `next` reads the page after it, null on the last. */
export interface RepoHistoryPage {
    commits: RepoCommit[];
    next: string | null;
}

export interface RepoFileChange {
    path: string;
    /** Where a renamed or copied file came from. */
    oldPath: string | null;
    /** added, modified, deleted, renamed, copied or type_changed. */
    status: string;
    additions: number | null;
    deletions: number | null;
    size: number | null;
    /** Its unified diff in git's format; null for a file that isn't shown (not text, or too large). */
    patch: string | null;
}

/** One commit with what it changed against its first parent. */
export interface RepoCommitChanges extends RepoCommit {
    parents: string[];
    additions: number;
    deletions: number;
    files: RepoFileChange[];
}

/** How the browser reads a repo: the hosted platform's repos API, or a test's fake. */
export interface RepoReader {
    /** Its branches' names, the default first. */
    branches(): Promise<string[]>;
    /** A folder's entries at `ref`: `dir` is '' for the root, else ends in '/'. */
    list(dir: string, ref: string): Promise<RepoEntry[]>;
    /** A file's text at `ref`, or null when it isn't text. */
    read(path: string, ref: string): Promise<string | null>;
    /** A page of `ref`'s history from `cursor` (null: its newest commit). */
    history(ref: string, cursor: string | null, limit: number): Promise<RepoHistoryPage>;
    /** The commit `sha` and what it changed. */
    commit(sha: string): Promise<RepoCommitChanges>;
}

/** `100+ commits`: a history counted to its end, or a page of it with more after. */
export function countLabel(count: number, more: boolean): string {
    return `${count.toLocaleString()}${more ? '+' : ''} ${count === 1 && !more ? 'commit' : 'commits'}`;
}

/**
 * A commit message's first line, and the rest with git's hard wrapping undone (a line joined to the one before it
 * unless a blank line, a list item or indented code starts it), so it wraps to the page instead.
 */
export function splitMessage(message: string): [string, string] {
    const [title, ...rest] = message.trim().split('\n');
    const body = rest.join('\n').trim().replace(/([^\n])\n(?!\n|[-*•]\s|\d+[.)]\s)(?=\S)/g, '$1 ');
    return [title ?? '', body];
}

/** A changed file's status, in words. */
export const CHANGE_STATUS: Record<string, string> = {
    added: 'Added',
    modified: 'Modified',
    deleted: 'Deleted',
    renamed: 'Renamed',
    copied: 'Copied',
    type_changed: 'Type changed',
};

export interface RepoSummary {
    defaultBranch: string;
    sizeBytes: number | null;
    /** The apps that deploy it. */
    usedBy: { id: string; name: string }[];
    createdAt: string | null;
}
