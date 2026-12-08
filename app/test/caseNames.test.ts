// No two files in one folder have names that differ only in case once their extension is dropped (`WorkingLine.tsx`
// beside `workingLine.ts`): on a disk that ignores case (a Mac's, Windows'), `import … from './WorkingLine'` reaches
// whichever the resolver meets first, and the typecheck and tests fail there while Linux passes.
import { readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { expect, it } from 'vitest';

const REPOSITORY = resolve(import.meta.dirname, '..', '..');
const SKIPPED = new Set(['node_modules', '.git', 'build', 'dist', '.react-router', '.vite', '.cache']);

/** A name as an import names it: its last extension dropped. */
const stem = (name: string) => (name.lastIndexOf('.') > 0 ? name.slice(0, name.lastIndexOf('.')) : name);

function clashes(folder: string, found: string[]): void {
    const entries = readdirSync(folder, { withFileTypes: true }).filter((e) => !SKIPPED.has(e.name));
    const byStem = new Map<string, Set<string>>();
    for (const entry of entries) {
        if (!entry.isFile()) continue;
        const key = stem(entry.name).toLowerCase();
        byStem.set(key, (byStem.get(key) ?? new Set()).add(stem(entry.name)));
    }
    for (const stems of byStem.values()) {
        if (stems.size > 1) {
            const names = entries.filter((e) => e.isFile() && stems.has(stem(e.name))).map((e) => e.name);
            found.push(`${relative(REPOSITORY, folder) || '.'}: ${names.sort().join(', ')}`);
        }
    }
    for (const entry of entries) if (entry.isDirectory()) clashes(join(folder, entry.name), found);
}

it('no two names in a folder differ only in case', () => {
    const found: string[] = [];
    clashes(REPOSITORY, found);
    expect(found).toEqual([]);
}, 60_000);
