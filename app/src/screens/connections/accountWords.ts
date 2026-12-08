// What Connections says of an account: whose it is, who else may use it, where an agent's move brought it from, what
// its page's subtitle reads, what being broken means for it, and a website login's mail. Free of the DOM, so a native
// app says it the same way.
import { addedLabel } from '@/lib/formatters';
import { movedDate, movedFrom, movedLine, type MovedFrom } from '@/lib/movedFrom';
import type { AccountCredential, ConnectedAccount } from './model';

/** Who shared it with you, by name, else by email. */
export function sharerOf(credential: Pick<AccountCredential, 'shared_by_name' | 'shared_by_email'>): string | null {
    return credential.shared_by_name || credential.shared_by_email || null;
}

/** Whose the account is, when it isn't yours. */
export function sourceLine(account: Pick<ConnectedAccount, 'source' | 'credential'>): string | null {
    if (account.source === 'shared') return `Shared by ${sharerOf(account.credential) ?? 'a teammate'}`;
    if (account.source === 'organization') return 'Your organization';
    return null;
}

/** Someone or a workspace an account is shared with. */
export interface Share {
    /** `organization` for a workspace, else a person. */
    target_type: string;
    target_org_name?: string | null;
    target_display_name?: string | null;
    target_email?: string | null;
}

/** Who else may use an account, in a sentence. */
export function sharingLine(shares: readonly Share[]): string {
    if (!shares.length) return 'Only you can use it.';
    const names = shares.map((s) =>
        s.target_type === 'organization' ? `everyone in ${s.target_org_name || 'your organization'}` : s.target_display_name || s.target_email || 'someone'
    );
    const listed = names.length > 3 ? [...names.slice(0, 2), `${names.length - 2} others`] : names;
    return `Shared with ${new Intl.ListFormat('en', { type: 'conjunction' }).format(listed)}.`;
}

/** Whose an account is, in a sentence, where it isn't yours: who looks after it. None for your own. */
export function accessLine(account: Pick<ConnectedAccount, 'source' | 'credential'>): string | null {
    const { credential } = account;
    if (account.source === 'connected') return null;
    if (account.source === 'organization') return 'It belongs to your organization, and its owner looks after it.';
    const named = credential.shared_by_email && credential.shared_by_name ? ` (${credential.shared_by_email})` : '';
    return `${sharerOf(credential) ?? 'A teammate'} shared it with you${named}. They look after it.`;
}

/** The computer an agent's move brought it from, and the folder there: "studio-mbp, in ~/code/studio". */
export function movedWhere(moved: MovedFrom): string {
    return [moved.host ?? 'a computer', moved.folder ? `in ${moved.folder}` : null].filter(Boolean).join(', ');
}

/** Where an agent's move brought it from, in a sentence. */
export function movedSentence(moved: MovedFrom): string {
    return `It came over from ${movedWhere(moved)}${moved.at ? ` on ${movedDate(moved.at)}` : ''}, when an agent moved here.`;
}

/** What removing a moved account does. */
export const MOVED_REMOVES = 'Removing it takes its access away from every agent and automation that uses it.';

/** The line under an account's name on its page: its app, whose it is, and where it moved from or when it was added. */
export function accountSubtitle(account: Pick<ConnectedAccount, 'app' | 'source' | 'credential'>): string {
    const moved = movedFrom(account.credential.metadata?.moved_from);
    return [account.app, sourceLine(account), moved ? movedLine(moved) : addedLabel(account.credential.created_at)].filter(Boolean).join(' · ');
}

/** Under what keeps it from working: what that means for its automations, or, where it isn't yours, who fixes it. */
export function problemNote(owner: boolean): string {
    return owner ? 'Automations that use it stop at this step until it’s reconnected.' : 'Its owner has to reconnect it.';
}

/** Its page's Used by, with nothing there. */
export const NOT_USED_YET = 'No automation uses it yet.';

/** Its page's Approvals, in a line. */
export const APPROVALS_LINE = 'Choose which of its actions wait for your OK before an agent takes them.';

/** The integration a website login is: one NoClick signed up for has mail of its own. */
export const WEBSITE_LOGIN = 'website_login';

/** What a website login's mail carried, by its kind. */
export const LOGIN_MAIL_KINDS: Readonly<Record<string, string>> = { code: 'Code', link: 'Verification link' };
