// How a file looks in a list: a thumbnail when there is one to show, else its
// type's glyph (the type itself is read from the name, `lib/embedKind`).
import type { FileEntry } from './files';

export { basename, folderListing, type FolderEntry } from './files';
import { FileGlyph } from './FileGlyph';

/** A real thumbnail for images and videos with a link to read them at (`src`, where the file carries none of its own:
 *  a workspace's, read at its host's signed link); the glyph otherwise. */
export function FileThumb({ file, size = 32, src: at }: { file: FileEntry; size?: number; src?: string }) {
    const src = file.kind === 'image' || file.kind === 'video' ? (file.url ?? at ?? null) : null;
    const box = { width: size, height: size };
    if (src) {
        return (
            <span className="shrink-0 overflow-hidden rounded-lg bg-foreground/[0.05] ring-1 ring-inset ring-foreground/[0.06]" style={box}>
                {file.kind === 'video' ? (
                    // The first frame is the thumbnail; metadata-only, so no download.
                    <video src={src} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                ) : (
                    <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
                )}
            </span>
        );
    }
    return (
        <span className="grid shrink-0 place-items-center rounded-lg bg-foreground/[0.05]" style={box}>
            <FileGlyph kind={file.kind} />
        </span>
    );
}
