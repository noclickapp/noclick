// What Resources' model hands its pages, as plain types: a native app reads the same items (model.ts builds them on
// the web, items.ts and knowledgeItems.ts map the API's objects to them).
import type { ReactNode } from 'react';
import type { WorkflowTable } from 'noclick';
import type { FileEntry, FileSource, WorkflowRef } from './files';
import type { KindId } from './kindData';
import type { Removal } from './platform';

/** What an item costs, where it has a price of its own (in US dollars). */
export interface ItemPrice {
    usd: number;
    /** `year`: what a year of it renews at; `month`: a monthly charge; `so-far`: what its use has cost this month. */
    per: 'year' | 'month' | 'so-far';
}

/** A platform resource's page: its facts and its live address. */
export interface PlatformDetail {
    facts: [string, ReactNode][];
    /** Where it's served, for Open and Copy link. */
    url?: string;
    /** An app NoClick publishes from an automation's interface: taken down by unpublishing it. */
    unpublish?: boolean;
    /** Its body draws who uses it (with what each may do), so the page doesn't list them twice. */
    usersInBody?: boolean;
}

/** What uses a platform resource: an app that binds it (as `binding`), or an agent with it in its tools. */
export interface ResourceUser {
    kind: 'app' | 'agent';
    id: string;
    name: string;
    binding: string | null;
}

/** One of the account's platform users, whose resource it is (the account's own resources have none). */
export interface ResourceOwner {
    /** Your id for the user. */
    id: string;
    /** Its name, else its id. */
    name: string;
}

export interface ResourceItem {
    id: string;
    kind: KindId;
    title: string;
    subtitle: string;
    /** When it last changed, for "2h ago". */
    updatedAt?: string | null;
    usedBy: WorkflowRef[];
    /** The apps and agents that use it, for a platform resource (`usedBy` names automations). */
    users?: ResourceUser[];
    /** The automation it came from (an interface published as an app, the database of an automation's tables). */
    origin?: WorkflowRef;
    /** The one of the account's users it belongs to (an app a coding agent made for them, say). */
    owner?: ResourceOwner;
    /** Something about it is broken (a dropped number, a domain that expired). */
    attention?: string;
    /** A step that breaks nothing yet (a DNS record to add, a registration under way). */
    pending?: string;
    /** Its own price; null when it costs nothing (a domain registered elsewhere). */
    price?: ItemPrice | null;
    /** Where it works, beside its line (an agent: the spaces it works in, or your account where it's in none). */
    where?: string;
    /** A mark to lead its row and page with in place of its kind's icon (an agent's, by what it runs on). */
    mark?: string;
    /** Where opening it goes when its page is elsewhere (an agent's, in Work), in place of a page here. */
    open?: () => void;
    file?: FileRef;
    /** A database of an automation's tables: those tables. */
    tables?: TableRef[];
    platform?: PlatformDetail;
}

/** A file or table, as the page lists it. */
export interface FileRef {
    entry: FileEntry;
    source: FileSource;
    /** How its page deletes it; absent where the viewer may not (a workflow shared with them to view). */
    removal?: Removal;
}

/** One of a workflow's tables: its rows are read through it. */
export interface TableRef extends FileRef {
    table: WorkflowTable;
}

/** A DNS record a domain needs, as its page lists it. */
export interface DnsRecordRow {
    type: string;
    name: string;
    value: string;
    /** `found` once public DNS answers with it, `waiting` until then, `conflict` when another record is in the way. */
    status: 'found' | 'waiting' | 'conflict';
}
