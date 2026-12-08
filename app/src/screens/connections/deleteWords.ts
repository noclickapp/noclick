// Deleting a connected account, in words: what still holds it (the automations, and whatever else does: an agent, an
// app, an MCP server) and the warning that names them. Free of the DOM, so a native app warns the same way.

export interface DeletableAccount {
    id: string;
    name: string;
}

/** An automation that loses the account. */
export interface AffectedWorkflow {
    workflow_id: string;
    workflow_name: string;
}

/** Something else that holds the account (an agent, an app, an MCP server), and what uses that. */
export interface AffectedHolder {
    kind: string;
    id: string;
    name: string;
    used_by?: string[] | null;
}

export interface Affected {
    workflows: AffectedWorkflow[];
    holders: AffectedHolder[];
}

/** How what deleting it leaves without it is found, and how it's deleted. */
export interface DeletesThrough {
    preview: () => Promise<Affected>;
    remove: () => Promise<void>;
}

/** Nothing holds it, or nothing is known to yet. */
export const NOTHING_AFFECTED: Affected = { workflows: [], holders: [] };

/** One holder in a sentence: `the agent "Inbox helper" (used by Triage)`. */
export function holderLabel(holder: AffectedHolder): string {
    const usedBy = holder.used_by?.length ? ` (used by ${holder.used_by.join(', ')})` : '';
    return `the ${holder.kind} "${holder.name}"${usedBy}`;
}

/** The warning a delete shows once it knows what depends on the account; nothing where nothing does. */
export function credentialDeleteMessage(name: string, affected: AffectedWorkflow[], holders: AffectedHolder[]): string | undefined {
    const lines: string[] = [];
    if (affected.length) {
        const names = affected
            .slice(0, 5)
            .map((w) => w.workflow_name)
            .join(', ');
        lines.push(
            `"${name}" is used by ${affected.length} workflow${affected.length === 1 ? '' : 's'}: ${names}${affected.length > 5 ? ', …' : ''}. Deleting it will deactivate their triggers and break those nodes until you connect a new credential.`
        );
    }
    if (holders.length) {
        const labels = holders.map(holderLabel);
        const listed = labels.length === 1 ? labels[0] : `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`;
        lines.push(`Deleting "${name}" also disconnects ${listed} until it's reconnected.`);
    }
    return lines.length ? lines.join(' ') : undefined;
}
