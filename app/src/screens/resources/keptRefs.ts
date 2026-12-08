// What workflows keep (their files and tables) and the account's own files, as Resources lists them: each one's entry
// (its name, size, kind and link) and where it's listed, from the API's objects. Plain functions, for the web's page
// (kept.ts reads and deletes them) and a native app alike.
import type { Attachment, Page, WorkflowFile, WorkflowTable } from 'noclick';
import type { FileEntry, FileKind, FileSource } from './files';

/** Every item of a paged list. */
export async function every<T>(read: (cursor: string | null) => Promise<Page<T>>): Promise<T[]> {
    const found: T[] = [];
    for (let cursor: string | null = null; ; ) {
        const page = await read(cursor);
        found.push(...page.data);
        if (!page.nextCursor) return found;
        cursor = page.nextCursor;
    }
}

const ext = (name: string) => (name.includes('.') ? name.slice(name.lastIndexOf('.') + 1).toLowerCase() : '');

/** A stored file's kind, as the app's file listing has always read it: its content type, then its stored type, then
 *  its name (`dashboard_handler._file_kind`). */
export function storedFileKind(mime: string | null, type: string | null, name: string): FileKind {
    const m = (mime ?? '').toLowerCase();
    const e = ext(name);
    if (m.startsWith('image/') || type === 'image' || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(e)) return 'image';
    if (m.startsWith('video/') || type === 'video' || ['mp4', 'webm', 'mov', 'm4v', 'mkv'].includes(e)) return 'video';
    if (m.startsWith('audio/') || type === 'audio' || ['mp3', 'wav', 'ogg', 'oga', 'm4a', 'aac'].includes(e)) return 'audio';
    if (type === 'dataset' || ['csv', 'tsv', 'xlsx', 'json', 'parquet'].includes(e)) return 'data';
    if (['py', 'js', 'ts', 'tsx', 'sh', 'sql', 'yaml', 'yml', 'toml'].includes(e)) return 'code';
    if (['zip', 'tar', 'gz', '7z'].includes(e)) return 'archive';
    if (type === 'document' || m.startsWith('text/') || ['pdf', 'md', 'txt', 'doc', 'docx'].includes(e)) return 'doc';
    return 'other';
}

const isPdf = (mime: string | null) => (mime ?? '').toLowerCase().includes('pdf');

/** The stored type a preview draws a file by. A file's link shows in place only a picture, a PDF, sound or video and
 *  saves anything else, so a document that isn't a PDF is previewed as a file (its text read, else offered to
 *  download) rather than framed, which would only save it. */
export function previewType(type: string | null, mime: string | null): string {
    if (type && type !== 'document') return type;
    return isPdf(mime) ? 'document' : 'file';
}

/** Where a workflow's files and tables are listed: the workflow, drawn by its marks. */
export function workflowSource(item: WorkflowFile | WorkflowTable): FileSource {
    const workflow = item.workflow;
    const name = workflow.name || 'Untitled workflow';
    return {
        id: `resources:${workflow.id}`,
        kind: 'resources',
        writable: item.access !== 'viewer',
        label: name,
        sublabel: 'Uploads & outputs',
        workflow: { id: workflow.id, name, marks: workflow.stepTypes },
        files: [],
    };
}

export const ACCOUNT_SOURCE: FileSource = { id: 'resources:account', kind: 'resources', writable: true, label: 'Personal files', sublabel: 'Uploads & attachments', files: [] };

const iso = (at: Date | null) => (at ?? new Date(0)).toISOString();

/** A workflow's file as it's listed. */
export function fileEntry(file: WorkflowFile): FileEntry {
    return {
        path: file.name,
        size: file.sizeBytes ?? 0,
        mtime: iso(file.updatedAt),
        kind: storedFileKind(file.mimeType, file.type, file.name),
        resourceId: file.id,
        resourceType: previewType(file.type, file.mimeType),
        mime: file.mimeType,
        url: file.url,
        rows: null,
    };
}

/** A workflow's table as it's listed. */
export function tableEntry(table: WorkflowTable): FileEntry {
    return {
        path: table.name,
        size: 0,
        mtime: iso(table.updatedAt),
        kind: storedFileKind(null, 'dataset', table.name),
        resourceId: table.id,
        resourceType: 'dataset',
        mime: null,
        url: null,
        rows: table.rowCount,
        databaseId: table.databaseId,
    };
}

/** One of the account's own files as it's listed. */
export function attachmentEntry(file: Attachment): FileEntry {
    return {
        path: file.name,
        size: file.sizeBytes ?? 0,
        mtime: iso(file.updatedAt ?? file.createdAt),
        kind: storedFileKind(file.mimeType, null, file.name),
        resourceId: file.id!,
        resourceType: previewType(null, file.mimeType),
        mime: file.mimeType,
        url: file.url || null,
        rows: null,
    };
}
