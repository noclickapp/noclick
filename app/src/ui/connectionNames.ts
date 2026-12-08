// How a connection, the app it signs in to and the account it reaches are named where no host names them, and the
// shapes those names take. Free of the DOM, so a native app names accounts by the same rules as the web.
import type { ComponentType, CSSProperties } from 'react';
import { addedLabel } from '@/lib/formatters';
import { getNodeIconMeta } from '@/lib/nodeIconRegistry';

/** A service's glyph as a host draws it (`BrandIcon` draws it in the service's colour). */
export type BrandIconComponent = ComponentType<{
    className?: string;
    style?: CSSProperties;
}>;

/** An app whose account can be connected. */
export interface ConnectableApp {
    /** Its node type (`automation-gmail`), which names and marks it. */
    value: string;
    label: string;
    /** The credential types one of its accounts may be. */
    acceptedCredentialTypes: string[];
    /** Its glyph and colour where the host draws one; else its node's mark is drawn. */
    Icon?: BrandIconComponent;
    iconColor?: string;
}

/** What a list of accounts knows of one (a connection as the platform API reads it). */
export interface AccountFacts {
    credentialType: string;
    /** The integration it's a connection to (`google_sheets`); null for what the app keeps that is no app's account
     *  (an agent's environment variables, an MCP server's key). */
    integration: string | null;
    name: string;
    /** The account it reaches, as the platform names it (its login, email, who a check verified it as, its number). */
    account: string | null;
    /** When it was connected, as an ISO time. */
    connectedAt: string | null;
}

/** An account as a list names it. */
export interface AccountNames {
    /** Its app, else its kind of key. */
    app: string;
    /** What tells it apart from another of its app's. */
    line: string;
    /** More names a search finds its app by ("Anthropic" for a Claude account). */
    aliases: string[];
}

/** An integration's node type, which names and marks it: `google_sheets` is `automation-google-sheets`. */
export function integrationNodeType(integration: string): string {
    return `automation-${integration.replace(/_/g, '-')}`;
}

/** The service's name as the icon registry has it, else read off its type: `automation-google-sheets` is
 *  "Google sheets". */
export function standardCredentialLabel(credentialType: string, nodeType?: string | null): string {
    const known = nodeType ? getNodeIconMeta(nodeType) : undefined;
    if (known) return known.label;
    const words = (nodeType || credentialType).replace(/^automation-/, '').replace(/[-_]+/g, ' ').trim();
    return words ? words.charAt(0).toUpperCase() + words.slice(1) : '';
}

/** An account named after its integration (what the app keeps that is no app's account, after its kind): the account
 *  it reaches, else the name it was given where that isn't its app's, else when it was connected. */
export function standardAccountNames({ credentialType, integration, name, account, connectedAt }: AccountFacts): AccountNames {
    const app = standardCredentialLabel(credentialType, integration ? integrationNodeType(integration) : null);
    const own = name.trim();
    const line = account ?? (own && own.toLowerCase() !== app.toLowerCase() ? own : connectedAt ? addedLabel(connectedAt) : app);
    return { app, line, aliases: [] };
}
