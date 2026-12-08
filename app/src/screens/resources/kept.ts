// What workflows keep (their files and tables) and the account's own files, read through /v1 for the workspace the
// page shows (context.ts: a team workspace by its id, or `none` for the workflows in no workspace; absent, every
// workflow the account reads). Each list is read to its end, and read
// again before the links it handed out stop (an hour after they're listed). A file is deleted as the API deletes it,
// its preview's words first; one of a workflow shared to view only offers none.
import { useMemo } from 'react';
import { WorkflowFile, WorkflowTable, attachmentsPage, deleteAttachment, previewDelete as previewDeletion, type Attachment, type NoClick } from 'noclick';
import { ACCOUNT_SOURCE, attachmentEntry, every, fileEntry, tableEntry, workflowSource } from './keptRefs';
import { useClient } from '@/sdk/client';
import { invalidateV1, useV1 } from '@/sdk/useV1';
import { errorText } from '@/screens/console/lib/errorText';
import { useResources } from './context';
import { impactOf, type DeletionImpact, type Removal } from './platform';
import type { FileRef, TableRef } from './types';

export type { FileRef, TableRef } from './types';

const KEY = 'resources:kept:';
/** Every list is read again before the links it handed out stop answering (an hour after they're listed). */
const LINKS_LAST_MS = 50 * 60_000;
const PAGE = 100;

async function previewDelete(client: NoClick, path: string): Promise<DeletionImpact> {
    try {
        return impactOf((await previewDeletion('DELETE', path, { client })).impact);
    } catch (error) {
        throw new Error(errorText(error));
    }
}

function removal(client: NoClick, what: 'file' | 'table', name: string, path: string, run: () => Promise<void>): Removal {
    return {
        label: 'Delete',
        confirm: `Delete ${what}`,
        preview: () => previewDelete(client, path),
        async run() {
            try {
                await run();
            } catch (error) {
                throw new Error(errorText(error));
            }
            invalidateV1(KEY);
            return { done: `Deleted ${name}`, gone: true };
        },
    };
}

function fileRef(client: NoClick, file: WorkflowFile): FileRef {
    const source = workflowSource(file);
    const entry = fileEntry(file);
    const path = `/v1/workflows/files/${encodeURIComponent(file.id)}`;
    return { entry, source, removal: source.writable ? removal(client, 'file', file.name, path, () => file.delete()) : undefined };
}

function tableRef(client: NoClick, table: WorkflowTable): TableRef {
    const source = workflowSource(table);
    const entry = tableEntry(table);
    const path = `/v1/workflows/tables/${encodeURIComponent(table.id)}`;
    return { entry, source, table, removal: source.writable ? removal(client, 'table', table.name, path, () => table.delete()) : undefined };
}

function accountRef(client: NoClick, file: Attachment): FileRef {
    const id = file.id!;
    const entry = attachmentEntry(file);
    const path = `/v1/attachments/${encodeURIComponent(id)}`;
    return { entry, source: ACCOUNT_SOURCE, removal: removal(client, 'file', file.name, path, () => deleteAttachment(id, { client })) };
}

export interface Kept {
    /** The workflows' files, then the account's own. */
    files: FileRef[];
    tables: TableRef[];
    loading: { files: boolean; tables: boolean };
    /** Why a list couldn't be read, in a sentence. */
    errors: { files?: string; tables?: string };
}

/** Reads every list again: after a change elsewhere (an upload, a delete). */
export function refreshKept(): void {
    invalidateV1(KEY);
}

export function useKept(): Kept {
    const client = useClient();
    const { workspace } = useResources();
    const links = { pollMs: LINKS_LAST_MS };
    const files = useV1(`${KEY}files:${workspace ?? '*'}`, () => every((cursor) => WorkflowFile.listPage({ client, organizationId: workspace, cursor, limit: PAGE })), links);
    const tables = useV1(`${KEY}tables:${workspace ?? '*'}`, () => every((cursor) => WorkflowTable.listPage({ client, organizationId: workspace, cursor, limit: PAGE })));
    const account = useV1(`${KEY}account`, () => every((cursor) => attachmentsPage({ client, cursor, limit: PAGE })), links);
    const fileRefs = useMemo(
        () => [...(files.data ?? []).map((f) => fileRef(client, f)), ...(account.data ?? []).filter((f) => f.id).map((f) => accountRef(client, f))],
        [client, files.data, account.data]
    );
    const tableRefs = useMemo(() => (tables.data ?? []).map((t) => tableRef(client, t)), [client, tables.data]);
    /** Why a read failed, where it has nothing to show. */
    const failed = (...reads: { error: unknown; data: unknown }[]) => {
        const error = reads.find((r) => r.error !== undefined && r.data === undefined)?.error;
        return error === undefined ? undefined : errorText(error);
    };
    return {
        files: fileRefs,
        tables: tableRefs,
        loading: { files: files.loading || account.loading, tables: tables.loading },
        errors: { files: failed(files, account), tables: failed(tables) },
    };
}
