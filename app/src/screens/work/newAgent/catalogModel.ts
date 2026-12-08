// A harness's traits and its models as Work names them (`catalog.ts` reads them, with the hooks over GET /v1/harnesses
// and the account's connections): plain data and rules, nothing drawn, so anything that shows an agent's model names
// it the same way.
import type { HarnessInfo, HarnessModel, HarnessName, PermissionMode } from 'noclick';

// ── a harness's own traits ──────────────────────────────────────────────────

/** How a harness names its reasoning knob, as its own UI does. */
const EFFORT_LABEL: Record<HarnessName, string> = { claude_code: 'Effort', codex: 'Reasoning', opencode: 'Variant', hermes: 'Reasoning', openclaw: 'Thinking', antigravity: 'Thinking', sdk: 'Thinking' };

/** Its effort levels (weakest first), the default, and its speeds (none where it has no fast mode). */
export function traitsOf(harness: HarnessInfo): { label: string; efforts: string[]; defaultEffort: string | null; speeds: string[] } {
    return { label: EFFORT_LABEL[harness.name] ?? 'Effort', efforts: harness.efforts, defaultEffort: harness.defaultEffort ?? harness.efforts[0] ?? null, speeds: harness.speeds };
}

/** When it asks before acting, as t3code's modes. */
export const PERMISSION_MODES: { id: PermissionMode; label: string; note: string }[] = [
    { id: 'approval-required', label: 'Supervised', note: 'Asks before commands and file changes' },
    { id: 'auto-accept-edits', label: 'Auto-accept edits', note: 'Edits files freely; asks before other actions' },
    { id: 'auto', label: 'Auto', note: 'Its own review approves routine actions and asks about the rest' },
    { id: 'full-access', label: 'Full access', note: 'Commands and edits without asking' },
];

/** The modes a harness takes (or `only`, a conversation's), each noted in the harness's own words where it runs one as
 *  another; and its note when every mode runs the same. */
export function modesOf(harness: HarnessInfo | undefined, only?: readonly PermissionMode[]): { modes: typeof PERMISSION_MODES; note: string | null } {
    const offered = only ?? harness?.permissionModes ?? [];
    const notes = harness?.notSupported ?? {};
    return {
        modes: PERMISSION_MODES.filter((m) => offered.includes(m.id)).map((m) => ({ ...m, note: notes[m.id] ?? m.note })),
        note: notes.modes ?? null,
    };
}

/** A model as Work names it, from its harness's label ("[openrouter] OpenAI: GPT-6 Luna (latest)"): its plain name
 *  ("GPT-6 Luna", without the route in brackets, the maker before a colon, "latest", the context size or plan badges), the route
 *  it's reached through ("openrouter"), whether it's free, and whether it's an alias that always takes the newest
 *  (its id's `~`, or "latest" on its label); its id read as a name where nothing names it. */
export function modelParts(label: string | null | undefined, id: string): { name: string; via: string | null; free: boolean; latest: boolean } {
    const text = (label ?? '').split(' · ')[0].trim();
    const via = /^\[([^\]]+)\]/.exec(text)?.[1] ?? null;
    const [head, ...notes] = text.replace(/^\[[^\]]*\]\s*/, '').split(' - ');
    const bare = head.replace(/^[^:]{1,30}:\s+/, '');
    const name = bare.replace(/\s*\(?latest\)?$/i, '').trim();
    // A list that names a model by its id alone (Codex's `gpt-5.6-luna`) is read as a name too, a note after it kept.
    const own = id.split('/').at(-1) ?? id;
    const named = name.toLowerCase().startsWith(own.toLowerCase()) && /^(\s|$)/.test(name.slice(own.length)) ? idName(id) + name.slice(own.length) : name;
    return { name: named || idName(id), via, free: notes.some((n) => n.trim() === 'Free'), latest: id.includes('~') || name !== bare.trim() };
}

const ACRONYMS = new Set(['gpt', 'glm', 'oss', 'vl', 'ai', 'llm']);

/** A model's id read as a name, for one no list has named yet: `claude-opus-5-5` is Claude Opus 5.5, `gpt-5.5`
 *  GPT-5.5, a dated snapshot without its date. */
export function idName(id: string): string {
    const last = (id.split('/').at(-1) ?? id).replace(/^~/, '').replace(/:.*$/, '').replace(/-(\d{8}|\d{4}-\d{2}-\d{2})$/, '');
    const words: string[] = [];
    for (const part of last.split(/[-_\s]+/).filter(Boolean)) {
        const before = words.at(-1);
        // A version's parts written apart (`5-5`) are one version (5.5).
        if (/^\d{1,2}$/.test(part) && before && /^\d{1,2}(\.\d{1,2})*$/.test(before)) words[words.length - 1] = `${before}.${part}`;
        else words.push(part);
    }
    const name = words.map((w) => (ACRONYMS.has(w.toLowerCase()) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1))).join(' ');
    return name.replace(/^GPT (\d)/, 'GPT-$1') || id;
}

/** The row of a harness's list that is `id`: by its own id, else the alias running it (Claude Code lists `opus`; an
 *  agent set through the API holds `claude-opus-5-5`, which the alias's `canonical` names). */
export function listedModel<T extends { id: string; canonical?: string | null }>(rows: readonly T[] | undefined, id: string): T | undefined {
    return rows?.find((m) => m.id === id) ?? rows?.find((m) => m.canonical === id);
}

/** A model as a picker lists it. */
export interface ModelRow {
    harness: HarnessName;
    model: string;
    label: string;
    /** The model it reaches, as its maker names it: rows reaching one model are one row. */
    canonical?: string;
    /** Said quietly after it: Latest on an alias beside the model it names, the route where another model shares its
     *  name, and Free. */
    note?: string;
    /** The funds the account must have added to put an agent on it on NoClick's key (a costly model); null otherwise. */
    needsFunds?: number | null;
    /** Its output a million tokens on NoClick's key (null for a router priced as the model it picks). */
    outputUsdPerMillion?: number | null;
}

/** Rows by their plain names, one per model however many ways reach it (the first way listed stands for it; the
 *  account picks the way). An alias that always takes the newest says Latest where the list also has the model it
 *  names (alone, as in Claude Code's list of aliases, it's just its name); a row says its route where another model
 *  shares its name; a free one says Free. */
export function namedRows<T>(items: readonly T[], row: (item: T) => ModelRow): ModelRow[] {
    const seen = new Set<string>();
    const rows = items
        .map((item) => row(item))
        .filter((r) => {
            const key = `${r.harness}:${r.canonical ?? r.model}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        })
        .map((r) => ({ r, parts: modelParts(r.label, r.model) }));
    const count = (harness: string, name: string, latest: boolean) => rows.filter(({ r, parts }) => r.harness === harness && parts.name === name && parts.latest === latest).length;
    return rows.map(({ r, parts }) => {
        const beside = parts.latest && count(r.harness, parts.name, false) > 0;
        const shared = count(r.harness, parts.name, parts.latest) > 1;
        const note = [beside ? 'Latest' : null, shared ? parts.via : null, parts.free ? 'Free' : null].filter(Boolean).join(' · ');
        return { ...r, label: parts.name, ...(note ? { note } : {}) };
    });
}

export const modelName = (label: string | null | undefined, id: string) => modelParts(label, id).name;

export type { HarnessModel };
