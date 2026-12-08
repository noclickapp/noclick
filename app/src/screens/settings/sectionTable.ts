// Settings' sections, free of the DOM: one table that Settings lists and the command palette jumps to, with who sees
// each, the groups the list shows them in, and each one's icon by its Lucide name, which whoever draws Settings draws
// from its own icon set (the web's in sections.ts). Whoever draws Settings says what it knows of the account
// (`SectionContext`); which sections show follows from that alone (`visibleSections`).

/** A section's id, as the address's `?section=` names it. */
export type SettingsSectionId = 'usage' | 'workstreams' | 'billing' | 'organization' | 'skills' | 'notifications' | 'phone' | 'popups' | 'developer';

/** What decides whether a section shows. */
export interface SectionContext {
    /** In an organization, rather than the personal workspace. */
    inOrganization: boolean;
    /** The workspace has members to show (an organization, or a personal workspace that has one). */
    hasMembers: boolean;
    phoneLinking: boolean;
}

/** A section's icon, by its name in Lucide (`lucide-react`, `lucide-react-native`). */
export type SettingsSectionIcon = 'bar-chart-3' | 'layers' | 'credit-card' | 'building-2' | 'brain' | 'bell' | 'smartphone' | 'eye' | 'code-2';

export interface SettingsSectionDef {
    id: SettingsSectionId;
    label: string;
    description: string | ((c: SectionContext) => string);
    icon: SettingsSectionIcon;
    /** Other words people use for it, which the command palette matches. */
    keywords: string;
    /** Shown only where this holds; always otherwise. */
    shown?: (c: SectionContext) => boolean;
}

export const SETTINGS_SECTION_DEFS: readonly SettingsSectionDef[] = [
    {
        id: 'usage',
        label: 'Usage',
        description: 'Track AI, compute, and resource costs',
        icon: 'bar-chart-3',
        keywords: 'costs spend spending credits money',
    },
    {
        id: 'workstreams',
        label: 'Workstreams',
        description: 'Rename and archive the lines of work spend is counted under',
        icon: 'layers',
        keywords: 'workstream projects lines of work rename archive merge spend',
    },
    {
        id: 'billing',
        label: 'Plan and billing',
        description: 'Your plan, balance and monthly spending cap',
        icon: 'credit-card',
        keywords: 'plan billing balance subscription upgrade payment invoices funds top up spending cap limit',
    },
    {
        id: 'organization',
        label: 'Members',
        description: (c) => (c.inOrganization ? 'Who’s in this workspace and how they sign in' : 'Invite people to your workspace'),
        icon: 'building-2',
        keywords: 'members team people invite workspace organization sso',
        shown: (c) => c.hasMembers,
    },
    {
        id: 'skills',
        label: 'Skills',
        description: 'Reusable agent context: text and workflows',
        icon: 'brain',
        keywords: 'agent context knowledge',
    },
    {
        id: 'notifications',
        label: 'Notifications',
        description: 'Email alerts for failures, your balance, and digests',
        icon: 'bell',
        keywords: 'alerts emails digest',
    },
    {
        id: 'phone',
        label: 'Phone',
        description: 'Link your number for WhatsApp and calls',
        icon: 'smartphone',
        keywords: 'my phone link number whatsapp mobile',
        shown: (c) => c.phoneLinking,
    },
    {
        id: 'popups',
        label: 'Popups',
        description: 'Choose which in-app popups and banners appear',
        icon: 'eye',
        keywords: 'banners tips hints',
    },
    {
        id: 'developer',
        label: 'Developer',
        description: 'API keys and the SDKs',
        icon: 'code-2',
        keywords: 'api key api keys token sdk',
    },
];

/** The section list's groups, in order; a section shows in the first that names it. */
export const SETTINGS_GROUPS: readonly { label: string; sections: readonly SettingsSectionId[] }[] = [
    { label: 'Workspace', sections: ['usage', 'workstreams', 'billing', 'organization'] },
    { label: 'Preferences', sections: ['notifications', 'phone', 'popups'] },
    { label: 'Build', sections: ['skills', 'developer'] },
];

/** A section as an account in a context sees it: its description said for that context. */
export interface SettingsSectionEntry extends Omit<SettingsSectionDef, 'description' | 'shown'> {
    description: string;
}

/** The sections an account in `context` sees, less the `hidden` ones its host shows as pages of their own. */
export function visibleSections(context: SectionContext, hidden: readonly string[] = []): SettingsSectionEntry[] {
    return SETTINGS_SECTION_DEFS.filter((s) => (s.shown?.(context) ?? true) && !hidden.includes(s.id)).map((s) => ({
        id: s.id,
        label: s.label,
        icon: s.icon,
        keywords: s.keywords,
        description: typeof s.description === 'function' ? s.description(context) : s.description,
    }));
}

/** `sections` in the list's groups, a group with none of them left out. */
export function groupSections<S extends { id: SettingsSectionId }>(sections: readonly S[]): { label: string; items: S[] }[] {
    return SETTINGS_GROUPS.map((g) => ({ label: g.label, items: sections.filter((item) => g.sections.includes(item.id)) })).filter((g) => g.items.length);
}
